-- Candidate migration ONLY. Never apply to Production without isolated SQL/RLS tests.
-- Regular members may record a guest name before an invited guest is approved.
-- An unresolved name never becomes a participant_id or a preferred matchmaking pair.

create table public.meeting_guest_partner_intents (
  meeting_id uuid not null references public.saturday_meetings(id) on delete cascade,
  requester_id uuid not null references public.members(id) on delete cascade,
  guest_name text not null check (char_length(btrim(guest_name)) between 2 and 60 and guest_name = btrim(guest_name)),
  intent_version bigint not null default 1 check (intent_version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (meeting_id, requester_id)
);
alter table public.meeting_guest_partner_intents enable row level security;
revoke all on public.meeting_guest_partner_intents from public, anon, authenticated;

create table public.meeting_guest_partner_intent_audit (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null,
  requester_id uuid not null,
  operator_member_id uuid not null,
  linked_guest_member_id uuid,
  action text not null check (action in ('linked','dismissed')),
  created_at timestamptz not null default now()
);
alter table public.meeting_guest_partner_intent_audit enable row level security;
revoke all on public.meeting_guest_partner_intent_audit from public, anon, authenticated;

create function public.get_meeting_guest_partner_intents(target_meeting_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $function$
declare
  actor uuid := public.current_member_id();
  operator_access boolean := coalesce(public.has_baeruri_permission('attendance_manage'),false);
  result jsonb;
begin
  if auth.uid() is null or actor is null or not exists (
    select 1 from public.members m where m.id=actor and m.auth_user_id=auth.uid()
      and m.approval_status='approved' and m.status='active'
  ) then raise exception 'PARTNER_AUTH_REQUIRED' using errcode='42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(i) order by i.updated_at desc,i.requester_id), '[]'::jsonb)
  into result from public.meeting_guest_partner_intents i
  where i.meeting_id=target_meeting_id and (operator_access or i.requester_id=actor);
  return result;
end;
$function$;
revoke all on function public.get_meeting_guest_partner_intents(uuid) from public, anon, authenticated;
grant execute on function public.get_meeting_guest_partner_intents(uuid) to authenticated;

create function public.set_meeting_guest_partner_intent(
  target_meeting_id uuid, target_guest_name text, expected_version bigint default 0
)
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare
  actor uuid := public.current_member_id();
  meeting public.saturday_meetings;
  previous public.meeting_guest_partner_intents;
  result public.meeting_guest_partner_intents;
  normalized_name text := nullif(btrim(coalesce(target_guest_name,'')), '');
begin
  if auth.uid() is null or actor is null or not exists (
    select 1 from public.members m where m.id=actor and m.auth_user_id=auth.uid()
      and m.member_type in ('sponsor','non_sponsor')
      and m.approval_status='approved' and m.status='active'
  ) then raise exception 'PARTNER_AUTH_REQUIRED' using errcode='42501'; end if;
  select * into meeting from public.saturday_meetings
  where id=target_meeting_id for update;
  if not found then raise exception 'PARTNER_MEETING_INVALID'; end if;
  if meeting.status not in ('scheduled','open')
    or meeting.meeting_date < (now() at time zone 'Asia/Seoul')::date
  then raise exception 'PARTNER_MEETING_CLOSED'; end if;
  if not exists (
    select 1 from public.attendance a where a.meeting_id=target_meeting_id
      and a.member_id=actor and a.attendance_type in ('attending','waiting')
  ) then raise exception 'PARTNER_APPLICATION_REQUIRED'; end if;
  select * into previous from public.meeting_guest_partner_intents
  where meeting_id=target_meeting_id and requester_id=actor for update;
  if coalesce(previous.intent_version,0) is distinct from expected_version
  then raise exception 'PARTNER_VERSION_CONFLICT'; end if;

  if normalized_name is null then
    delete from public.meeting_guest_partner_intents
    where meeting_id=target_meeting_id and requester_id=actor;
    return null;
  end if;
  if char_length(normalized_name) < 2 or char_length(normalized_name) > 60
  then raise exception 'PARTNER_GUEST_NAME_INVALID'; end if;

  -- A name-only intent supersedes any linked partner, but cannot make a match.
  update public.meeting_partner_requests
    set partner_id=null, request_version=request_version+1,updated_at=now()
  where meeting_id=target_meeting_id and requester_id=actor and partner_id is not null;

  insert into public.meeting_guest_partner_intents(meeting_id,requester_id,guest_name)
  values(target_meeting_id,actor,normalized_name)
  on conflict(meeting_id,requester_id) do update
    set guest_name=excluded.guest_name,
        intent_version=public.meeting_guest_partner_intents.intent_version+1,
        updated_at=now()
  returning * into result;
  return to_jsonb(result);
end;
$function$;
revoke all on function public.set_meeting_guest_partner_intent(uuid,text,bigint) from public, anon, authenticated;
grant execute on function public.set_meeting_guest_partner_intent(uuid,text,bigint) to authenticated;

create function public.resolve_meeting_guest_partner_intent(
  target_meeting_id uuid,target_requester_id uuid,target_guest_member_id uuid,
  expected_intent_version bigint,expected_partner_version bigint
)
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare
  actor uuid := public.current_member_id();
  meeting public.saturday_meetings;
  pending public.meeting_guest_partner_intents;
  saved public.meeting_partner_requests;
begin
  if auth.uid() is null or actor is null
    or not coalesce(public.has_baeruri_permission('attendance_manage'),false)
  then raise exception 'PARTNER_OPERATOR_REQUIRED' using errcode='42501'; end if;
  select * into meeting from public.saturday_meetings
  where id=target_meeting_id for update;
  if not found then raise exception 'PARTNER_MEETING_INVALID'; end if;
  if meeting.status not in ('scheduled','open')
    or meeting.meeting_date < (now() at time zone 'Asia/Seoul')::date
  then raise exception 'PARTNER_MEETING_CLOSED'; end if;
  select * into pending from public.meeting_guest_partner_intents
  where meeting_id=target_meeting_id and requester_id=target_requester_id for update;
  if pending.requester_id is null or pending.intent_version is distinct from expected_intent_version
  then raise exception 'PARTNER_VERSION_CONFLICT'; end if;

  if not exists (
    select 1 from public.members m join public.attendance a
      on a.member_id=m.id and a.meeting_id=target_meeting_id
    where m.id=target_requester_id and m.member_type in ('sponsor','non_sponsor')
      and m.approval_status='approved' and m.status='active'
      and a.attendance_type in ('attending','waiting')
  ) then raise exception 'PARTNER_REQUESTER_NOT_PARTICIPATING'; end if;

  -- Guest is explicitly admitted for THIS meeting and has a confirmed seat.
  if not exists (
    select 1 from public.members g
    join public.meeting_guest_admissions admission
      on admission.member_id=g.id and admission.meeting_id=target_meeting_id
    join public.guest_applications application
      on application.member_id=g.id and application.meeting_id=target_meeting_id
    join public.attendance a on a.member_id=g.id and a.meeting_id=target_meeting_id
    where g.id=target_guest_member_id and g.member_type='guest'
      and g.guest_meeting_id=target_meeting_id
      and g.approval_status='approved' and g.status='active'
      and application.status in ('approved','attended')
      and a.attendance_type='attending'
  ) then raise exception 'PARTNER_GUEST_NOT_APPROVED'; end if;

  select * into saved from public.manage_meeting_partner_request(
    target_meeting_id,target_requester_id,target_guest_member_id,expected_partner_version
  );
  delete from public.meeting_guest_partner_intents
  where meeting_id=target_meeting_id and requester_id=target_requester_id;
  insert into public.meeting_guest_partner_intent_audit(
    meeting_id,requester_id,operator_member_id,linked_guest_member_id,action
  ) values (target_meeting_id,target_requester_id,actor,target_guest_member_id,'linked');
  return to_jsonb(saved);
end;
$function$;
revoke all on function public.resolve_meeting_guest_partner_intent(uuid,uuid,uuid,bigint,bigint) from public, anon, authenticated;
grant execute on function public.resolve_meeting_guest_partner_intent(uuid,uuid,uuid,bigint,bigint) to authenticated;

create function public.dismiss_meeting_guest_partner_intent(
  target_meeting_id uuid,target_requester_id uuid,expected_intent_version bigint
)
returns boolean language plpgsql security definer set search_path = '' as $function$
declare actor uuid := public.current_member_id(); removed uuid;
begin
  if auth.uid() is null or actor is null
    or not coalesce(public.has_baeruri_permission('attendance_manage'),false)
  then raise exception 'PARTNER_OPERATOR_REQUIRED' using errcode='42501'; end if;
  perform 1 from public.saturday_meetings where id=target_meeting_id for update;
  delete from public.meeting_guest_partner_intents
  where meeting_id=target_meeting_id and requester_id=target_requester_id
    and intent_version=expected_intent_version returning requester_id into removed;
  if removed is null then raise exception 'PARTNER_VERSION_CONFLICT'; end if;
  insert into public.meeting_guest_partner_intent_audit(
    meeting_id,requester_id,operator_member_id,action
  ) values(target_meeting_id,target_requester_id,actor,'dismissed');
  return true;
end;
$function$;
revoke all on function public.dismiss_meeting_guest_partner_intent(uuid,uuid,bigint) from public, anon, authenticated;
grant execute on function public.dismiss_meeting_guest_partner_intent(uuid,uuid,bigint) to authenticated;

-- Selecting any actual participant supersedes a pending guest-name intent.
create function public.clear_guest_partner_intent_on_link()
returns trigger language plpgsql security definer set search_path = '' as $function$
begin
  if new.partner_id is not null then
    delete from public.meeting_guest_partner_intents
    where meeting_id=new.meeting_id and requester_id=new.requester_id;
  end if;
  return new;
end;
$function$;
revoke all on function public.clear_guest_partner_intent_on_link() from public, anon, authenticated;
create trigger meeting_partner_request_guest_intent_clear
after insert or update of partner_id on public.meeting_partner_requests
for each row execute function public.clear_guest_partner_intent_on_link();

-- Withdrawn requesters must not keep name-only intents.
create function public.clear_guest_partner_intent_on_attendance_departure()
returns trigger language plpgsql security definer set search_path = '' as $function$
begin
  if tg_op='DELETE' then
    delete from public.meeting_guest_partner_intents
    where meeting_id=old.meeting_id and requester_id=old.member_id;
  elsif new.attendance_type not in ('attending','waiting') then
    delete from public.meeting_guest_partner_intents
    where meeting_id=new.meeting_id and requester_id=new.member_id;
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$function$;
revoke all on function public.clear_guest_partner_intent_on_attendance_departure() from public, anon, authenticated;
create trigger meeting_guest_partner_intent_attendance_departure
after update or delete on public.attendance
for each row execute function public.clear_guest_partner_intent_on_attendance_departure();

-- Guest cancellation or removal invalidates any formerly linked preferred partner.
-- Keep historical match and audit records; only future pairing preference is cleared.
create function public.clear_departed_guest_partner_links()
returns trigger language plpgsql security definer set search_path = '' as $function$
declare departing_member_id uuid;
declare departing_meeting_id uuid;
begin
  if tg_op='DELETE' then
    departing_member_id := old.member_id;
    departing_meeting_id := old.meeting_id;
  elsif new.attendance_type not in ('attending','waiting') then
    departing_member_id := new.member_id;
    departing_meeting_id := new.meeting_id;
  else
    return new;
  end if;
  if exists (select 1 from public.members m
             where m.id=departing_member_id and m.member_type='guest') then
    update public.meeting_partner_requests
    set partner_id=null,request_version=request_version+1,updated_at=now()
    where meeting_id=departing_meeting_id and partner_id=departing_member_id;
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$function$;
revoke all on function public.clear_departed_guest_partner_links() from public, anon, authenticated;
create trigger meeting_guest_partner_links_attendance_departure
after update or delete on public.attendance
for each row execute function public.clear_departed_guest_partner_links();
