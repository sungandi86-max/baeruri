alter table public.fee_payments
  add column if not exists guest_application_id uuid references public.guest_applications(id) on delete cascade,
  add column if not exists confirmed_by_member_id uuid references public.members(id) on delete set null;

alter table public.fee_payments drop constraint if exists fee_payments_check;
alter table public.fee_payments add constraint fee_payments_check check (
  ((payment_type in ('sponsor_monthly','non_sponsor_monthly')) and member_id is not null and guest_id is null and guest_application_id is null)
  or
  (payment_type = 'guest' and member_id is not null and guest_id is null and guest_application_id is not null and meeting_id is not null)
  or
  (payment_type = 'guest' and member_id is null and guest_id is not null and guest_application_id is null)
);

create unique index if not exists fee_payments_guest_application_uidx
  on public.fee_payments (guest_application_id)
  where guest_application_id is not null;

create unique index if not exists fee_payments_member_monthly_uidx
  on public.fee_payments (member_id, payment_year, payment_month, payment_type)
  where member_id is not null and payment_type in ('sponsor_monthly','non_sponsor_monthly');

create or replace function public.resolve_guest_fee(target_meeting_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (
      select fs.guest_fee
      from public.fee_settings fs
      join public.saturday_meetings sm on sm.id = target_meeting_id
      where fs.year = extract(year from sm.meeting_date)::integer
        and fs.month = extract(month from sm.meeting_date)::integer
      limit 1
    ),
    13000
  );
$$;
revoke all on function public.resolve_guest_fee(uuid) from public, anon, authenticated;

create or replace function public.resolve_monthly_fee(target_member_id uuid, target_year integer, target_month integer)
returns table(payment_type text, amount integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  target_type text;
  configured_amount integer;
begin
  select m.member_type into target_type
  from public.members m
  where m.id = target_member_id and m.approval_status='approved' and m.status='active';

  if target_type not in ('sponsor','non_sponsor') then
    raise exception 'monthly fee member required';
  end if;

  select case when target_type='sponsor' then fs.sponsor_monthly_fee else fs.non_sponsor_monthly_fee end
    into configured_amount
  from public.fee_settings fs
  where fs.year = target_year and fs.month = target_month
  limit 1;

  payment_type := case when target_type='sponsor' then 'sponsor_monthly' else 'non_sponsor_monthly' end;
  amount := coalesce(configured_amount, case when target_type='sponsor' then 20000 else 25000 end);
  return next;
end;
$$;
revoke all on function public.resolve_monthly_fee(uuid,integer,integer) from public, anon, authenticated;

create or replace function public.set_guest_application_status(target_application_id uuid, target_status text)
returns public.guest_applications
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_application public.guest_applications;
  target_capacity integer;
  occupied_count integer;
  result_row public.guest_applications;
  actor_id uuid;
  guest_fee integer;
  meeting_label text;
begin
  if not public.is_baeruri_operator() then raise exception 'operator permission required'; end if;
  actor_id := public.current_member_id();
  if target_status not in ('waiting','approved','rejected') then raise exception 'invalid guest application status'; end if;

  select ga.* into target_application
  from public.guest_applications ga where ga.id = target_application_id for update;
  if target_application.id is null then raise exception 'guest application not found'; end if;

  if not exists (
    select 1 from public.members m
    where m.id = target_application.member_id and m.approval_status='approved' and m.status='active' and m.member_type='guest'
  ) then raise exception 'approved guest member required'; end if;

  if target_status='approved' and target_application.status <> 'approved' then
    select sm.capacity into target_capacity from public.saturday_meetings sm where sm.id=target_application.meeting_id for update;
    if target_capacity is null then raise exception 'meeting not found'; end if;
    select
      (select count(*) from public.attendance a join public.members m on m.id=a.member_id
       where a.meeting_id=target_application.meeting_id and a.attendance_type='attending' and m.member_type in ('sponsor','non_sponsor'))
      +
      (select count(*) from public.guest_applications ga where ga.meeting_id=target_application.meeting_id and ga.status='approved' and ga.id<>target_application.id)
    into occupied_count;
    if occupied_count >= target_capacity then raise exception 'meeting capacity reached'; end if;
  end if;

  update public.guest_applications
  set status=target_status, decided_at=now(), updated_at=now()
  where id=target_application_id returning * into result_row;

  if target_status <> 'approved' then
    delete from public.attendance where meeting_id=target_application.meeting_id and member_id=target_application.member_id;
  end if;

  select to_char(sm.meeting_date,'MM"월" DD"일"') into meeting_label
  from public.saturday_meetings sm where sm.id=target_application.meeting_id;

  perform public.create_member_notification(
    target_application.member_id,
    case target_status when 'approved' then 'guest_application_approved' when 'waiting' then 'guest_application_waiting' else 'guest_application_rejected' end,
    case target_status when 'approved' then '게스트 신청이 승인되었어요' when 'waiting' then '게스트 신청이 대기 상태로 변경되었어요' else '이번 정모 게스트 신청이 승인되지 않았어요' end,
    coalesce(meeting_label || ' 정모 ', '') || case target_status when 'approved' then '참석이 확정되었어요.' when 'waiting' then '대기 상태예요.' else '신청 결과를 확인해주세요.' end,
    '게스트모집','guest_application',target_application.id,
    jsonb_build_object('meeting_id',target_application.meeting_id,'status',target_status),
    'guest-application:'||target_application.id::text||':'||target_status,
    actor_id
  );

  if target_status='approved' then
    guest_fee := public.resolve_guest_fee(target_application.meeting_id);
    insert into public.fee_payments(member_id, meeting_id, guest_application_id, payment_type, payment_year, payment_month, amount, paid, paid_at, confirmed_by_member_id, note, updated_at)
    select target_application.member_id, target_application.meeting_id, target_application.id, 'guest',
           extract(year from sm.meeting_date)::integer, extract(month from sm.meeting_date)::integer,
           guest_fee, false, null, null, '게스트 참석비', now()
    from public.saturday_meetings sm where sm.id=target_application.meeting_id
    on conflict (guest_application_id) where guest_application_id is not null
    do update set amount=excluded.amount, updated_at=now();

    perform public.create_member_notification(
      target_application.member_id,'guest_fee_due','게스트 참석비 안내',
      '이번 정모 참석비 '||to_char(guest_fee,'FM999,999,999')||'원을 입금해주세요.',
      '게스트모집','guest_application',target_application.id,
      jsonb_build_object('meeting_id',target_application.meeting_id,'amount',guest_fee),
      'guest-fee:'||target_application.id::text||':due',actor_id
    );

    perform public.notify_baeruri_operators(
      'guest_fee_confirmation_needed','게스트비 입금 확인이 필요해요',
      coalesce((select m.name from public.members m where m.id=target_application.member_id),'게스트')||'님의 참석비를 확인해주세요.',
      '게스트모집','guest_application',target_application.id,
      jsonb_build_object('meeting_id',target_application.meeting_id,'amount',guest_fee),
      'guest-fee:'||target_application.id::text||':confirm-needed',target_application.member_id
    );
  end if;

  return result_row;
end;
$$;
grant execute on function public.set_guest_application_status(uuid,text) to authenticated;

create or replace function public.submit_guest_application(target_meeting_id uuid, application_note text default null)
returns public.guest_applications
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_member uuid;
  target_meeting public.saturday_meetings;
  occupied_count integer;
  seoul_now timestamp without time zone := now() at time zone 'Asia/Seoul';
  result_row public.guest_applications;
  applicant_name text;
begin
  current_member := public.current_member_id();
  if current_member is null or not exists (
    select 1 from public.members m where m.id=current_member and m.auth_user_id=(select auth.uid()) and m.approval_status='approved' and m.status='active' and m.member_type='guest'
  ) then raise exception 'guest member required'; end if;

  select * into target_meeting from public.saturday_meetings sm where sm.id=target_meeting_id for update;
  if target_meeting.id is null then raise exception 'meeting not found'; end if;
  if seoul_now < target_meeting.meeting_date - 2 + time '13:00' or seoul_now >= target_meeting.meeting_date - 1 + time '18:00' then raise exception 'guest recruitment closed'; end if;

  select
    (select count(*) from public.attendance a join public.members m on m.id=a.member_id where a.meeting_id=target_meeting_id and a.attendance_type='attending' and m.member_type in ('sponsor','non_sponsor'))
    +
    (select count(*) from public.guest_applications ga where ga.meeting_id=target_meeting_id and ga.status in ('pending','approved'))
  into occupied_count;
  if occupied_count >= target_meeting.capacity then raise exception 'meeting capacity reached'; end if;

  insert into public.guest_applications(meeting_id,member_id,status,note,applied_at,decided_at,updated_at)
  values(target_meeting_id,current_member,'pending',nullif(btrim(application_note),''),now(),null,now())
  on conflict(meeting_id,member_id) do update set status='pending', note=excluded.note, applied_at=now(), decided_at=null, updated_at=now()
  where public.guest_applications.status in ('cancelled','rejected')
  returning * into result_row;
  if result_row.id is null then raise exception 'application already exists'; end if;

  select m.name into applicant_name from public.members m where m.id=current_member;
  perform public.notify_baeruri_operators(
    'guest_application_created','새 게스트 신청이 들어왔어요',
    coalesce(applicant_name,'게스트')||'님이 '||to_char(target_meeting.meeting_date,'MM"월" DD"일"')||' 정모에 신청했어요.',
    '게스트모집','guest_application',result_row.id,
    jsonb_build_object('meeting_id',target_meeting_id,'member_id',current_member),
    'guest-application:'||result_row.id::text||':created',current_member
  );
  return result_row;
end;
$$;
grant execute on function public.submit_guest_application(uuid,text) to authenticated;

create or replace function public.set_guest_fee_paid(target_guest_application_id uuid, target_paid boolean)
returns public.fee_payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  result_row public.fee_payments;
  actor_id uuid;
begin
  if not public.is_baeruri_operator() then raise exception 'operator permission required'; end if;
  actor_id := public.current_member_id();
  update public.fee_payments
  set paid=target_paid,
      paid_at=case when target_paid then coalesce(paid_at,now()) else null end,
      confirmed_by_member_id=case when target_paid then actor_id else null end,
      updated_at=now()
  where guest_application_id=target_guest_application_id and payment_type='guest'
  returning * into result_row;
  if result_row.id is null then raise exception 'guest payment not found'; end if;

  if target_paid then
    perform public.create_member_notification(
      result_row.member_id,'guest_fee_confirmed','참석비 입금이 확인되었어요',
      '이번 정모 참석비 입금 확인이 완료되었어요.',
      '게스트모집','guest_application',target_guest_application_id,
      jsonb_build_object('meeting_id',result_row.meeting_id,'amount',result_row.amount),
      'guest-fee:'||target_guest_application_id::text||':confirmed',actor_id
    );
  end if;
  return result_row;
end;
$$;
grant execute on function public.set_guest_fee_paid(uuid,boolean) to authenticated;

create or replace function public.ensure_monthly_fee_payment(target_member_id uuid, target_year integer, target_month integer)
returns public.fee_payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid;
  fee_type text;
  fee_amount integer;
  result_row public.fee_payments;
begin
  if not public.is_baeruri_operator() then raise exception 'operator permission required'; end if;
  actor_id := public.current_member_id();
  select r.payment_type,r.amount into fee_type,fee_amount from public.resolve_monthly_fee(target_member_id,target_year,target_month) r;
  insert into public.fee_payments(member_id,payment_type,payment_year,payment_month,amount,paid,paid_at,confirmed_by_member_id,note,updated_at)
  values(target_member_id,fee_type,target_year,target_month,fee_amount,false,null,null,'월회비',now())
  on conflict (member_id,payment_year,payment_month,payment_type)
  where member_id is not null and payment_type in ('sponsor_monthly','non_sponsor_monthly')
  do update set amount=excluded.amount, updated_at=now()
  returning * into result_row;
  return result_row;
end;
$$;
grant execute on function public.ensure_monthly_fee_payment(uuid,integer,integer) to authenticated;

create or replace function public.set_monthly_fee_paid(target_member_id uuid, target_year integer, target_month integer, target_paid boolean)
returns public.fee_payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid;
  result_row public.fee_payments;
begin
  if not public.is_baeruri_operator() then raise exception 'operator permission required'; end if;
  actor_id := public.current_member_id();
  result_row := public.ensure_monthly_fee_payment(target_member_id,target_year,target_month);
  update public.fee_payments
  set paid=target_paid,
      paid_at=case when target_paid then coalesce(paid_at,now()) else null end,
      confirmed_by_member_id=case when target_paid then actor_id else null end,
      updated_at=now()
  where id=result_row.id returning * into result_row;

  if target_paid then
    perform public.create_member_notification(
      target_member_id,'membership_fee_confirmed','이번 달 회비 입금이 확인되었어요',
      target_year::text||'년 '||target_month::text||'월 회비 입금 확인이 완료되었어요.',
      '회비관리','fee_payment',result_row.id,
      jsonb_build_object('year',target_year,'month',target_month,'amount',result_row.amount),
      'membership-fee:'||target_member_id::text||':'||target_year::text||'-'||lpad(target_month::text,2,'0')||':confirmed',actor_id
    );
  end if;
  return result_row;
end;
$$;
grant execute on function public.set_monthly_fee_paid(uuid,integer,integer,boolean) to authenticated;

create or replace function public.send_monthly_fee_notification(target_member_id uuid, target_year integer, target_month integer, notification_kind text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid;
  payment_row public.fee_payments;
  created_id uuid;
  ntype text;
  ntitle text;
  nmessage text;
begin
  if not public.is_baeruri_operator() then raise exception 'operator permission required'; end if;
  if notification_kind not in ('due','overdue') then raise exception 'invalid notification kind'; end if;
  actor_id := public.current_member_id();
  payment_row := public.ensure_monthly_fee_payment(target_member_id,target_year,target_month);
  ntype := case when notification_kind='due' then 'membership_fee_due' else 'membership_fee_overdue' end;
  ntitle := case when notification_kind='due' then '이번 달 회비 납부 안내' else '이번 달 회비가 아직 확인되지 않았어요' end;
  nmessage := target_year::text||'년 '||target_month::text||'월 회비 '||to_char(payment_row.amount,'FM999,999,999')||'원을 확인해주세요.';
  created_id := public.create_member_notification(
    target_member_id,ntype,ntitle,nmessage,'회비관리','fee_payment',payment_row.id,
    jsonb_build_object('year',target_year,'month',target_month,'amount',payment_row.amount),
    'membership-fee:'||target_member_id::text||':'||target_year::text||'-'||lpad(target_month::text,2,'0')||':'||notification_kind,actor_id
  );
  return created_id;
end;
$$;
grant execute on function public.send_monthly_fee_notification(uuid,integer,integer,text) to authenticated;
