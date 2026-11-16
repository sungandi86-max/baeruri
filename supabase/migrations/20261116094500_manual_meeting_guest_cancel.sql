
create or replace function public.cancel_manual_meeting_guest(p_application_id uuid,p_expected_version bigint)
returns public.guest_applications language plpgsql security definer set search_path=''
as $fn$
declare
 actor uuid := public.current_member_id();
 target public.guest_applications;
 meeting public.saturday_meetings;
 result_row public.guest_applications;
 mid uuid;
begin
 if auth.uid() is null or actor is null or not coalesce(public.is_baeruri_operator(),false)
    or not coalesce(public.has_baeruri_permission('attendance_manage'),false) then
   raise exception 'MANUAL_GUEST_OPERATOR_REQUIRED' using errcode='42501';
 end if;
 select ga.meeting_id into mid from public.guest_applications ga where ga.id=p_application_id;
 select * into meeting from public.saturday_meetings where id=mid for update;
 select * into target from public.guest_applications where id=p_application_id for update;
 if target.id is null or target.application_source<>'manual' or target.status not in ('approved','attended') then
   raise exception 'MANUAL_GUEST_CANCEL_INVALID' using errcode='22023';
 end if;
 if p_expected_version is distinct from target.request_version then
   raise exception 'MANUAL_GUEST_VERSION_CONFLICT' using errcode='PT409';
 end if;
 if meeting.status not in ('scheduled','open')
    or meeting.meeting_date < (clock_timestamp() at time zone 'Asia/Seoul')::date then
   raise exception 'MANUAL_GUEST_MEETING_CLOSED' using errcode='22023';
 end if;
 if exists (
    select 1 from public.court_matches cm where cm.meeting_id=mid
      and cm.status in ('waiting','playing')
      and target.member_id in (cm.player1_member_id,cm.player2_member_id,cm.player3_member_id,cm.player4_member_id)
 ) then raise exception 'COURT_MATCH_ACTIVE_PLAYER_ATTENDANCE_LOCKED' using errcode='55000'; end if;
 update public.guest_applications
 set status='cancelled',confirmed_at=null,attended_at=null,request_version=request_version+1,updated_at=now()
 where id=target.id returning * into result_row;
 update public.attendance
 set attendance_type='cancelled',checked_in=false,checked_in_at=null,updated_at=now()
 where meeting_id=mid and member_id=target.member_id;
 delete from public.court_wait_queue where meeting_id=mid and member_id=target.member_id;
 return result_row;
end;
$fn$;
revoke all on function public.cancel_manual_meeting_guest(uuid,bigint) from public,anon;
grant execute on function public.cancel_manual_meeting_guest(uuid,bigint) to authenticated;
