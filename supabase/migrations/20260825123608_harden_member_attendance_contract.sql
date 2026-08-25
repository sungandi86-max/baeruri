create or replace function public.approve_member(target_member_id uuid, target_member_type text)
returns public.members
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_member public.members;
  updated_member public.members;
  actor_id uuid;
begin
  if not public.has_baeruri_permission('member_manage') then
    raise exception 'member management permission required';
  end if;
  actor_id := public.current_member_id();

  if target_member_type is null
    or target_member_type not in ('guest', 'sponsor', 'non_sponsor') then
    raise exception 'invalid member type';
  end if;

  select *
  into target_member
  from public.members
  where id = target_member_id
    and approval_status = 'pending'
  for update;

  if target_member.id is null then
    raise exception 'pending member not found';
  end if;

  if nullif(btrim(target_member.name), '') is null
    or target_member.birth_date is null
    or target_member.birth_year <> extract(year from target_member.birth_date)::integer
    or target_member.gender not in ('female', 'male')
    or target_member.level not in ('S', 'A', 'B', 'C', 'D', 'E')
    or nullif(btrim(target_member.avatar_path), '') is null
    or target_member.referral_source is null
    or target_member.referral_source not in ('somoim', 'instagram', 'member_referral', 'other')
    or (
      target_member.referral_source = 'other'
      and nullif(btrim(target_member.referral_source_detail), '') is null
    )
    or (
      target_member.referral_source <> 'other'
      and target_member.referral_source_detail is not null
    ) then
    raise exception 'complete member profile required';
  end if;

  update public.members
  set approval_status = 'approved',
      member_type = target_member_type,
      sponsor_type = case
        when target_member_type in ('sponsor', 'non_sponsor') then target_member_type
        else null
      end,
      approved_at = now(),
      updated_at = now()
  where id = target_member.id
  returning * into updated_member;

  if to_regprocedure('public.create_member_notification(uuid,text,text,text,text,text,uuid,jsonb,text,uuid)') is not null then
    execute 'select public.create_member_notification($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)'
    using
      updated_member.id,
      'member_approved',
      '배루리 가입이 승인되었어요',
      '이제 배루리 앱을 이용할 수 있어요.',
      '홈',
      'member',
      updated_member.id,
      jsonb_build_object('member_type', updated_member.member_type),
      'member-approved:' || updated_member.id::text,
      actor_id;
  end if;

  return updated_member;
end;
$function$;

create or replace function public.reject_member(target_member_id uuid)
returns public.members
language plpgsql
security definer
set search_path = ''
as $function$
declare
  updated_member public.members;
begin
  if not public.has_baeruri_permission('member_manage') then
    raise exception 'member management permission required';
  end if;

  update public.members
  set approval_status = 'rejected',
      updated_at = now()
  where id = target_member_id
    and approval_status = 'pending'
  returning * into updated_member;

  if updated_member.id is null then
    raise exception 'pending member not found';
  end if;

  return updated_member;
end;
$function$;

create or replace function public.update_member_role(target_member_id uuid, target_role text)
returns public.members
language plpgsql
security definer
set search_path = ''
as $function$
declare
  caller_member public.members;
  target_member public.members;
  remaining_operator_count integer;
  updated_member public.members;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('baeruri.operator-role-management', 0)
  );

  select *
  into caller_member
  from public.members
  where auth_user_id = (select auth.uid())
    and approval_status = 'approved'
    and status = 'active'
  for update;

  if caller_member.id is null
    or not public.has_baeruri_permission('member_manage') then
    raise exception 'member management permission required';
  end if;

  if target_role is null or target_role not in ('member', 'operator') then
    raise exception 'invalid member role';
  end if;

  select *
  into target_member
  from public.members
  where id = target_member_id
    and approval_status = 'approved'
    and status = 'active'
  for update;

  if target_member.id is null then
    raise exception 'approved active member not found';
  end if;

  if target_member.id = caller_member.id then
    raise exception 'operators cannot change their own role';
  end if;

  if target_member.role in ('operator', 'representative_operator')
    and target_role = 'member' then
    select count(*)
    into remaining_operator_count
    from public.members
    where id <> target_member.id
      and approval_status = 'approved'
      and status = 'active'
      and role in ('operator', 'representative_operator');

    if remaining_operator_count < 1 then
      raise exception 'at least one active operator is required';
    end if;
  end if;

  update public.members
  set role = target_role,
      updated_at = now()
  where id = target_member.id
  returning * into updated_member;

  return updated_member;
end;
$function$;

create or replace function public.transfer_club_leader(target_member_id uuid)
returns public.members
language plpgsql
security definer
set search_path = ''
as $function$
declare
  caller_member public.members;
  target_member public.members;
  updated_member public.members;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('baeruri.operator-role-management', 0)
  );

  select *
  into caller_member
  from public.members
  where auth_user_id = (select auth.uid())
    and approval_status = 'approved'
    and status = 'active'
  for update;

  if caller_member.id is null
    or not public.has_baeruri_permission('member_manage') then
    raise exception 'member management permission required';
  end if;

  select *
  into target_member
  from public.members
  where id = target_member_id
    and approval_status = 'approved'
    and status = 'active'
    and role in ('operator', 'representative_operator')
  for update;

  if target_member.id is null then
    raise exception 'approved active operator not found';
  end if;

  if target_member.id = caller_member.id then
    raise exception 'operators cannot appoint themselves as representative';
  end if;

  if target_member.role = 'representative_operator' then
    return target_member;
  end if;

  update public.members
  set role = 'operator',
      updated_at = now()
  where role = 'representative_operator';

  update public.members
  set role = 'representative_operator',
      updated_at = now()
  where id = target_member.id
  returning * into updated_member;

  return updated_member;
end;
$function$;

create or replace function public.finalize_guest_selection(target_meeting_id uuid, selected_application_ids uuid[] default '{}'::uuid[])
returns table(selected_count integer, rejected_count integer)
language plpgsql
security definer
set search_path = ''
as $function$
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
  if not public.has_baeruri_permission('attendance_manage') then
    raise exception 'attendance management permission required';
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
$function$;

create or replace function public.set_guest_application_status(target_application_id uuid, target_status text)
returns public.guest_applications
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_application public.guest_applications;
  result_row public.guest_applications;
  actor_id uuid := public.current_member_id();
  normalized_status text;
begin
  if not public.has_baeruri_permission('attendance_manage') then
    raise exception 'attendance management permission required';
  end if;

  normalized_status := case when target_status='approved' then 'selected' else target_status end;
  if normalized_status not in ('waiting','selected','rejected') then
    raise exception 'invalid guest application status';
  end if;

  select * into target_application
  from public.guest_applications
  where id=target_application_id
  for update;

  if target_application.id is null then raise exception 'guest application not found'; end if;

  if normalized_status='selected' then
    perform public.finalize_guest_selection(target_application.meeting_id, array[target_application.id]);
    select * into result_row from public.guest_applications where id=target_application.id;
    return result_row;
  end if;

  update public.guest_applications
  set status=normalized_status,
      decided_at=case when normalized_status='rejected' then now() else null end,
      selected_at=null,
      confirmed_at=null,
      attended_at=null,
      updated_at=now()
  where id=target_application.id
  returning * into result_row;

  delete from public.fee_payments
  where guest_application_id=target_application.id and payment_type='guest';

  if normalized_status='waiting' then
    perform public.create_member_notification(
      target_application.member_id,'guest_application_waiting','게스트 신청이 대기 상태로 변경되었어요',
      '게스트 대기 상태로 변경되었습니다. 선정 결과를 기다려주세요.',
      '게스트모집','guest_application',target_application.id,
      jsonb_build_object('meeting_id',target_application.meeting_id,'status','waiting'),
      'guest-application:'||target_application.id::text||':waiting',actor_id
    );
  else
    perform public.create_member_notification(
      target_application.member_id,'guest_not_selected','이번 정모 게스트 선정이 마감되었습니다',
      '이번 정모 게스트 선정이 마감되었습니다. 다음 정모에서 다시 신청해주세요.',
      '게스트모집','guest_application',target_application.id,
      jsonb_build_object('meeting_id',target_application.meeting_id,'status','rejected'),
      'guest-selection:'||target_application.id::text||':not-selected',actor_id
    );
  end if;

  return result_row;
end;
$function$;

create or replace function public.add_court_wait_queue_member(target_meeting_id uuid, target_member_id uuid)
returns setof public.court_wait_queue
language plpgsql
security definer
set search_path = ''
as $function$
declare next_position integer;
begin
  if not public.has_baeruri_permission('attendance_manage') then raise exception 'attendance management permission required'; end if;
  if not exists(select 1 from public.saturday_meetings sm where sm.id=target_meeting_id and sm.status <> 'cancelled') then raise exception 'meeting not found'; end if;
  if not exists(select 1 from public.members m where m.id=target_member_id and m.approval_status='approved' and m.status='active') then raise exception 'approved member required'; end if;
  if exists(select 1 from public.court_matches cm where cm.meeting_id=target_meeting_id and cm.status in ('waiting','playing') and target_member_id in (cm.player1_member_id,cm.player2_member_id,cm.player3_member_id,cm.player4_member_id)) then raise exception 'member already assigned to match'; end if;
  select coalesce(max(queue_position),0)+1 into next_position from public.court_wait_queue where meeting_id=target_meeting_id;
  insert into public.court_wait_queue(meeting_id,member_id,queue_position,status,joined_at,updated_at)
  values(target_meeting_id,target_member_id,next_position,'waiting',now(),now())
  on conflict(meeting_id,member_id) do update set status='waiting',updated_at=now();
  return query select * from public.court_wait_queue where meeting_id=target_meeting_id order by queue_position;
end; $function$;

create or replace function public.remove_court_wait_queue_member(target_meeting_id uuid, target_member_id uuid)
returns setof public.court_wait_queue
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if not public.has_baeruri_permission('attendance_manage') then raise exception 'attendance management permission required'; end if;
  delete from public.court_wait_queue where meeting_id=target_meeting_id and member_id=target_member_id;
  perform public.normalize_court_wait_queue(target_meeting_id);
  return query select * from public.court_wait_queue where meeting_id=target_meeting_id order by queue_position;
end; $function$;

create or replace function public.set_court_wait_queue_paused(target_meeting_id uuid, target_member_id uuid, target_paused boolean)
returns setof public.court_wait_queue
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if not public.has_baeruri_permission('attendance_manage') then raise exception 'attendance management permission required'; end if;
  update public.court_wait_queue set status=case when target_paused then 'paused' else 'waiting' end,updated_at=now()
  where meeting_id=target_meeting_id and member_id=target_member_id;
  if not found then raise exception 'queue member not found'; end if;
  perform public.normalize_court_wait_queue(target_meeting_id);
  return query select * from public.court_wait_queue where meeting_id=target_meeting_id order by queue_position;
end; $function$;

create or replace function public.move_court_wait_queue_member(
  target_meeting_id uuid,
  target_member_id uuid,
  target_position integer
)
returns setof public.court_wait_queue
language plpgsql
security definer
set search_path = ''
as $function$
declare
  old_top4 uuid[];
  new_top4 uuid[];
  current_order uuid[];
  base_order uuid[];
  new_order uuid[];
  member_count integer;
  safe_position integer;
  position_offset integer;
  i integer;
  moved_member uuid;
begin
  if not public.has_baeruri_permission('attendance_manage') then
    raise exception 'attendance management permission required';
  end if;

  if target_position < 1 then
    raise exception 'invalid queue position';
  end if;

  select array_agg(s.member_id order by s.queue_position)
    into current_order
  from (
    select q.member_id, q.queue_position
    from public.court_wait_queue q
    where q.meeting_id = target_meeting_id
    order by q.queue_position
  ) s;

  if current_order is null or array_length(current_order, 1) is null then
    raise exception 'queue is empty';
  end if;

  if not (target_member_id = any(current_order)) then
    raise exception 'queue member not found';
  end if;

  select array_agg(s.member_id order by s.queue_position)
    into old_top4
  from (
    select q.member_id, q.queue_position
    from public.court_wait_queue q
    where q.meeting_id = target_meeting_id
      and q.status = 'waiting'
    order by q.queue_position
    limit 4
  ) s;

  member_count := array_length(current_order, 1);
  safe_position := least(target_position, member_count);
  base_order := array_remove(current_order, target_member_id);

  new_order := coalesce(base_order[1:safe_position-1], '{}'::uuid[])
    || array[target_member_id]::uuid[]
    || coalesce(base_order[safe_position:array_length(base_order,1)], '{}'::uuid[]);

  select coalesce(max(q.queue_position), 0) + member_count + 1
    into position_offset
  from public.court_wait_queue q
  where q.meeting_id = target_meeting_id;

  update public.court_wait_queue q
  set queue_position = q.queue_position + position_offset,
      updated_at = now()
  where q.meeting_id = target_meeting_id;

  for i in 1..array_length(new_order, 1) loop
    update public.court_wait_queue q
    set queue_position = i,
        updated_at = now()
    where q.meeting_id = target_meeting_id
      and q.member_id = new_order[i];
  end loop;

  select array_agg(s.member_id order by s.queue_position)
    into new_top4
  from (
    select q.member_id, q.queue_position
    from public.court_wait_queue q
    where q.meeting_id = target_meeting_id
      and q.status = 'waiting'
    order by q.queue_position
    limit 4
  ) s;

  foreach moved_member in array coalesce(new_top4, '{}'::uuid[]) loop
    if not (moved_member = any(coalesce(old_top4, '{}'::uuid[]))) then
      perform public.create_member_notification(
        moved_member,
        'court_queue_top4',
        '다음 경기 준비',
        '다음 경기 후보에 포함되었어요. 코트 주변에서 준비해주세요.',
        '현장모드',
        'meeting',
        target_meeting_id,
        jsonb_build_object(
          'meeting_id', target_meeting_id,
          'position', (
            select q.queue_position
            from public.court_wait_queue q
            where q.meeting_id = target_meeting_id
              and q.member_id = moved_member
          )
        ),
        'court-queue:' || target_meeting_id::text || ':top4:' || moved_member::text || ':' || extract(epoch from date_trunc('minute', now()))::bigint::text,
        public.current_member_id()
      );
    end if;
  end loop;

  return query
  select q.*
  from public.court_wait_queue q
  where q.meeting_id = target_meeting_id
  order by q.queue_position;
end;
$function$;

create or replace function public.sync_court_wait_queue(target_meeting_id uuid, target_member_ids uuid[])
returns setof public.court_wait_queue
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_member_id uuid;
  next_position integer;
begin
  if not public.has_baeruri_permission('attendance_manage') then
    raise exception 'attendance management permission required';
  end if;

  delete from public.court_wait_queue q
  where q.meeting_id = target_meeting_id
    and not (q.member_id = any(coalesce(target_member_ids, '{}'::uuid[])));

  select coalesce(max(q.queue_position), 0)
    into next_position
  from public.court_wait_queue q
  where q.meeting_id = target_meeting_id;

  foreach target_member_id in array coalesce(target_member_ids, '{}'::uuid[]) loop
    if exists (
      select 1
      from public.members m
      where m.id = target_member_id
        and m.approval_status = 'approved'
        and m.status = 'active'
    )
    and not exists (
      select 1
      from public.court_wait_queue q
      where q.meeting_id = target_meeting_id
        and q.member_id = target_member_id
    )
    and not exists (
      select 1
      from public.court_matches cm
      where cm.meeting_id = target_meeting_id
        and cm.status in ('waiting', 'playing')
        and target_member_id in (
          cm.player1_member_id,
          cm.player2_member_id,
          cm.player3_member_id,
          cm.player4_member_id
        )
    ) then
      next_position := next_position + 1;
      insert into public.court_wait_queue (
        meeting_id,
        member_id,
        queue_position,
        status,
        joined_at,
        updated_at
      ) values (
        target_meeting_id,
        target_member_id,
        next_position,
        'waiting',
        now(),
        now()
      );
    end if;
  end loop;

  perform public.normalize_court_wait_queue(target_meeting_id);

  return query
  select q.*
  from public.court_wait_queue q
  where q.meeting_id = target_meeting_id
  order by q.queue_position;
end;
$function$;

drop policy if exists court_wait_queue_operator_insert on public.court_wait_queue;
drop policy if exists court_wait_queue_operator_update on public.court_wait_queue;
drop policy if exists court_wait_queue_operator_delete on public.court_wait_queue;

create policy court_wait_queue_operator_insert
on public.court_wait_queue for insert to authenticated
with check ((select public.has_baeruri_permission('attendance_manage')));

create policy court_wait_queue_operator_update
on public.court_wait_queue for update to authenticated
using ((select public.has_baeruri_permission('attendance_manage')))
with check ((select public.has_baeruri_permission('attendance_manage')));

create policy court_wait_queue_operator_delete
on public.court_wait_queue for delete to authenticated
using ((select public.has_baeruri_permission('attendance_manage')));

drop policy if exists court_matches_operator_insert on public.court_matches;
drop policy if exists court_matches_operator_update on public.court_matches;
drop policy if exists court_matches_operator_delete on public.court_matches;

create policy court_matches_operator_insert
on public.court_matches for insert to authenticated
with check ((select public.has_baeruri_permission('attendance_manage')));

create policy court_matches_operator_update
on public.court_matches for update to authenticated
using ((select public.has_baeruri_permission('attendance_manage')))
with check ((select public.has_baeruri_permission('attendance_manage')));

create policy court_matches_operator_delete
on public.court_matches for delete to authenticated
using ((select public.has_baeruri_permission('attendance_manage')));

revoke execute on function public.approve_member(uuid, text) from public;
revoke execute on function public.approve_member(uuid, text) from anon;
grant execute on function public.approve_member(uuid, text) to authenticated, service_role;

revoke execute on function public.reject_member(uuid) from public;
revoke execute on function public.reject_member(uuid) from anon;
grant execute on function public.reject_member(uuid) to authenticated, service_role;

revoke execute on function public.update_member_role(uuid, text) from public;
revoke execute on function public.update_member_role(uuid, text) from anon;
grant execute on function public.update_member_role(uuid, text) to authenticated, service_role;

revoke execute on function public.transfer_club_leader(uuid) from public;
revoke execute on function public.transfer_club_leader(uuid) from anon;
grant execute on function public.transfer_club_leader(uuid) to authenticated, service_role;

revoke execute on function public.update_member_type(uuid, text) from public;
revoke execute on function public.update_member_type(uuid, text) from anon;
grant execute on function public.update_member_type(uuid, text) to authenticated, service_role;

revoke execute on function public.manage_member_attendance(uuid, uuid, text, boolean) from public;
revoke execute on function public.manage_member_attendance(uuid, uuid, text, boolean) from anon;
grant execute on function public.manage_member_attendance(uuid, uuid, text, boolean) to authenticated, service_role;

revoke execute on function public.finalize_guest_selection(uuid, uuid[]) from public;
revoke execute on function public.finalize_guest_selection(uuid, uuid[]) from anon;
grant execute on function public.finalize_guest_selection(uuid, uuid[]) to authenticated, service_role;

revoke execute on function public.set_guest_application_status(uuid, text) from public;
revoke execute on function public.set_guest_application_status(uuid, text) from anon;
grant execute on function public.set_guest_application_status(uuid, text) to authenticated, service_role;

revoke execute on function public.add_court_wait_queue_member(uuid, uuid) from public;
revoke execute on function public.add_court_wait_queue_member(uuid, uuid) from anon;
grant execute on function public.add_court_wait_queue_member(uuid, uuid) to authenticated, service_role;

revoke execute on function public.remove_court_wait_queue_member(uuid, uuid) from public;
revoke execute on function public.remove_court_wait_queue_member(uuid, uuid) from anon;
grant execute on function public.remove_court_wait_queue_member(uuid, uuid) to authenticated, service_role;

revoke execute on function public.set_court_wait_queue_paused(uuid, uuid, boolean) from public;
revoke execute on function public.set_court_wait_queue_paused(uuid, uuid, boolean) from anon;
grant execute on function public.set_court_wait_queue_paused(uuid, uuid, boolean) to authenticated, service_role;

revoke execute on function public.move_court_wait_queue_member(uuid, uuid, integer) from public;
revoke execute on function public.move_court_wait_queue_member(uuid, uuid, integer) from anon;
grant execute on function public.move_court_wait_queue_member(uuid, uuid, integer) to authenticated, service_role;

revoke execute on function public.sync_court_wait_queue(uuid, uuid[]) from public;
revoke execute on function public.sync_court_wait_queue(uuid, uuid[]) from anon;
grant execute on function public.sync_court_wait_queue(uuid, uuid[]) to authenticated, service_role;
