-- Figma guest invite: self-service editing of this meeting's guest profile and preferred partner.
-- Never changes admission, payment or attendance status.
create or replace function public.get_my_meeting_guest_invite_preferences(p_token text)
returns jsonb
language plpgsql security definer set search_path to ''
as $function$
declare
  invitation public.meeting_guest_invites;
  admission public.meeting_guest_admissions;
  guest_record public.members;
  partner_row public.meeting_partner_requests;
  options jsonb;
begin
  if auth.uid() is null then
    raise exception 'GUEST_INVITE_AUTH_REQUIRED' using errcode='42501';
  end if;
  invitation := baeruri_guest_private.invite_for_token(p_token);
  select * into admission from public.meeting_guest_admissions a
    where a.auth_user_id=auth.uid()
      and a.meeting_id=invitation.meeting_id and a.invite_id=invitation.id;
  if admission.id is null then
    raise exception 'GUEST_INVITE_OWN_APPLICATION_REQUIRED' using errcode='42501';
  end if;
  select * into guest_record from public.members m
    where m.id=admission.member_id and m.member_type='guest'
      and m.guest_meeting_id=invitation.meeting_id and m.status='active';
  if guest_record.id is null then
    raise exception 'GUEST_INVITE_OWN_APPLICATION_REQUIRED' using errcode='42501';
  end if;
  select * into partner_row from public.meeting_partner_requests r
    where r.meeting_id=invitation.meeting_id and r.requester_id=admission.member_id;
  select coalesce(jsonb_agg(
    jsonb_build_object('id', m.id, 'name', m.name,
      'level', m.level, 'age_group', m.guest_age_group)
    order by m.name,m.id), '[]'::jsonb) into options
  from public.members m
  where m.id<>admission.member_id
    and m.status='active' and m.approval_status='approved'
    and (
      (m.member_type in ('sponsor','non_sponsor') and exists(
        select 1 from public.attendance a where a.meeting_id=invitation.meeting_id
          and a.member_id=m.id and a.attendance_type in ('attending','waiting')
      ))
      or (m.member_type='guest' and exists(
        select 1 from public.guest_applications g where g.meeting_id=invitation.meeting_id
          and g.member_id=m.id
          and (g.status in ('approved','attended') or (g.status='selected' and g.confirmed_at is not null))
      ))
    );
  return jsonb_build_object(
    'name',guest_record.name, 'gender',guest_record.gender,
    'level',guest_record.level, 'age_group',guest_record.guest_age_group,
    'partner_id',partner_row.partner_id,
    'partner_version',coalesce(partner_row.request_version,0),
    'candidates',options
  );
end;
$function$;

create or replace function public.update_my_meeting_guest_invite_preferences(
  p_token text, p_name text, p_gender text, p_level text, p_age_group text,
  p_partner_id uuid, p_partner_version bigint
)
returns jsonb
language plpgsql security definer set search_path to '' set lock_timeout to '3s'
as $function$
declare
  invitation public.meeting_guest_invites;
  meeting_row public.saturday_meetings;
  admission public.meeting_guest_admissions;
  application_row public.guest_applications;
  guest_record public.members;
  prior public.meeting_partner_requests;
  saved public.meeting_partner_requests;
  next_version bigint;
begin
  if auth.uid() is null or not exists(
    select 1 from auth.identities ai where ai.user_id=auth.uid() and ai.provider='kakao'
  ) then
    raise exception 'GUEST_INVITE_KAKAO_REQUIRED' using errcode='42501';
  end if;
  invitation := baeruri_guest_private.invite_for_token(p_token);
  select * into meeting_row from public.saturday_meetings m
    where m.id=invitation.meeting_id for update;
  if meeting_row.id is null or meeting_row.status not in ('scheduled','open')
    or clock_timestamp() >= (meeting_row.meeting_date+coalesce(meeting_row.start_time,time '00:00')) at time zone 'Asia/Seoul'
  then raise exception 'GUEST_INVITE_APPLICATION_CLOSED'; end if;

  select * into admission from public.meeting_guest_admissions a
    where a.auth_user_id=auth.uid()
      and a.meeting_id=invitation.meeting_id and a.invite_id=invitation.id for update;
  if admission.id is null then
    raise exception 'GUEST_INVITE_OWN_APPLICATION_REQUIRED' using errcode='42501';
  end if;
  select * into application_row from public.guest_applications g
    where g.meeting_id=invitation.meeting_id and g.member_id=admission.member_id
      and g.application_source='shared_invite' for update;
  if application_row.id is null or application_row.status not in ('waiting','pending','selected','approved') then
    raise exception 'GUEST_INVITE_APPLICATION_CLOSED';
  end if;
  select * into guest_record from public.members m
    where m.id=admission.member_id and m.member_type='guest'
      and m.guest_meeting_id=invitation.meeting_id and m.status='active'
      and m.approval_status='approved' for update;
  if guest_record.id is null then
    raise exception 'GUEST_INVITE_OWN_APPLICATION_REQUIRED' using errcode='42501';
  end if;
  if p_name is null or char_length(btrim(p_name)) not between 2 and 40
    or p_gender is null or p_gender not in ('female','male')
    or p_level is null or p_level not in ('S','A','B','C','D','E')
    or p_age_group is null or p_age_group not in ('10대','20대','30대','40대','50대','60대','70대 이상')
    or p_partner_version is null or p_partner_version < 0
  then raise exception 'GUEST_INVITE_PROFILE_REQUIRED' using errcode='22023'; end if;
  select * into prior from public.meeting_partner_requests r
    where r.meeting_id=invitation.meeting_id and r.requester_id=admission.member_id for update;
  if coalesce(prior.request_version,0) is distinct from p_partner_version then
    raise exception 'PARTNER_VERSION_CONFLICT';
  end if;
  if p_partner_id is not null then
    if p_partner_id=admission.member_id then raise exception 'PARTNER_SELF_REJECTED'; end if;
    if not exists(
      select 1 from public.members m
      where m.id=p_partner_id and m.approval_status='approved' and m.status='active'
        and (
          (m.member_type in ('sponsor','non_sponsor') and exists(
            select 1 from public.attendance a where a.meeting_id=invitation.meeting_id
              and a.member_id=m.id and a.attendance_type in ('attending','waiting')
          ))
          or (m.member_type='guest' and exists(
            select 1 from public.guest_applications g where g.meeting_id=invitation.meeting_id
              and g.member_id=m.id and
              (g.status in ('approved','attended') or (g.status='selected' and g.confirmed_at is not null))
          ))
        )
    ) then raise exception 'PARTNER_NOT_PARTICIPATING'; end if;
  end if;
  update public.members set name=btrim(p_name),gender=p_gender,
    level=p_level,guest_age_group=p_age_group
    where id=guest_record.id;
  next_version:=coalesce(prior.request_version,0);
  if p_partner_id is distinct from prior.partner_id then
    if prior.meeting_id is null then
      if p_partner_id is not null then
        insert into public.meeting_partner_requests(meeting_id,requester_id,partner_id)
          values(invitation.meeting_id,admission.member_id,p_partner_id)
          returning * into saved;
      end if;
    else
      update public.meeting_partner_requests
        set partner_id=p_partner_id,request_version=request_version+1,updated_at=now()
        where meeting_id=invitation.meeting_id and requester_id=admission.member_id
        returning * into saved;
    end if;
    next_version:=coalesce(saved.request_version,0);
  end if;
  return jsonb_build_object('saved',true,'partner_version',next_version);
end;
$function$;

revoke all on function public.get_my_meeting_guest_invite_preferences(text) from public, anon;
revoke all on function public.update_my_meeting_guest_invite_preferences(text,text,text,text,text,uuid,bigint) from public, anon;
grant execute on function public.get_my_meeting_guest_invite_preferences(text) to authenticated;
grant execute on function public.update_my_meeting_guest_invite_preferences(text,text,text,text,text,uuid,bigint) to authenticated;
