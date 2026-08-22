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
  result_row public.attendance;
begin
  if not public.is_baeruri_operator() then
    raise exception 'operator permission required';
  end if;

  if target_attendance_type not in ('attending', 'waiting', 'cancelled') then
    raise exception 'invalid managed attendance type';
  end if;

  if not exists (
    select 1
    from public.saturday_meetings sm
    where sm.id = target_meeting_id
  ) then
    raise exception 'meeting not found';
  end if;

  if not exists (
    select 1
    from public.members m
    where m.id = target_member_id
      and m.approval_status = 'approved'
      and m.status = 'active'
      and m.member_type in ('sponsor', 'non_sponsor')
  ) then
    raise exception 'approved formal member not found';
  end if;

  insert into public.attendance (
    meeting_id,
    member_id,
    guest_id,
    attendance_type,
    absence_reason,
    checked_in,
    checked_in_at,
    updated_at
  )
  values (
    target_meeting_id,
    target_member_id,
    null,
    target_attendance_type,
    null,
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

revoke execute on function public.manage_member_attendance(uuid, uuid, text, boolean) from public;
revoke execute on function public.manage_member_attendance(uuid, uuid, text, boolean) from anon;
grant execute on function public.manage_member_attendance(uuid, uuid, text, boolean) to authenticated;
