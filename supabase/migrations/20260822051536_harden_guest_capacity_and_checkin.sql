create or replace function public.submit_guest_application(
  target_meeting_id uuid,
  application_note text default null
)
returns public.guest_applications
language plpgsql
security definer
set search_path = ''
as $function$
declare
  current_member uuid;
  target_meeting public.saturday_meetings;
  occupied_count integer;
  seoul_now timestamp without time zone := now() at time zone 'Asia/Seoul';
  result_row public.guest_applications;
begin
  current_member := public.current_member_id();

  if current_member is null or not exists (
    select 1
    from public.members m
    where m.id = current_member
      and m.auth_user_id = (select auth.uid())
      and m.approval_status = 'approved'
      and m.status = 'active'
      and m.member_type = 'guest'
  ) then
    raise exception 'guest member required';
  end if;

  select *
    into target_meeting
  from public.saturday_meetings sm
  where sm.id = target_meeting_id
  for update;

  if target_meeting.id is null then
    raise exception 'meeting not found';
  end if;

  if seoul_now < target_meeting.meeting_date - 2 + time '13:00'
    or seoul_now >= target_meeting.meeting_date - 1 + time '18:00' then
    raise exception 'guest recruitment closed';
  end if;

  select
    (select count(*)
      from public.attendance a
      join public.members m on m.id = a.member_id
      where a.meeting_id = target_meeting_id
        and a.attendance_type = 'attending'
        and m.member_type in ('sponsor', 'non_sponsor'))
    +
    (select count(*)
      from public.guest_applications ga
      where ga.meeting_id = target_meeting_id
        and ga.status in ('pending', 'approved'))
    into occupied_count;

  if occupied_count >= target_meeting.capacity then
    raise exception 'meeting capacity reached';
  end if;

  insert into public.guest_applications (
    meeting_id,
    member_id,
    status,
    note,
    applied_at,
    decided_at,
    updated_at
  )
  values (
    target_meeting_id,
    current_member,
    'pending',
    nullif(btrim(application_note), ''),
    now(),
    null,
    now()
  )
  on conflict (meeting_id, member_id)
  do update set
    status = 'pending',
    note = excluded.note,
    applied_at = now(),
    decided_at = null,
    updated_at = now()
  where public.guest_applications.status in ('cancelled', 'rejected')
  returning * into result_row;

  if result_row.id is null then
    raise exception 'application already exists';
  end if;

  return result_row;
end;
$function$;

create or replace function public.set_guest_application_status(
  target_application_id uuid,
  target_status text
)
returns public.guest_applications
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_application public.guest_applications;
  target_capacity integer;
  occupied_count integer;
  result_row public.guest_applications;
begin
  if not public.is_baeruri_operator() then
    raise exception 'operator permission required';
  end if;

  if target_status not in ('waiting', 'approved', 'rejected') then
    raise exception 'invalid guest application status';
  end if;

  select ga.*
    into target_application
  from public.guest_applications ga
  where ga.id = target_application_id
  for update;

  if target_application.id is null then
    raise exception 'guest application not found';
  end if;

  if not exists (
    select 1
    from public.members m
    where m.id = target_application.member_id
      and m.approval_status = 'approved'
      and m.status = 'active'
      and m.member_type = 'guest'
  ) then
    raise exception 'approved guest member required';
  end if;

  if target_status = 'approved' and target_application.status <> 'approved' then
    select sm.capacity
      into target_capacity
    from public.saturday_meetings sm
    where sm.id = target_application.meeting_id
    for update;

    if target_capacity is null then
      raise exception 'meeting not found';
    end if;

    select
      (select count(*)
        from public.attendance a
        join public.members m on m.id = a.member_id
        where a.meeting_id = target_application.meeting_id
          and a.attendance_type = 'attending'
          and m.member_type in ('sponsor', 'non_sponsor'))
      +
      (select count(*)
        from public.guest_applications ga
        where ga.meeting_id = target_application.meeting_id
          and ga.status = 'approved'
          and ga.id <> target_application.id)
      into occupied_count;

    if occupied_count >= target_capacity then
      raise exception 'meeting capacity reached';
    end if;
  end if;

  update public.guest_applications
  set status = target_status,
      decided_at = now(),
      updated_at = now()
  where id = target_application_id
  returning * into result_row;

  return result_row;
end;
$function$;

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

create or replace function public.get_meeting_attendance(
  target_meeting_ids uuid[]
)
returns table (
  id uuid,
  meeting_id uuid,
  member_id uuid,
  guest_id uuid,
  attendance_type text,
  absence_reason text,
  checked_in boolean,
  checked_in_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  current_member uuid := public.current_member_id();
  operator_view boolean := public.is_baeruri_operator();
begin
  if not public.is_approved_member() then
    raise exception 'approved member required';
  end if;

  return query
  select
    a.id,
    a.meeting_id,
    a.member_id,
    a.guest_id,
    a.attendance_type,
    case when operator_view or a.member_id = current_member then a.absence_reason else null end,
    a.checked_in,
    a.checked_in_at,
    a.created_at,
    a.updated_at
  from public.attendance a
  where a.meeting_id = any(target_meeting_ids)
  order by a.created_at;
end;
$function$;

create or replace function public.manage_member_attendance(
  target_meeting_id uuid,
  target_member_id uuid,
  target_attendance_type text,
  target_checked_in boolean default false
)
returns public.attendance
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_member_type text;
  result_row public.attendance;
begin
  if not public.is_baeruri_operator() then
    raise exception 'operator permission required';
  end if;

  if target_attendance_type not in ('attending', 'waiting', 'cancelled') then
    raise exception 'invalid managed attendance type';
  end if;

  if not exists (select 1 from public.saturday_meetings sm where sm.id = target_meeting_id) then
    raise exception 'meeting not found';
  end if;

  select m.member_type
    into target_member_type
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
        and ga.status = 'approved'
    ) then
      raise exception 'approved guest application required';
    end if;
  elsif target_member_type not in ('sponsor', 'non_sponsor') then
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
$function$;

revoke execute on function public.submit_guest_application(uuid, text) from public;
revoke execute on function public.submit_guest_application(uuid, text) from anon;
grant execute on function public.submit_guest_application(uuid, text) to authenticated;

revoke execute on function public.set_guest_application_status(uuid, text) from public;
revoke execute on function public.set_guest_application_status(uuid, text) from anon;
grant execute on function public.set_guest_application_status(uuid, text) to authenticated;

revoke execute on function public.cancel_guest_application(uuid, uuid) from public;
revoke execute on function public.cancel_guest_application(uuid, uuid) from anon;
grant execute on function public.cancel_guest_application(uuid, uuid) to authenticated;

revoke execute on function public.get_meeting_attendance(uuid[]) from public;
revoke execute on function public.get_meeting_attendance(uuid[]) from anon;
grant execute on function public.get_meeting_attendance(uuid[]) to authenticated;

revoke execute on function public.manage_member_attendance(uuid, uuid, text, boolean) from public;
revoke execute on function public.manage_member_attendance(uuid, uuid, text, boolean) from anon;
grant execute on function public.manage_member_attendance(uuid, uuid, text, boolean) to authenticated;

revoke insert, update, delete on table public.attendance from authenticated;
revoke insert, update, delete on table public.guest_applications from authenticated;
