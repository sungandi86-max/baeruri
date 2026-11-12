-- Keep member attendance capacity aligned with guest seats reserved by the
-- existing selection lifecycle. The meeting row lock serializes this count
-- with guest selection and attendance changes.

create or replace function public.submit_member_attendance(
  target_meeting_id uuid,
  target_attendance_type text,
  target_absence_reason text default null
)
returns public.attendance
language plpgsql
security definer
set search_path = ''
as $function$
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
