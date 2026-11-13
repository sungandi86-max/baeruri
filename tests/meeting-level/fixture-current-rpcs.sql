CREATE OR REPLACE FUNCTION public.get_meeting_attendance(target_meeting_ids uuid[])
 RETURNS TABLE(id uuid, meeting_id uuid, member_id uuid, guest_id uuid, attendance_type text, absence_reason text, checked_in boolean, checked_in_at timestamp with time zone, created_at timestamp with time zone, updated_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  current_member uuid := public.current_member_id();
  operator_view boolean := public.is_baeruri_operator();
begin
  if not public.is_approved_member() then raise exception 'approved member required'; end if;

  return query
  select rows.id, rows.meeting_id, rows.member_id, rows.guest_id,
    rows.attendance_type, rows.absence_reason, rows.checked_in,
    rows.checked_in_at, rows.created_at, rows.updated_at
  from (
    select a.id,a.meeting_id,a.member_id,a.guest_id,a.attendance_type,
      case when operator_view or a.member_id=current_member then a.absence_reason else null end as absence_reason,
      a.checked_in,a.checked_in_at,a.created_at,a.updated_at
    from public.attendance a
    where a.meeting_id=any(target_meeting_ids)

    union all

    select ga.id,ga.meeting_id,ga.member_id,null::uuid,'attending'::text,null::text,
      false,null::timestamptz,ga.created_at,ga.updated_at
    from public.guest_applications ga
    join public.members m on m.id=ga.member_id
    where ga.meeting_id=any(target_meeting_ids)
      and (
        ga.status in ('approved','attended')
        or (ga.status='selected' and ga.confirmed_at is not null)
      )
      and m.approval_status='approved'
      and m.status='active'
      and m.member_type='guest'
      and not exists (
        select 1 from public.attendance a
        where a.meeting_id=ga.meeting_id and a.member_id=ga.member_id
      )
  ) rows
  order by rows.created_at;
end;
$function$;
CREATE OR REPLACE FUNCTION public.manage_member_attendance(target_meeting_id uuid, target_member_id uuid, target_attendance_type text, target_checked_in boolean DEFAULT false)
 RETURNS attendance
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;
CREATE OR REPLACE FUNCTION public.submit_member_attendance(target_meeting_id uuid, target_attendance_type text, target_absence_reason text DEFAULT NULL::text)
 RETURNS attendance
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  current_member public.members;
  meeting_capacity integer;
  occupied_seats integer;
  final_attendance_type text;
  normalized_reason text;
  result_row public.attendance;
begin
  select *
    into current_member
  from public.members m
  where m.auth_user_id = (select auth.uid())
    and m.approval_status = 'approved'
    and m.status = 'active'
  limit 1;

  if current_member.id is null or current_member.member_type not in ('sponsor', 'non_sponsor') then
    raise exception 'formal member required';
  end if;

  if target_attendance_type not in ('attending', 'absent', 'cancelled') then
    raise exception 'invalid attendance type';
  end if;

  normalized_reason := nullif(btrim(target_absence_reason), '');
  if target_attendance_type = 'absent' and normalized_reason is null then
    raise exception 'absence reason required';
  end if;

  select sm.capacity
    into meeting_capacity
  from public.saturday_meetings sm
  where sm.id = target_meeting_id
    and (target_attendance_type <> 'attending' or (sm.status in ('scheduled', 'open')
      and sm.meeting_date >= (now() at time zone 'Asia/Seoul')::date))
  for update;

  if not found then
    raise exception 'meeting application unavailable';
  end if;

  final_attendance_type := target_attendance_type;
  if target_attendance_type = 'attending' and meeting_capacity is not null then
    select
      (select count(*)
        from public.attendance a
        join public.members m on m.id = a.member_id
        where a.meeting_id = target_meeting_id
          and a.member_id <> current_member.id
          and a.attendance_type = 'attending'
          and m.member_type in ('sponsor', 'non_sponsor'))
      +
      (select count(*)
        from public.guest_applications ga
        where ga.meeting_id = target_meeting_id
          and ga.status in ('selected', 'approved', 'attended'))
      into occupied_seats;

    if occupied_seats >= meeting_capacity then
      final_attendance_type := 'waiting';
    end if;
  end if;

  insert into public.attendance (
    meeting_id, member_id, guest_id, attendance_type, absence_reason,
    checked_in, checked_in_at, updated_at
  ) values (
    target_meeting_id,
    current_member.id,
    null,
    final_attendance_type,
    case when final_attendance_type = 'absent' then normalized_reason else null end,
    false,
    null,
    now()
  )
  on conflict (meeting_id, member_id)
  do update set
    attendance_type = excluded.attendance_type,
    absence_reason = excluded.absence_reason,
    checked_in = false,
    checked_in_at = null,
    updated_at = now()
  returning * into result_row;

  return result_row;
end;
$function$;