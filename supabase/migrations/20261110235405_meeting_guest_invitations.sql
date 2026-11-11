-- A scoped guest is an Auth identity + meeting admission, never an app membership.
-- The auth-unlinked members row is only the existing engine/payment FK projection.
create schema if not exists baeruri_guest_private;
revoke all on schema baeruri_guest_private from public, anon, authenticated;
alter table public.members add column guest_meeting_id uuid references public.saturday_meetings(id),
  add column guest_age_group text;
alter table public.members add constraint members_scoped_guest_projection check (
  guest_meeting_id is null or (auth_user_id is null and member_type='guest' and role='member'
    and member_manage=false and attendance_manage=false and fee_manage=false and guest_payment_manage=false
    and guest_age_group in ('10대','20대','30대','40대','50대','60대','70대 이상')));
create index members_guest_meeting_idx on public.members(guest_meeting_id) where guest_meeting_id is not null;
create table public.meeting_guest_invites (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.saturday_meetings(id),
  token_hash text not null unique check(length(token_hash)=64),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  revoked_by uuid references public.members(id),
  claimed_by uuid references auth.users(id),
  created_by uuid not null references public.members(id),
  created_at timestamptz not null default now()
);
create index meeting_guest_invites_meeting_idx on public.meeting_guest_invites(meeting_id);
create table public.meeting_guest_admissions (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null references auth.users(id),
  meeting_id uuid not null references public.saturday_meetings(id),
  invite_id uuid not null unique references public.meeting_guest_invites(id),
  member_id uuid not null unique references public.members(id),
  created_at timestamptz not null default now(),
  unique(auth_user_id,meeting_id)
);
alter table public.meeting_guest_invites enable row level security;
alter table public.meeting_guest_admissions enable row level security;
revoke all on public.meeting_guest_invites, public.meeting_guest_admissions from public,anon,authenticated;

create function baeruri_guest_private.meeting_end(m public.saturday_meetings)
returns timestamptz language sql immutable set search_path='' as $$
 select (m.meeting_date + coalesce(m.end_time,time '23:59:59') +
   case when m.end_time < m.start_time then interval '1 day' else interval '0' end) at time zone 'Asia/Seoul'
$$;
create function baeruri_guest_private.invite_for_token(p_token text)
returns public.meeting_guest_invites language plpgsql security definer set search_path='' as $$
declare i public.meeting_guest_invites;
begin
 if p_token is null or p_token !~ '^[0-9a-f]{64}$' then raise exception 'GUEST_INVITE_UNAVAILABLE' using errcode='42501'; end if;
 select g.* into i from public.meeting_guest_invites g join public.saturday_meetings m on m.id=g.meeting_id
 where g.token_hash=encode(extensions.digest(p_token,'sha256'),'hex')
   and g.revoked_at is null and g.expires_at>clock_timestamp()
   and baeruri_guest_private.meeting_end(m)>clock_timestamp() and m.status in ('scheduled','open')
   and (g.claimed_by is null or g.claimed_by=auth.uid());
 if i.id is null then raise exception 'GUEST_INVITE_UNAVAILABLE' using errcode='42501'; end if;
 return i;
end $$;

-- Returns only a Boolean about the caller, including after expiry/revocation.
create function public.is_meeting_invite_guest()
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.meeting_guest_admissions where auth_user_id=auth.uid())
   and not exists(select 1 from public.members where auth_user_id=auth.uid() and approval_status='approved' and status='active')
$$;
revoke all on function public.is_meeting_invite_guest() from public,anon;
grant execute on function public.is_meeting_invite_guest() to authenticated;
-- Defense in depth against every existing permissive table policy, even with an old JWT.
do $$declare t record; begin
 for t in select tablename from pg_tables where schemaname='public' loop
  execute format('create policy scoped_guest_no_direct_access on public.%I as restrictive for all to authenticated using (not (select public.is_meeting_invite_guest())) with check (not (select public.is_meeting_invite_guest()))',t.tablename);
 end loop;
end $$;
-- Public discovery now goes through the minimal token RPC, not the full meeting table.
drop policy meetings_public_read on public.saturday_meetings;
create policy meetings_approved_read on public.saturday_meetings for select to authenticated using(public.is_approved_member());
-- Internal fee resolvers are not an external API. Existing definer RPCs retain access.
revoke execute on function public.resolve_guest_fee(uuid), public.resolve_monthly_fee(uuid,integer,integer), public.normalize_court_wait_queue(uuid) from public,anon,authenticated;

create function public.create_meeting_guest_invite(p_meeting_id uuid, p_replace_id uuid default null, p_expires_at timestamptz default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare m public.saturday_meetings; expiry timestamptz; token text; saved public.meeting_guest_invites; claim_user uuid;
begin
 if auth.uid() is null or not coalesce(public.is_baeruri_operator(),false) then raise exception 'GUEST_INVITE_OPERATOR_REQUIRED' using errcode='42501'; end if;
 select * into m from public.saturday_meetings where id=p_meeting_id for update;
 if m.id is null or m.status not in ('scheduled','open') then raise exception 'GUEST_INVITE_MEETING_CLOSED'; end if;
 expiry:=least(coalesce(p_expires_at,baeruri_guest_private.meeting_end(m)),baeruri_guest_private.meeting_end(m));
 if expiry<=clock_timestamp() then raise exception 'GUEST_INVITE_MEETING_CLOSED'; end if;
 if p_replace_id is not null then
  update public.meeting_guest_invites
  set revoked_at=coalesce(revoked_at,now()), revoked_by=coalesce(revoked_by,public.current_member_id())
  where id=p_replace_id and meeting_id=p_meeting_id returning claimed_by into claim_user;
  if not found then raise exception 'GUEST_INVITE_NOT_FOUND'; end if;
  if claim_user is not null and not exists(select 1 from public.meeting_guest_admissions where invite_id=p_replace_id and auth_user_id=claim_user) then raise exception 'GUEST_INVITE_ALREADY_REISSUED'; end if;
 end if;
 token:=encode(extensions.gen_random_bytes(32),'hex');
 insert into public.meeting_guest_invites(meeting_id,token_hash,expires_at,created_by,claimed_by)
 values(p_meeting_id,encode(extensions.digest(token,'sha256'),'hex'),expiry,public.current_member_id(),claim_user) returning * into saved;
 if p_replace_id is not null then
  update public.meeting_guest_admissions set invite_id=saved.id where invite_id=p_replace_id and meeting_id=p_meeting_id and auth_user_id=claim_user;
 end if;
 return jsonb_build_object('id',saved.id,'token',token,'expires_at',saved.expires_at);
end $$;
create function public.revoke_meeting_guest_invite(p_invite_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not coalesce(public.is_baeruri_operator(),false) then raise exception 'GUEST_INVITE_OPERATOR_REQUIRED' using errcode='42501'; end if;
 perform 1 from public.saturday_meetings where id=(select meeting_id from public.meeting_guest_invites where id=p_invite_id) for update;
 update public.meeting_guest_invites
 set revoked_at=coalesce(revoked_at,now()), revoked_by=coalesce(revoked_by,public.current_member_id())
 where id=p_invite_id;
 if not found then raise exception 'GUEST_INVITE_NOT_FOUND'; end if;
end $$;
create function public.list_meeting_guest_invites(p_meeting_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not coalesce(public.is_baeruri_operator(),false) then raise exception 'GUEST_INVITE_OPERATOR_REQUIRED' using errcode='42501'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',id,'expires_at',expires_at,'revoked',revoked_at is not null,'claimed',claimed_by is not null) order by created_at desc) from public.meeting_guest_invites where meeting_id=p_meeting_id),'[]'::jsonb);
end $$;
create function public.preview_meeting_guest_invite(p_token text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare i public.meeting_guest_invites; m public.saturday_meetings;
begin
 i:=baeruri_guest_private.invite_for_token(p_token);
 select * into m from public.saturday_meetings where id=i.meeting_id;
 return jsonb_build_object('title',m.title,'date',m.meeting_date,'start',m.start_time,'end',m.end_time,'place',m.place,'expires_at',least(i.expires_at,baeruri_guest_private.meeting_end(m)));
end $$;
create function public.submit_meeting_guest_invite(p_token text,p_name text,p_gender text,p_level text,p_age_group text)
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
 update public.meeting_guest_invites set claimed_by=auth.uid() where id=i.id;
 insert into public.guest_applications(meeting_id,member_id,status) values(i.meeting_id,mid,'waiting') returning id into appid;
 perform public.notify_baeruri_operators('guest_application_created','정모 초대 게스트 신청',btrim(p_name)||'님의 정모 한정 신청을 확인해주세요.','게스트모집','guest_application',appid,jsonb_build_object('meeting_id',i.meeting_id),'guest-invite:'||appid::text,null);
end $$;
create function public.get_meeting_guest_invite_status(p_token text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare i public.meeting_guest_invites; a public.meeting_guest_admissions; result jsonb;
begin
 if auth.uid() is null then raise exception 'GUEST_INVITE_AUTH_REQUIRED' using errcode='42501'; end if;
 i:=baeruri_guest_private.invite_for_token(p_token);
 select * into a from public.meeting_guest_admissions where auth_user_id=auth.uid() and meeting_id=i.meeting_id and invite_id=i.id;
 if a.id is null then return null; end if;
 select jsonb_build_object('status',g.status,'name',m.name,'gender',m.gender,'level',m.level,'age_group',m.guest_age_group,
   'checked_in',coalesce(at.checked_in,false),'paid',coalesce(f.paid,false),'amount',f.amount,
   'matches',coalesce((select jsonb_agg(jsonb_build_object('court',c.court_number,'status',c.status,
     'players',(select jsonb_agg(jsonb_build_object('name',case when pm.member_type='guest' and pm.id<>a.member_id then '게스트 참가자' else pm.name end,'level',case when pm.member_type='guest' and pm.id<>a.member_id then null else pm.level end) order by roster.pos)
       from unnest(array[c.player1_member_id,c.player2_member_id,c.player3_member_id,c.player4_member_id]) with ordinality roster(id,pos) join public.members pm on pm.id=roster.id)))
    from public.court_matches c where c.meeting_id=a.meeting_id and c.status in ('waiting','playing')
      and a.member_id in (c.player1_member_id,c.player2_member_id,c.player3_member_id,c.player4_member_id)
      and at.attendance_type='attending' and at.checked_in and (g.confirmed_at is not null or g.status in ('approved','attended'))),'[]'::jsonb)) into result
 from public.guest_applications g join public.members m on m.id=g.member_id
 left join public.attendance at on at.meeting_id=g.meeting_id and at.member_id=g.member_id
 left join public.fee_payments f on f.guest_application_id=g.id and f.payment_type='guest'
 where g.meeting_id=a.meeting_id and g.member_id=a.member_id;
 return result;
end $$;
create function public.cancel_meeting_guest_invite_application(p_token text)
returns void language plpgsql security definer set search_path='' as $$
declare i public.meeting_guest_invites; a public.meeting_guest_admissions;
begin
 if auth.uid() is null then raise exception 'GUEST_INVITE_AUTH_REQUIRED' using errcode='42501'; end if;
 i:=baeruri_guest_private.invite_for_token(p_token);
 perform 1 from public.saturday_meetings where id=i.meeting_id for update;
 i:=baeruri_guest_private.invite_for_token(p_token);
 select * into a from public.meeting_guest_admissions where auth_user_id=auth.uid() and invite_id=i.id;
 update public.guest_applications set status='cancelled',decided_at=null,updated_at=now()
 where meeting_id=a.meeting_id and member_id=a.member_id and status in ('pending','waiting');
 if not found then raise exception 'GUEST_INVITE_NOT_CANCELLABLE'; end if;
end $$;
-- The engine's member IDs must never confer eligibility for another meeting.
create function baeruri_guest_private.guard_projection_meeting()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.members m where m.id=new.member_id and m.guest_meeting_id is not null and m.guest_meeting_id<>new.meeting_id) then raise exception 'GUEST_INVITE_MEETING_MISMATCH' using errcode='23514'; end if;
 return new;
end $$;
create trigger scoped_guest_attendance before insert or update on public.attendance for each row execute function baeruri_guest_private.guard_projection_meeting();
create trigger scoped_guest_application before insert or update on public.guest_applications for each row execute function baeruri_guest_private.guard_projection_meeting();
create trigger scoped_guest_queue before insert or update on public.court_wait_queue for each row execute function baeruri_guest_private.guard_projection_meeting();
-- Preserve the installed client write contract on new tables as well.
create trigger baeruri_client_write_contract before insert or update or delete or truncate on public.meeting_guest_invites for each statement execute function public.guard_client_table_write();
create trigger baeruri_client_write_contract before insert or update or delete or truncate on public.meeting_guest_admissions for each statement execute function public.guard_client_table_write();
revoke all on all functions in schema baeruri_guest_private from public,anon,authenticated;
revoke all on function public.create_meeting_guest_invite(uuid,uuid,timestamptz),public.revoke_meeting_guest_invite(uuid),public.list_meeting_guest_invites(uuid),public.preview_meeting_guest_invite(text),public.submit_meeting_guest_invite(text,text,text,text,text),public.get_meeting_guest_invite_status(text),public.cancel_meeting_guest_invite_application(text) from public,anon,authenticated;
grant execute on function public.preview_meeting_guest_invite(text) to anon,authenticated;
grant execute on function public.create_meeting_guest_invite(uuid,uuid,timestamptz),public.revoke_meeting_guest_invite(uuid),public.list_meeting_guest_invites(uuid),public.submit_meeting_guest_invite(text,text,text,text,text),public.get_meeting_guest_invite_status(text),public.cancel_meeting_guest_invite_application(text) to authenticated;
notify pgrst,'reload schema';

-- Guest identities are private until confirmed, including existing registered guests.
-- Formal members retain their directory behavior. External invite accounts cannot call this RPC.
create or replace function public.get_member_directory()
returns table (
  id uuid, name text, level text, birth_date date, birth_year integer, gender text,
  avatar_path text, member_type text, role text, status text
)
language plpgsql stable security definer set search_path = ''
as $function$
declare
  viewer_id uuid := public.current_member_id();
  operator_view boolean := public.is_baeruri_operator();
  regular_viewer boolean := exists(select 1 from public.members vm where vm.id=viewer_id and vm.member_type in ('sponsor','non_sponsor'));
begin
  if not public.is_approved_member() then raise exception 'approved member required'; end if;
  return query
  select m.id,m.name,m.level,
    case when m.member_type='guest' and m.id<>viewer_id and not operator_view then null else m.birth_date end,
    case when m.member_type='guest' and m.id<>viewer_id and not operator_view then null else m.birth_year end,
    case when m.member_type='guest' and m.id<>viewer_id and not operator_view then null else m.gender end,
    case when m.member_type='guest' and m.id<>viewer_id and not operator_view then null else m.avatar_path end,
    m.member_type,m.role,m.status
  from public.members m
  where m.approval_status='approved' and m.status<>'withdrawn'
    and (operator_view or m.id=viewer_id
      or (m.member_type is distinct from 'guest' and m.guest_meeting_id is null)
      or (regular_viewer and exists (
        select 1 from public.attendance viewer
        join public.saturday_meetings sm on sm.id=viewer.meeting_id
        join public.attendance target on target.meeting_id=sm.id and target.member_id=m.id
        join public.guest_applications ga on ga.meeting_id=sm.id and ga.member_id=m.id
        where viewer.member_id=viewer_id and viewer.attendance_type='attending'
          and target.attendance_type='attending'
          and (m.guest_meeting_id is null or m.guest_meeting_id=sm.id)
          and (ga.status in ('approved','attended') or (ga.status='selected' and ga.confirmed_at is not null))
          and sm.meeting_date=(now() at time zone 'Asia/Seoul')::date
          and sm.status in ('scheduled','open') and baeruri_guest_private.meeting_end(sm)>clock_timestamp()
      )))
  order by m.name;
end;
$function$;
