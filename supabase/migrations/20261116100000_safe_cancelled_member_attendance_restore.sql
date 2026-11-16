
create or replace function public.restore_cancelled_member_attendance(
 p_meeting_id uuid,p_member_id uuid
) returns public.attendance language plpgsql security definer set search_path=''
as $fn$
declare
 meeting public.saturday_meetings;
 target public.attendance;
 result_row public.attendance;
 occupied integer;
begin
 if auth.uid() is null or not coalesce(public.has_baeruri_permission('attendance_manage'),false) then
  raise exception 'MEMBER_RESTORE_OPERATOR_REQUIRED' using errcode='42501';
 end if;
 select * into meeting from public.saturday_meetings where id=p_meeting_id for update;
 if meeting.id is null or meeting.status not in ('scheduled','open')
    or meeting.meeting_date < (clock_timestamp() at time zone 'Asia/Seoul')::date then
   raise exception 'MEMBER_RESTORE_MEETING_CLOSED' using errcode='22023';
 end if;
 select * into target from public.attendance
 where meeting_id=p_meeting_id and member_id=p_member_id for update;
 if target.id is null or target.attendance_type <> 'cancelled' then
  raise exception 'MEMBER_RESTORE_STATE_INVALID' using errcode='22023';
 end if;
 if not exists(select 1 from public.members where id=p_member_id
   and member_type in ('sponsor','non_sponsor') and status='active'
   and approval_status='approved') then
  raise exception 'MEMBER_RESTORE_MEMBER_INVALID' using errcode='22023';
 end if;
 select count(*) into occupied from (
  select a.member_id from public.attendance a
  where a.meeting_id=p_meeting_id and a.attendance_type='attending'
    and a.member_id is distinct from p_member_id
  union
  select ga.member_id from public.guest_applications ga
  where ga.meeting_id=p_meeting_id and ga.status in ('selected','approved','attended')
    and ga.member_id is distinct from p_member_id
 ) s;
 update public.attendance set
  attendance_type=case when meeting.capacity is not null and occupied>=meeting.capacity then 'waiting' else 'attending' end,
  absence_reason=null, checked_in=false,checked_in_at=null,updated_at=now()
 where id=target.id returning * into result_row;
 return result_row;
end;
$fn$;
revoke all on function public.restore_cancelled_member_attendance(uuid,uuid) from public,anon;
grant execute on function public.restore_cancelled_member_attendance(uuid,uuid) to authenticated;
