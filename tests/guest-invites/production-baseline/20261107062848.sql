create or replace function public.undo_member_checkin(target_meeting_id uuid, target_member_id uuid)
returns public.attendance
language plpgsql security definer set search_path to ''
as $$
declare
  meeting_row public.saturday_meetings;
  attendance_row public.attendance;
begin
  if public.current_member_id() is null or not coalesce(public.has_baeruri_permission('attendance_manage'),false) then
    raise exception 'CHECKIN_OPERATOR_REQUIRED';
  end if;
  select * into meeting_row from public.saturday_meetings where id=target_meeting_id for update;
  if not found or meeting_row.status not in ('scheduled','open')
    or meeting_row.meeting_date <> (now() at time zone 'Asia/Seoul')::date then
    raise exception 'CHECKIN_MEETING_CLOSED';
  end if;
  select * into attendance_row from public.attendance
  where meeting_id=target_meeting_id and member_id=target_member_id for update;
  if not found or not attendance_row.checked_in then
    raise exception 'CHECKIN_NOT_CHECKED_IN';
  end if;
  if exists (
    select 1 from public.court_matches c where c.meeting_id=target_meeting_id
      and c.status in ('waiting','playing')
      and target_member_id=any(array[c.player1_member_id,c.player2_member_id,c.player3_member_id,c.player4_member_id])
  ) then
    raise exception 'CHECKIN_MATCH_ASSIGNED';
  end if;
  update public.attendance
    set checked_in=false, checked_in_at=null, updated_at=now()
    where id=attendance_row.id returning * into attendance_row;
  delete from public.court_wait_queue
    where meeting_id=target_meeting_id and member_id=target_member_id;
  perform public.normalize_court_wait_queue(target_meeting_id);
  update public.meeting_participation
    set state='ACTIVE',return_requested=false,version=version+1,updated_at=now()
    where meeting_id=target_meeting_id and member_id=target_member_id;
  return attendance_row;
end;
$$;
revoke all on function public.undo_member_checkin(uuid,uuid) from public;
grant execute on function public.undo_member_checkin(uuid,uuid) to authenticated;
