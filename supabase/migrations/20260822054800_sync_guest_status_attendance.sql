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

  if target_status <> 'approved' then
    delete from public.attendance
    where meeting_id = target_application.meeting_id
      and member_id = target_application.member_id;
  end if;

  return result_row;
end;
$function$;

revoke execute on function public.set_guest_application_status(uuid, text) from public;
revoke execute on function public.set_guest_application_status(uuid, text) from anon;
grant execute on function public.set_guest_application_status(uuid, text) to authenticated;
