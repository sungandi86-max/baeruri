-- One shared opaque bearer link per meeting, independently admitted Kakao accounts.
-- Deployed after 20261110235405; preserves existing applicants and audit records.
-- The UUID is generated with 122 unpredictable bits; the URL token is its SHA-256
-- and only the token's hash remains stored in the invite table. Operators may
-- reconstruct it through an authorization-checked RPC, never via table SELECT.
-- Existing pre-release one-person links are rotated on first shared-link issue.
do $$ begin
 if (select count(*) from (select meeting_id from public.meeting_guest_invites where revoked_at is null group by meeting_id having count(*)>1) d)>0 then
  raise exception 'MULTIPLE_ACTIVE_GUEST_INVITES_NEED_MANUAL_REVIEW';
 end if;
end $$;
alter table public.meeting_guest_admissions drop constraint if exists meeting_guest_admissions_invite_id_key;
create index if not exists meeting_guest_admissions_invite_idx on public.meeting_guest_admissions(invite_id);
create unique index meeting_guest_invites_one_active_per_meeting on public.meeting_guest_invites(meeting_id) where revoked_at is null;
create or replace function baeruri_guest_private.invite_for_token(p_token text)
returns public.meeting_guest_invites language plpgsql security definer set search_path='' as $$
declare i public.meeting_guest_invites;
begin
 if p_token is null or p_token !~ '^[0-9a-f]{64}$' then raise exception 'GUEST_INVITE_UNAVAILABLE' using errcode='42501'; end if;
 select g.* into i from public.meeting_guest_invites g join public.saturday_meetings m on m.id=g.meeting_id
 where g.token_hash=encode(extensions.digest(p_token,'sha256'),'hex')
   and g.revoked_at is null and g.expires_at>clock_timestamp()
   and baeruri_guest_private.meeting_end(m)>clock_timestamp() and m.status in ('scheduled','open')
  ;
 if i.id is null then raise exception 'GUEST_INVITE_UNAVAILABLE' using errcode='42501'; end if;
 return i;
end $$;


create or replace function public.create_meeting_guest_invite(p_meeting_id uuid, p_replace_id uuid default null, p_expires_at timestamptz default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare m public.saturday_meetings; expiry timestamptz; token text; saved public.meeting_guest_invites; old_invite public.meeting_guest_invites; operator_id uuid;
begin
 if auth.uid() is null or not coalesce(public.is_baeruri_operator(),false) then raise exception 'GUEST_INVITE_OPERATOR_REQUIRED' using errcode='42501'; end if;
 operator_id:=public.current_member_id();
 select * into m from public.saturday_meetings where id=p_meeting_id for update;
 if m.id is null or m.status not in ('scheduled','open') then raise exception 'GUEST_INVITE_MEETING_CLOSED'; end if;
 expiry:=least(coalesce(p_expires_at,baeruri_guest_private.meeting_end(m)),baeruri_guest_private.meeting_end(m));
 if expiry<=clock_timestamp() then raise exception 'GUEST_INVITE_MEETING_CLOSED'; end if;
 select * into old_invite from public.meeting_guest_invites where meeting_id=p_meeting_id and revoked_at is null order by created_at desc limit 1 for update;
 if p_replace_id is not null and (old_invite.id is null or old_invite.id<>p_replace_id) then raise exception 'GUEST_INVITE_NOT_FOUND'; end if;
 if old_invite.id is not null and p_replace_id is null and old_invite.expires_at>clock_timestamp() then
  token:=encode(extensions.digest(old_invite.id::text,'sha256'),'hex');
  if old_invite.token_hash=encode(extensions.digest(token,'sha256'),'hex') then
   return jsonb_build_object('id',old_invite.id,'token',token,'expires_at',old_invite.expires_at,'reused',true);
  end if;
  -- Legacy single-person tokens cannot be recovered from stored hashes.
  -- Replace them once, preserving any existing admission assignments below.
 end if;
 if old_invite.id is not null then
  update public.meeting_guest_invites set revoked_at=coalesce(revoked_at,now()),revoked_by=coalesce(revoked_by,operator_id) where id=old_invite.id;
 end if;
 saved.id:=gen_random_uuid();
 token:=encode(extensions.digest(saved.id::text,'sha256'),'hex');
 insert into public.meeting_guest_invites(id,meeting_id,token_hash,expires_at,created_by)
 values(saved.id,p_meeting_id,encode(extensions.digest(token,'sha256'),'hex'),expiry,operator_id) returning * into saved;
 if old_invite.id is not null then
  update public.meeting_guest_admissions set invite_id=saved.id where invite_id=old_invite.id and meeting_id=p_meeting_id;
 end if;
 return jsonb_build_object('id',saved.id,'token',token,'expires_at',saved.expires_at,'reused',false);
end $$;

create or replace function public.list_meeting_guest_invites(p_meeting_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not coalesce(public.is_baeruri_operator(),false) then raise exception 'GUEST_INVITE_OPERATOR_REQUIRED' using errcode='42501'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object(
 'id',i.id,'expires_at',i.expires_at,'revoked',i.revoked_at is not null,
 'claimed',(select count(*)>0 from public.meeting_guest_admissions a where a.invite_id=i.id),
 'application_count',(select count(*) from public.meeting_guest_admissions a where a.invite_id=i.id),
 'token',case when i.revoked_at is null and i.expires_at>clock_timestamp() and i.token_hash=encode(extensions.digest(encode(extensions.digest(i.id::text,'sha256'),'hex'),'sha256'),'hex')
 then encode(extensions.digest(i.id::text,'sha256'),'hex') else null end
 ) order by i.created_at desc)
 from public.meeting_guest_invites i where i.meeting_id=p_meeting_id),'[]'::jsonb);
end $$;

create or replace function public.submit_meeting_guest_invite(p_token text,p_name text,p_gender text,p_level text,p_age_group text)
returns void language plpgsql security definer set search_path='' as $$
declare i public.meeting_guest_invites; m public.saturday_meetings; a public.meeting_guest_admissions; mid uuid; appid uuid;
begin
 if auth.uid() is null or not exists(select 1 from auth.identities where user_id=auth.uid() and provider='kakao') then raise exception 'GUEST_INVITE_KAKAO_REQUIRED' using errcode='42501'; end if;
 if exists(select 1 from public.members where auth_user_id=auth.uid() and approval_status='approved') then raise exception 'GUEST_INVITE_MEMBER_USE_APP' using errcode='42501'; end if;
 i:=baeruri_guest_private.invite_for_token(p_token);
 -- Same meeting-first order as existing selection, payment and attendance RPCs.
 select * into m from public.saturday_meetings where id=i.meeting_id for update;
 perform 1 from public.meeting_guest_invites where id=i.id for update;
 i:=baeruri_guest_private.invite_for_token(p_token);
 select * into a from public.meeting_guest_admissions where auth_user_id=auth.uid() and meeting_id=i.meeting_id;
 if a.id is not null then
  if a.invite_id<>i.id then raise exception 'GUEST_INVITE_ALREADY_APPLIED'; end if;
  return; -- Retry cannot change an accepted profile, decision, fee or attendance.
 end if;
 if clock_timestamp() >= (m.meeting_date+coalesce(m.start_time,time '00:00')) at time zone 'Asia/Seoul' then raise exception 'GUEST_INVITE_APPLICATION_CLOSED'; end if;
 if p_name is null or char_length(btrim(p_name)) not between 2 and 40 or p_gender is null or p_gender not in ('female','male') or p_level is null or p_level not in ('S','A','B','C','D','E') or p_age_group is null or p_age_group not in ('10대','20대','30대','40대','50대','60대','70대 이상') then raise exception 'GUEST_INVITE_PROFILE_REQUIRED' using errcode='22023'; end if;
 insert into public.members(name,gender,level,member_type,role,approval_status,status,guest_meeting_id,guest_age_group)
 values(btrim(p_name),p_gender,p_level,'guest','member','approved','active',i.meeting_id,p_age_group) returning id into mid;
 insert into public.meeting_guest_admissions(auth_user_id,meeting_id,invite_id,member_id) values(auth.uid(),i.meeting_id,i.id,mid);
 insert into public.guest_applications(meeting_id,member_id,status) values(i.meeting_id,mid,'waiting') returning id into appid;
 perform public.notify_baeruri_operators('guest_application_created','정모 초대 게스트 신청',btrim(p_name)||'님의 정모 한정 신청을 확인해주세요.','게스트모집','guest_application',appid,jsonb_build_object('meeting_id',i.meeting_id),'guest-invite:'||appid::text,null);
end $$;

-- Preserve grants and the trigger/RLS protections installed by the previous migration.
revoke all on function public.create_meeting_guest_invite(uuid,uuid,timestamptz),public.list_meeting_guest_invites(uuid),public.submit_meeting_guest_invite(text,text,text,text,text) from public,anon;
grant execute on function public.create_meeting_guest_invite(uuid,uuid,timestamptz),public.list_meeting_guest_invites(uuid),public.submit_meeting_guest_invite(text,text,text,text,text) to authenticated;
revoke all on function baeruri_guest_private.invite_for_token(text) from public,anon,authenticated;
notify pgrst,'reload schema';
