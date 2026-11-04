-- Candidate only. Limited approval of member-initiated return requests, not arbitrary state editing.
-- Reuses the existing attendance_manage authority used by queue pause/resume RPCs.
create function public.approve_meeting_participation_return(target_meeting_id uuid,target_member_id uuid,expected_version bigint)
returns public.meeting_participation language plpgsql security definer set search_path='' as $$
declare actor uuid:=public.current_member_id(); meeting public.saturday_meetings; previous public.meeting_participation; result public.meeting_participation;
begin
  select * into meeting from public.saturday_meetings where id=target_meeting_id for update;
  if not found or meeting.status not in ('scheduled','open') or meeting.meeting_date<>(now() at time zone 'Asia/Seoul')::date then raise exception 'PARTICIPATION_CLOSED'; end if;
  perform 1 from public.members where id=actor and status='active' and approval_status='approved' for share;
  if not found or not public.has_baeruri_permission('attendance_manage') then raise exception 'PARTICIPATION_OPERATOR_REQUIRED'; end if;
  perform 1 from public.members where id=target_member_id and status='active' and approval_status='approved' for share;
  if not found or not public.participation_checked_in(target_meeting_id,target_member_id) then raise exception 'PARTICIPATION_CHECKIN_REQUIRED'; end if;
  select * into previous from public.meeting_participation where meeting_id=target_meeting_id and member_id=target_member_id;
  if not found or previous.version is distinct from expected_version then raise exception 'PARTICIPATION_VERSION_CONFLICT'; end if;
  if previous.state<>'FINISHED_TODAY' or not previous.return_requested then raise exception 'PARTICIPATION_RETURN_REQUIRED'; end if;
  if exists(select 1 from public.court_matches c where c.meeting_id=target_meeting_id and c.status in ('waiting','playing')
    and target_member_id=any(array[c.player1_member_id,c.player2_member_id,c.player3_member_id,c.player4_member_id])) then raise exception 'PARTICIPATION_ASSIGNED'; end if;
  update public.meeting_participation set state='ACTIVE',return_requested=false,version=version+1,updated_at=now()
    where meeting_id=target_meeting_id and member_id=target_member_id returning * into result;
  delete from public.court_wait_queue where meeting_id=target_meeting_id and member_id=target_member_id;
  insert into public.court_wait_queue(meeting_id,member_id,queue_position,status,joined_at)
    values(target_meeting_id,target_member_id,(select coalesce(max(q.queue_position),0)+1 from public.court_wait_queue q where q.meeting_id=target_meeting_id),'waiting',now());
  return result;
end;
$$;
revoke all on function public.approve_meeting_participation_return(uuid,uuid,bigint) from public,anon;
grant execute on function public.approve_meeting_participation_return(uuid,uuid,bigint) to authenticated;
