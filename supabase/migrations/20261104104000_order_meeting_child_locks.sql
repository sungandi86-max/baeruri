-- Preserve existing RPC bodies and ACLs; acquire the meeting before child-row locks.
-- CREATE OR REPLACE retains ownership and existing EXECUTE grants.

-- Source: 20260825123608_harden_member_attendance_contract.sql; set_court_wait_queue_paused
create or replace function public.set_court_wait_queue_paused(target_meeting_id uuid, target_member_id uuid, target_paused boolean)
returns setof public.court_wait_queue
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if not public.has_baeruri_permission('attendance_manage') then raise exception 'attendance management permission required'; end if;
  -- BEGIN MEETING FIRST LOCK
  perform 1 from public.saturday_meetings sm where sm.id=target_meeting_id for update;
  -- END MEETING FIRST LOCK

  update public.court_wait_queue set status=case when target_paused then 'paused' else 'waiting' end,updated_at=now()
  where meeting_id=target_meeting_id and member_id=target_member_id;
  if not found then raise exception 'queue member not found'; end if;
  perform public.normalize_court_wait_queue(target_meeting_id);
  return query select * from public.court_wait_queue where meeting_id=target_meeting_id order by queue_position;
end; $function$;

-- Source: 20260825123608_harden_member_attendance_contract.sql; add_court_wait_queue_member
create or replace function public.add_court_wait_queue_member(target_meeting_id uuid, target_member_id uuid)
returns setof public.court_wait_queue
language plpgsql
security definer
set search_path = ''
as $function$
declare next_position integer;
begin
  if not public.has_baeruri_permission('attendance_manage') then raise exception 'attendance management permission required'; end if;
  -- BEGIN MEETING FIRST LOCK
  perform 1 from public.saturday_meetings sm where sm.id=target_meeting_id for update;
  -- END MEETING FIRST LOCK

  if not exists(select 1 from public.saturday_meetings sm where sm.id=target_meeting_id and sm.status <> 'cancelled') then raise exception 'meeting not found'; end if;
  if not exists(select 1 from public.members m where m.id=target_member_id and m.approval_status='approved' and m.status='active') then raise exception 'approved member required'; end if;
  if exists(select 1 from public.court_matches cm where cm.meeting_id=target_meeting_id and cm.status in ('waiting','playing') and target_member_id in (cm.player1_member_id,cm.player2_member_id,cm.player3_member_id,cm.player4_member_id)) then raise exception 'member already assigned to match'; end if;
  select coalesce(max(queue_position),0)+1 into next_position from public.court_wait_queue where meeting_id=target_meeting_id;
  insert into public.court_wait_queue(meeting_id,member_id,queue_position,status,joined_at,updated_at)
  values(target_meeting_id,target_member_id,next_position,'waiting',now(),now())
  on conflict(meeting_id,member_id) do update set status='waiting',updated_at=now();
  return query select * from public.court_wait_queue where meeting_id=target_meeting_id order by queue_position;
end; $function$;

-- Source: 20260825123608_harden_member_attendance_contract.sql; remove_court_wait_queue_member
create or replace function public.remove_court_wait_queue_member(target_meeting_id uuid, target_member_id uuid)
returns setof public.court_wait_queue
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if not public.has_baeruri_permission('attendance_manage') then raise exception 'attendance management permission required'; end if;
  -- BEGIN MEETING FIRST LOCK
  perform 1 from public.saturday_meetings sm where sm.id=target_meeting_id for update;
  -- END MEETING FIRST LOCK

  delete from public.court_wait_queue where meeting_id=target_meeting_id and member_id=target_member_id;
  perform public.normalize_court_wait_queue(target_meeting_id);
  return query select * from public.court_wait_queue where meeting_id=target_meeting_id order by queue_position;
end; $function$;

-- Source: 20260825123608_harden_member_attendance_contract.sql; move_court_wait_queue_member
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
  -- BEGIN MEETING FIRST LOCK
  perform 1 from public.saturday_meetings sm where sm.id=target_meeting_id for update;
  -- END MEETING FIRST LOCK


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

-- Source: 20260825123608_harden_member_attendance_contract.sql; sync_court_wait_queue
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
  -- BEGIN MEETING FIRST LOCK
  perform 1 from public.saturday_meetings sm where sm.id=target_meeting_id for update;
  -- END MEETING FIRST LOCK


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

-- Source: 20260823072354_fix_normalize_court_wait_queue_positive_positions.sql; normalize_court_wait_queue
create or replace function public.normalize_court_wait_queue(target_meeting_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  position_offset integer;
begin

  -- BEGIN MEETING FIRST LOCK
  perform 1 from public.saturday_meetings sm where sm.id=target_meeting_id for update;
  -- END MEETING FIRST LOCK
  select coalesce(max(q.queue_position), 0) + count(*)::integer + 1
    into position_offset
  from public.court_wait_queue q
  where q.meeting_id = target_meeting_id;

  if position_offset is null or position_offset < 1 then
    position_offset := 1;
  end if;

  update public.court_wait_queue q
  set queue_position = q.queue_position + position_offset,
      updated_at = now()
  where q.meeting_id = target_meeting_id;

  with ranked as (
    select
      q.meeting_id,
      q.member_id,
      row_number() over (
        order by
          case when q.status = 'waiting' then 0 else 1 end,
          q.queue_position,
          q.joined_at,
          q.member_id
      )::integer as new_position
    from public.court_wait_queue q
    where q.meeting_id = target_meeting_id
  )
  update public.court_wait_queue q
  set queue_position = r.new_position,
      updated_at = now()
  from ranked r
  where q.meeting_id = r.meeting_id
    and q.member_id = r.member_id;
end;
$$;

-- Source: 20260825101913_add_member_permissions_and_guest_waitlist_automation.sql; manage_member_attendance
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
  -- BEGIN MEETING FIRST LOCK
  perform 1 from public.saturday_meetings sm where sm.id=target_meeting_id for update;
  -- END MEETING FIRST LOCK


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

-- Source: 20260822051536_harden_guest_capacity_and_checkin.sql; cancel_guest_application
create or replace function public.cancel_guest_application(
  target_application_id uuid,
  target_member_id uuid
)
returns public.guest_applications
language plpgsql
security definer
set search_path = ''
as $function$
declare
  current_member uuid := public.current_member_id();
  result_row public.guest_applications;
begin
  if current_member is null or current_member <> target_member_id then
    raise exception 'own guest application required';
  end if;
  -- BEGIN MEETING FIRST LOCK
  perform 1 from public.saturday_meetings sm where sm.id=(select ga.meeting_id from public.guest_applications ga where ga.id=target_application_id) for update;
  -- END MEETING FIRST LOCK


  update public.guest_applications
  set status = 'cancelled',
      decided_at = null,
      updated_at = now()
  where id = target_application_id
    and member_id = current_member
    and status in ('pending', 'waiting')
  returning * into result_row;

  if result_row.id is null then
    raise exception 'application not cancellable';
  end if;

  return result_row;
end;
$function$;

-- Source: 20260825124902_restore_guest_selection_operator_guards.sql; set_guest_application_status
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
  if not public.is_baeruri_operator() then
    raise exception 'operator permission required';
  end if;
  -- BEGIN MEETING FIRST LOCK
  perform 1 from public.saturday_meetings sm where sm.id=(select ga.meeting_id from public.guest_applications ga where ga.id=target_application_id) for update;
  -- END MEETING FIRST LOCK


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

-- Source: 20260825101913_add_member_permissions_and_guest_waitlist_automation.sql; set_guest_fee_paid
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
  -- BEGIN MEETING FIRST LOCK
  perform 1 from public.saturday_meetings sm where sm.id=(select ga.meeting_id from public.guest_applications ga where ga.id=target_guest_application_id) for update;
  -- END MEETING FIRST LOCK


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
