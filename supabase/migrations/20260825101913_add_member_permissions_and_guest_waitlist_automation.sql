alter table public.members
  add column if not exists member_manage boolean not null default false,
  add column if not exists attendance_manage boolean not null default false,
  add column if not exists fee_manage boolean not null default false,
  add column if not exists guest_payment_manage boolean not null default false;

update public.members
set member_manage = true,
    attendance_manage = true,
    updated_at = now()
where role in ('operator','representative_operator')
  and approval_status = 'approved'
  and status = 'active';

update public.members
set fee_manage = true,
    updated_at = now()
where name in ('주현희','임현정')
  and role in ('operator','representative_operator')
  and approval_status = 'approved'
  and status = 'active';

update public.members
set guest_payment_manage = true,
    updated_at = now()
where name in ('주현희','임현정','정연희')
  and role in ('operator','representative_operator')
  and approval_status = 'approved'
  and status = 'active';

alter table public.guest_applications
  add column if not exists selected_at timestamptz,
  add column if not exists confirmed_at timestamptz,
  add column if not exists attended_at timestamptz;

alter table public.guest_applications drop constraint if exists guest_applications_status_check;
alter table public.guest_applications
  add constraint guest_applications_status_check
  check (status in ('pending','waiting','selected','approved','attended','rejected','cancelled'));

create index if not exists guest_applications_meeting_status_idx
  on public.guest_applications(meeting_id, status, applied_at);

create or replace function public.has_baeruri_permission(permission_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.members m
    where m.auth_user_id = auth.uid()
      and m.approval_status = 'approved'
      and m.status = 'active'
      and m.role in ('operator','representative_operator')
      and case permission_name
        when 'member_manage' then m.member_manage
        when 'attendance_manage' then m.attendance_manage
        when 'fee_manage' then m.fee_manage
        when 'guest_payment_manage' then m.guest_payment_manage
        else false
      end
  );
$$;

revoke all on function public.has_baeruri_permission(text) from public;
grant execute on function public.has_baeruri_permission(text) to authenticated, service_role;

create or replace function public.update_member_type(target_member_id uuid, target_member_type text)
returns public.members
language plpgsql
security definer
set search_path = ''
as $$
declare
  updated_member public.members;
begin
  if not public.has_baeruri_permission('member_manage') then
    raise exception 'member management permission required';
  end if;

  if target_member_type is null or target_member_type not in ('guest','sponsor','non_sponsor') then
    raise exception 'invalid member type';
  end if;

  update public.members
  set member_type = target_member_type,
      sponsor_type = case when target_member_type in ('sponsor','non_sponsor') then target_member_type else null end,
      updated_at = now()
  where id = target_member_id
    and approval_status = 'approved'
  returning * into updated_member;

  if updated_member.id is null then
    raise exception 'approved member not found';
  end if;

  return updated_member;
end;
$$;

create or replace function public.manage_member_attendance(target_meeting_id uuid, target_member_id uuid, target_attendance_type text, target_checked_in boolean default false)
returns public.attendance
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_member_type text;
  result_row public.attendance;
begin
  if not public.has_baeruri_permission('attendance_manage') then
    raise exception 'attendance management permission required';
  end if;

  if target_attendance_type not in ('attending','waiting','cancelled') then
    raise exception 'invalid managed attendance type';
  end if;

  if not exists (select 1 from public.saturday_meetings sm where sm.id = target_meeting_id) then
    raise exception 'meeting not found';
  end if;

  select m.member_type into target_member_type
  from public.members m
  where m.id = target_member_id
    and m.approval_status = 'approved'
    and m.status = 'active';

  if target_member_type is null then
    raise exception 'approved active member not found';
  end if;

  if target_member_type = 'guest' then
    if target_attendance_type <> 'attending' or not exists (
      select 1
      from public.guest_applications ga
      where ga.meeting_id = target_meeting_id
        and ga.member_id = target_member_id
        and ga.status in ('selected','approved','attended')
        and (ga.confirmed_at is not null or ga.status in ('approved','attended'))
    ) then
      raise exception 'confirmed guest application required';
    end if;
  elsif target_member_type not in ('sponsor','non_sponsor') then
    raise exception 'unsupported member type';
  end if;

  insert into public.attendance (
    meeting_id, member_id, guest_id, attendance_type, absence_reason,
    checked_in, checked_in_at, updated_at
  ) values (
    target_meeting_id, target_member_id, null, target_attendance_type, null,
    target_checked_in and target_attendance_type = 'attending',
    case when target_checked_in and target_attendance_type = 'attending' then now() else null end,
    now()
  )
  on conflict (meeting_id, member_id)
  do update set
    attendance_type = excluded.attendance_type,
    absence_reason = null,
    checked_in = excluded.checked_in,
    checked_in_at = excluded.checked_in_at,
    updated_at = now()
  returning * into result_row;

  return result_row;
end;
$$;

create or replace function public.submit_guest_waitlist_application(target_meeting_id uuid, application_note text default null)
returns public.guest_applications
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_member uuid := public.current_member_id();
  target_meeting public.saturday_meetings;
  seoul_now timestamp without time zone := now() at time zone 'Asia/Seoul';
  result_row public.guest_applications;
  applicant_name text;
begin
  if current_member is null or not exists (
    select 1 from public.members m
    where m.id = current_member
      and m.auth_user_id = auth.uid()
      and m.approval_status = 'approved'
      and m.status = 'active'
      and m.member_type = 'guest'
  ) then
    raise exception 'guest member required';
  end if;

  select * into target_meeting
  from public.saturday_meetings sm
  where sm.id = target_meeting_id
  for update;

  if target_meeting.id is null or target_meeting.status = 'cancelled' then
    raise exception 'active meeting required';
  end if;

  if seoul_now::date > target_meeting.meeting_date
     or seoul_now >= target_meeting.meeting_date - 1 + time '18:00' then
    raise exception 'guest waitlist closed';
  end if;

  insert into public.guest_applications(
    meeting_id, member_id, status, note, applied_at, decided_at,
    selected_at, confirmed_at, attended_at, updated_at
  ) values (
    target_meeting_id, current_member, 'waiting', nullif(btrim(application_note),''),
    now(), null, null, null, null, now()
  )
  on conflict(meeting_id, member_id) do update
    set status='waiting', note=excluded.note, applied_at=now(), decided_at=null,
        selected_at=null, confirmed_at=null, attended_at=null, updated_at=now()
  where public.guest_applications.status in ('cancelled','rejected')
  returning * into result_row;

  if result_row.id is null then
    raise exception 'application already exists';
  end if;

  select m.name into applicant_name from public.members m where m.id=current_member;

  perform public.create_member_notification(
    current_member,
    'guest_waitlist_received',
    '게스트 대기 신청이 접수되었습니다',
    extract(month from target_meeting.meeting_date)::int || '월 ' || extract(day from target_meeting.meeting_date)::int || '일 정모 게스트 대기 신청이 완료되었습니다.',
    '게스트모집', 'guest_application', result_row.id,
    jsonb_build_object('meeting_id',target_meeting_id,'status','waiting'),
    'guest-waitlist:'||result_row.id::text||':received',
    current_member
  );

  perform public.notify_baeruri_operators(
    'guest_application_created','새 게스트 대기 신청이 들어왔어요',
    coalesce(applicant_name,'게스트')||'님이 '||to_char(target_meeting.meeting_date,'MM"월" DD"일"')||' 정모 게스트 대기를 신청했어요.',
    '게스트모집','guest_application',result_row.id,
    jsonb_build_object('meeting_id',target_meeting_id,'member_id',current_member,'status','waiting'),
    'guest-waitlist:'||result_row.id::text||':operator',current_member
  );

  return result_row;
end;
$$;

revoke all on function public.submit_guest_waitlist_application(uuid,text) from public;
grant execute on function public.submit_guest_waitlist_application(uuid,text) to authenticated, service_role;

create or replace function public.finalize_guest_selection(target_meeting_id uuid, selected_application_ids uuid[] default '{}')
returns table(selected_count integer, rejected_count integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_capacity integer;
  formal_attending integer := 0;
  already_selected integer := 0;
  requested_count integer := coalesce(array_length(selected_application_ids,1),0);
  valid_requested integer := 0;
  row_app public.guest_applications;
  guest_fee integer;
  actor_id uuid := public.current_member_id();
  rejected_rows integer := 0;
begin
  if not public.is_baeruri_operator() then
    raise exception 'operator permission required';
  end if;

  select sm.capacity into target_capacity
  from public.saturday_meetings sm
  where sm.id=target_meeting_id and sm.status <> 'cancelled'
  for update;

  if target_capacity is null then raise exception 'active meeting not found'; end if;

  select count(*) into formal_attending
  from public.attendance a
  join public.members m on m.id=a.member_id
  where a.meeting_id=target_meeting_id
    and a.attendance_type='attending'
    and m.member_type in ('sponsor','non_sponsor');

  select count(*) into already_selected
  from public.guest_applications ga
  where ga.meeting_id=target_meeting_id
    and ga.status in ('selected','approved','attended')
    and not (ga.id = any(coalesce(selected_application_ids,'{}'::uuid[])));

  if requested_count > 0 then
    select count(*) into valid_requested
    from public.guest_applications ga
    join public.members m on m.id=ga.member_id
    where ga.meeting_id=target_meeting_id
      and ga.id = any(selected_application_ids)
      and ga.status='waiting'
      and m.member_type='guest'
      and m.approval_status='approved'
      and m.status='active';

    if valid_requested <> requested_count then
      raise exception 'selected guest applications must all be active waiting applications for this meeting';
    end if;
  end if;

  if formal_attending + already_selected + requested_count > target_capacity then
    raise exception 'selected guests exceed remaining capacity';
  end if;

  guest_fee := public.resolve_guest_fee(target_meeting_id);

  for row_app in
    select * from public.guest_applications ga
    where ga.meeting_id=target_meeting_id
      and ga.id = any(coalesce(selected_application_ids,'{}'::uuid[]))
      and ga.status='waiting'
    for update
  loop
    update public.guest_applications
    set status='selected', selected_at=coalesce(selected_at,now()), decided_at=now(), updated_at=now()
    where id=row_app.id;

    insert into public.fee_payments(
      member_id, meeting_id, guest_application_id, payment_type,
      payment_year, payment_month, amount, paid, paid_at,
      confirmed_by_member_id, note, updated_at
    )
    select row_app.member_id, row_app.meeting_id, row_app.id, 'guest',
      extract(year from sm.meeting_date)::integer,
      extract(month from sm.meeting_date)::integer,
      guest_fee, false, null, null, '게스트 참석비', now()
    from public.saturday_meetings sm where sm.id=row_app.meeting_id
    on conflict (guest_application_id) where guest_application_id is not null
    do update set amount=excluded.amount, paid=false, paid_at=null,
      confirmed_by_member_id=null, updated_at=now();

    perform public.create_member_notification(
      row_app.member_id,'guest_selected','게스트로 선정되었습니다 🏸',
      '이번 정모 게스트로 선정되었습니다. 입금 완료 후 참석이 확정됩니다.',
      '게스트모집','guest_application',row_app.id,
      jsonb_build_object('meeting_id',row_app.meeting_id,'amount',guest_fee,'status','selected'),
      'guest-selection:'||row_app.id::text||':selected',actor_id
    );

    perform public.create_member_notification(
      row_app.member_id,'guest_fee_due','게스트 참석비 안내',
      '이번 정모 참석비 '||to_char(guest_fee,'FM999,999,999')||'원을 입금해주세요.',
      '게스트모집','guest_application',row_app.id,
      jsonb_build_object('meeting_id',row_app.meeting_id,'amount',guest_fee),
      'guest-fee:'||row_app.id::text||':due',actor_id
    );
  end loop;

  update public.guest_applications ga
  set status='rejected', decided_at=now(), updated_at=now()
  where ga.meeting_id=target_meeting_id
    and ga.status='waiting'
    and not (ga.id = any(coalesce(selected_application_ids,'{}'::uuid[])));
  get diagnostics rejected_rows = row_count;

  insert into public.notifications(
    recipient_member_id,type,title,message,target_type,target_id,target_route,metadata,dedupe_key,actor_member_id
  )
  select ga.member_id,'guest_not_selected','이번 정모 게스트 선정이 마감되었습니다',
    '이번 정모 게스트 선정이 마감되었습니다. 다음 정모에서 다시 신청해주세요.',
    'guest_application',ga.id,'게스트모집',
    jsonb_build_object('meeting_id',ga.meeting_id,'status','rejected'),
    'guest-selection:'||ga.id::text||':not-selected',actor_id
  from public.guest_applications ga
  where ga.meeting_id=target_meeting_id
    and ga.status='rejected'
    and ga.decided_at >= now() - interval '5 seconds'
  on conflict (dedupe_key) where dedupe_key is not null do nothing;

  return query select requested_count, rejected_rows;
end;
$$;

revoke all on function public.finalize_guest_selection(uuid,uuid[]) from public;
grant execute on function public.finalize_guest_selection(uuid,uuid[]) to authenticated, service_role;

create or replace function public.set_guest_fee_paid(target_guest_application_id uuid, target_paid boolean)
returns public.fee_payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  result_row public.fee_payments;
  actor_id uuid := public.current_member_id();
begin
  if not public.has_baeruri_permission('guest_payment_manage') then
    raise exception 'guest payment management permission required';
  end if;

  update public.fee_payments
  set paid=target_paid,
      paid_at=case when target_paid then coalesce(paid_at,now()) else null end,
      confirmed_by_member_id=case when target_paid then actor_id else null end,
      updated_at=now()
  where guest_application_id=target_guest_application_id
    and payment_type='guest'
  returning * into result_row;

  if result_row.id is null then raise exception 'guest payment not found'; end if;

  update public.guest_applications
  set confirmed_at=case when target_paid then coalesce(confirmed_at,now()) else null end,
      updated_at=now()
  where id=target_guest_application_id;

  if target_paid then
    perform public.create_member_notification(
      result_row.member_id,'guest_fee_confirmed','게스트 참석이 확정되었습니다',
      '입금 확인이 완료되었습니다. 게스트 유의사항을 확인해주세요.',
      '게스트모집','guest_application',target_guest_application_id,
      jsonb_build_object('meeting_id',result_row.meeting_id,'amount',result_row.amount,'confirmed',true),
      'guest-fee:'||target_guest_application_id::text||':confirmed',actor_id
    );
  end if;

  return result_row;
end;
$$;

create or replace function public.send_guest_payment_reminders(run_at timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  kst_ts timestamp := run_at at time zone 'Asia/Seoul';
  kst_date date := (run_at at time zone 'Asia/Seoul')::date;
  target_date date;
  inserted_count integer := 0;
begin
  if extract(dow from kst_date)::int <> 5
     or kst_ts::time < time '17:00'
     or kst_ts::time >= time '18:00' then
    return 0;
  end if;

  target_date := kst_date + 1;

  insert into public.notifications(
    recipient_member_id,type,title,message,target_type,target_id,target_route,metadata,dedupe_key
  )
  select ga.member_id,'guest_fee_reminder','게스트 입금을 확인해주세요',
    extract(month from sm.meeting_date)::int||'월 '||extract(day from sm.meeting_date)::int||'일 정모 참석 확정을 위해 게스트비 입금을 확인해주세요.',
    'guest_application',ga.id,'게스트모집',
    jsonb_build_object('meeting_id',ga.meeting_id,'amount',fp.amount),
    'guest-fee:'||ga.id::text||':reminder'
  from public.guest_applications ga
  join public.saturday_meetings sm on sm.id=ga.meeting_id
  join public.fee_payments fp on fp.guest_application_id=ga.id and fp.payment_type='guest'
  where sm.meeting_date=target_date
    and sm.status <> 'cancelled'
    and ga.status in ('selected','approved')
    and ga.confirmed_at is null
    and fp.paid=false
  on conflict (dedupe_key) where dedupe_key is not null do nothing;

  get diagnostics inserted_count = row_count;
  return inserted_count;
end;
$$;

revoke all on function public.send_guest_payment_reminders(timestamptz) from public, anon, authenticated;
grant execute on function public.send_guest_payment_reminders(timestamptz) to postgres, service_role;

create or replace function public.queue_web_push_delivery()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  dispatch_url text;
begin
  if new.type not in (
    'court_match_assigned',
    'court_match_player_added',
    'court_queue_top4',
    'announcement_published',
    'meeting_vote_reminder',
    'guest_waitlist_received',
    'guest_selected',
    'guest_not_selected',
    'guest_fee_due',
    'guest_fee_reminder',
    'guest_fee_confirmed'
  ) then
    return new;
  end if;

  begin
    select decrypted_secret into dispatch_url
    from vault.decrypted_secrets
    where name='web_push_dispatch_url'
    limit 1;

    if nullif(dispatch_url,'') is null then return new; end if;

    perform net.http_post(
      url := dispatch_url,
      headers := jsonb_build_object('Content-Type','application/json'),
      body := jsonb_build_object('notification_id',new.id),
      timeout_milliseconds := 5000
    );
  exception when others then
    raise warning 'web push dispatch enqueue failed for notification %: %', new.id, sqlerrm;
  end;

  return new;
end;
$$;

drop policy if exists fee_payments_operator_insert on public.fee_payments;
drop policy if exists fee_payments_operator_update on public.fee_payments;
drop policy if exists fee_payments_operator_delete on public.fee_payments;

create policy fee_payments_permission_insert
on public.fee_payments for insert to authenticated
with check (
  (payment_type='guest' and public.has_baeruri_permission('guest_payment_manage'))
  or (payment_type <> 'guest' and public.has_baeruri_permission('fee_manage'))
);

create policy fee_payments_permission_update
on public.fee_payments for update to authenticated
using (
  (payment_type='guest' and public.has_baeruri_permission('guest_payment_manage'))
  or (payment_type <> 'guest' and public.has_baeruri_permission('fee_manage'))
)
with check (
  (payment_type='guest' and public.has_baeruri_permission('guest_payment_manage'))
  or (payment_type <> 'guest' and public.has_baeruri_permission('fee_manage'))
);

create policy fee_payments_permission_delete
on public.fee_payments for delete to authenticated
using (
  (payment_type='guest' and public.has_baeruri_permission('guest_payment_manage'))
  or (payment_type <> 'guest' and public.has_baeruri_permission('fee_manage'))
);

select cron.schedule(
  'baeruri-guest-payment-reminder',
  '0 8 * * 5',
  $$select public.send_guest_payment_reminders();$$
);
