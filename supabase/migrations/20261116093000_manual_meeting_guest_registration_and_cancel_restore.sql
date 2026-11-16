
alter table public.guest_applications drop constraint guest_applications_application_source_check;
alter table public.guest_applications add constraint guest_applications_application_source_check
check (application_source = any(array['legacy'::text,'shared_invite'::text,'manual'::text]));

create or replace function public.register_manual_meeting_guest(
  p_meeting_id uuid, p_name text, p_gender text, p_level text, p_age_group text
) returns uuid language plpgsql security definer set search_path = ''
as $fn$
declare
  m public.saturday_meetings;
  new_id uuid;
  occupied integer;
begin
  if auth.uid() is null or not coalesce(public.is_baeruri_operator(), false)
     or not coalesce(public.has_baeruri_permission('attendance_manage'), false) then
    raise exception 'MANUAL_GUEST_OPERATOR_REQUIRED' using errcode = '42501';
  end if;
  if p_name is null or length(btrim(p_name)) not between 2 and 40
     or p_gender not in ('male','female')
     or p_level not in ('S','A','B','C','D','E','F')
     or p_age_group not in ('10대','20대','30대','40대','50대','60대','70대 이상') then
    raise exception 'MANUAL_GUEST_PROFILE_INVALID' using errcode='22023';
  end if;
  select * into m from public.saturday_meetings where id=p_meeting_id for update;
  if m.id is null or m.status not in ('scheduled','open')
     or m.meeting_date < (clock_timestamp() at time zone 'Asia/Seoul')::date then
    raise exception 'MANUAL_GUEST_MEETING_CLOSED' using errcode='22023';
  end if;
  select count(*) into occupied from (
    select member_id from public.attendance
    where meeting_id=p_meeting_id and attendance_type='attending' and member_id is not null
    union
    select member_id from public.guest_applications
    where meeting_id=p_meeting_id and status in ('selected','approved','attended')
  ) s;
  if m.capacity is not null and occupied >= m.capacity then
    raise exception 'MANUAL_GUEST_CAPACITY_EXCEEDED' using errcode='22023';
  end if;
  insert into public.members(
    name,gender,level,guest_age_group,guest_meeting_id,
    member_type,role,approval_status,status,approved_at
  ) values (
    btrim(p_name),p_gender,p_level,p_age_group,p_meeting_id,
    'guest','member','approved','active',now()
  ) returning id into new_id;
  insert into public.guest_applications(
    meeting_id,member_id,status,application_source,confirmed_at,selected_at,decided_at
  ) values(p_meeting_id,new_id,'approved','manual',now(),now(),now());
  insert into public.attendance(
    meeting_id,member_id,attendance_type,participant_level,checked_in,updated_at
  ) values(p_meeting_id,new_id,'attending',p_level,false,now());
  return new_id;
end;
$fn$;

create or replace function public.restore_cancelled_meeting_guest(
  p_application_id uuid, p_expected_version bigint
) returns public.guest_applications language plpgsql security definer set search_path = ''
as $fn$
declare
  actor uuid:=public.current_member_id();
  target public.guest_applications;
  meeting public.saturday_meetings;
  result_row public.guest_applications;
  mid uuid;
  occupied integer;
begin
  if auth.uid() is null or actor is null or not coalesce(public.is_baeruri_operator(),false)
     or not coalesce(public.has_baeruri_permission('attendance_manage'),false) then
    raise exception 'GUEST_RESTORE_OPERATOR_REQUIRED' using errcode='42501';
  end if;
  select ga.meeting_id into mid from public.guest_applications ga where ga.id=p_application_id;
  select * into meeting from public.saturday_meetings where id=mid for update;
  select * into target from public.guest_applications where id=p_application_id for update;
  if target.id is null or target.status <> 'cancelled'
     or target.application_source not in ('shared_invite','manual') then
    raise exception 'GUEST_RESTORE_STATE_INVALID' using errcode='22023';
  end if;
  if p_expected_version is distinct from target.request_version then
    raise exception 'GUEST_RESTORE_VERSION_CONFLICT' using errcode='PT409';
  end if;
  if meeting.status not in ('scheduled','open')
     or meeting.meeting_date < (clock_timestamp() at time zone 'Asia/Seoul')::date then
    raise exception 'GUEST_RESTORE_MEETING_CLOSED' using errcode='22023';
  end if;
  if target.application_source='manual' then
    select count(*) into occupied from (
      select member_id from public.attendance
      where meeting_id=mid and attendance_type='attending' and member_id is distinct from target.member_id
      union
      select member_id from public.guest_applications
      where meeting_id=mid and status in ('selected','approved','attended') and member_id is distinct from target.member_id
    ) s;
    if meeting.capacity is not null and occupied >= meeting.capacity then
      raise exception 'GUEST_RESTORE_CAPACITY_EXCEEDED' using errcode='22023';
    end if;
  end if;
  update public.guest_applications set
    status=case when application_source='manual' then 'approved' else 'waiting' end,
    confirmed_at=case when application_source='manual' then now() else null end,
    decided_at=case when application_source='manual' then now() else null end,
    request_version=request_version+1, updated_at=now()
  where id=p_application_id returning * into result_row;
  if target.application_source='manual' then
    insert into public.attendance(meeting_id,member_id,attendance_type,participant_level,checked_in,updated_at)
    select mid,target.member_id,'attending',m.level,false,now()
    from public.members m where m.id=target.member_id
    on conflict(meeting_id,member_id) do update set
      attendance_type='attending',absence_reason=null,checked_in=false,
      checked_in_at=null,updated_at=now();
  end if;
  return result_row;
end;
$fn$;

revoke all on function public.register_manual_meeting_guest(uuid,text,text,text,text) from public, anon;
grant execute on function public.register_manual_meeting_guest(uuid,text,text,text,text) to authenticated;
revoke all on function public.restore_cancelled_meeting_guest(uuid,bigint) from public, anon;
grant execute on function public.restore_cancelled_meeting_guest(uuid,bigint) to authenticated;
