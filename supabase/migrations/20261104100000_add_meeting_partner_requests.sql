-- Candidate only: never applied to the operational database by this task.
create table public.meeting_partner_requests (
  meeting_id uuid not null references public.saturday_meetings(id) on delete cascade,
  requester_id uuid not null references public.members(id) on delete cascade,
  partner_id uuid references public.members(id) on delete cascade,
  request_version bigint not null default 1 check (request_version > 0),
  updated_at timestamptz not null default now(),
  primary key (meeting_id, requester_id),
  check (partner_id is null or requester_id <> partner_id)
);
alter table public.meeting_partner_requests enable row level security;
revoke all on public.meeting_partner_requests from public, anon, authenticated;
grant select on public.meeting_partner_requests to authenticated;
create policy meeting_partner_requests_read on public.meeting_partner_requests
for select to authenticated using (
  public.is_approved_member() and
  (requester_id = public.current_member_id() or public.has_baeruri_permission('attendance_manage'))
);

create function public.partner_request_revision(target_meeting_id uuid)
returns text language sql security definer set search_path = '' as $$
  select md5(coalesce(string_agg(r.requester_id::text || ':' || coalesce(r.partner_id::text, '') || ':' || r.request_version::text, ',' order by r.requester_id), ''))
  from public.meeting_partner_requests r where r.meeting_id = target_meeting_id;
$$;
revoke all on function public.partner_request_revision(uuid) from public, anon, authenticated;

create function public.partner_team_game_count(target_meeting_id uuid, a uuid, b uuid, excluded_match_id uuid default null)
returns integer language sql security definer set search_path = '' as $$
  select count(*)::integer from public.court_matches c
  where c.meeting_id = target_meeting_id and c.status in ('waiting','playing','finished')
    and c.id is distinct from excluded_match_id
    and ((array[c.player1_member_id,c.player2_member_id] @> array[a,b])
      or (array[c.player3_member_id,c.player4_member_id] @> array[a,b]));
$$;
revoke all on function public.partner_team_game_count(uuid,uuid,uuid,uuid) from public, anon, authenticated;

create function public.get_meeting_partner_context(target_meeting_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare result jsonb;
begin
  if not public.is_approved_member() then raise exception 'PARTNER_AUTH_REQUIRED'; end if;
  select jsonb_build_object(
    'revision', case when public.has_baeruri_permission('attendance_manage') then public.partner_request_revision(target_meeting_id) else md5(public.current_member_id()::text || ':' || coalesce((select r.request_version::text from public.meeting_partner_requests r where r.meeting_id=target_meeting_id and r.requester_id=public.current_member_id()), '0')) end,
    'requests', coalesce((select jsonb_agg(to_jsonb(r) || jsonb_build_object('games', case when r.partner_id is null then 0 else public.partner_team_game_count(r.meeting_id,r.requester_id,r.partner_id) end) order by r.requester_id)
      from public.meeting_partner_requests r where r.meeting_id = target_meeting_id
        and (r.requester_id = public.current_member_id() or public.has_baeruri_permission('attendance_manage'))), '[]'::jsonb),
    'participants', coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'name',m.name,'level',m.level,'member_type',m.member_type,'attendance_type',case when m.member_type='guest' then 'attending' else a.attendance_type end) order by m.name,m.id)
      from public.members m left join public.attendance a on a.member_id=m.id and a.meeting_id=target_meeting_id
      where m.approval_status='approved' and m.status='active' and (
        (m.member_type in ('sponsor','non_sponsor') and a.attendance_type in ('attending','waiting'))
        or (m.member_type='guest' and exists(select 1 from public.guest_applications g where g.member_id=m.id and g.meeting_id=target_meeting_id and (g.status in ('approved','attended') or (g.status='selected' and g.confirmed_at is not null)))))), '[]'::jsonb)
  ) into result;
  return result;
end;
$$;
revoke all on function public.get_meeting_partner_context(uuid) from public, anon;
grant execute on function public.get_meeting_partner_context(uuid) to authenticated;

create function public.set_meeting_partner_request(target_meeting_id uuid, target_partner_id uuid, expected_version bigint default 0)
returns public.meeting_partner_requests language plpgsql security definer set search_path = '' as $$
declare actor uuid := public.current_member_id(); meeting public.saturday_meetings; previous public.meeting_partner_requests; result public.meeting_partner_requests;
begin
  -- This lock is shared with attendance RPCs, request writes and match creation.
  select * into meeting from public.saturday_meetings where id = target_meeting_id for update;
  if not found then raise exception 'PARTNER_MEETING_INVALID'; end if;
  perform 1 from public.members where id = actor and approval_status = 'approved' and status = 'active'
    and member_type in ('sponsor','non_sponsor') for share;
  if not found then raise exception 'PARTNER_AUTH_REQUIRED'; end if;
  select * into previous from public.meeting_partner_requests where meeting_id = target_meeting_id and requester_id = actor;
  if coalesce(previous.request_version,0) is distinct from expected_version then raise exception 'PARTNER_VERSION_CONFLICT'; end if;
  if target_partner_id is not null then
    if target_partner_id = actor then raise exception 'PARTNER_SELF_REJECTED'; end if;
    if meeting.status not in ('scheduled','open') or meeting.meeting_date < (now() at time zone 'Asia/Seoul')::date then raise exception 'PARTNER_MEETING_CLOSED'; end if;
    if not exists(select 1 from public.attendance where meeting_id = target_meeting_id and member_id = actor and attendance_type in ('attending','waiting')) then raise exception 'PARTNER_APPLICATION_REQUIRED'; end if;
    perform 1 from public.members where id=target_partner_id and approval_status='approved' and status='active' for share;
    if not found then raise exception 'PARTNER_NOT_PARTICIPATING'; end if;
    if not exists(select 1 from public.members m left join public.attendance a on a.member_id=m.id and a.meeting_id=target_meeting_id
      where m.id=target_partner_id and (
        (m.member_type in ('sponsor','non_sponsor') and a.attendance_type in ('attending','waiting'))
        or (m.member_type='guest' and exists(select 1 from public.guest_applications g where g.member_id=m.id and g.meeting_id=target_meeting_id and (g.status in ('approved','attended') or (g.status='selected' and g.confirmed_at is not null)))))) then raise exception 'PARTNER_NOT_PARTICIPATING'; end if;
  end if;
  insert into public.meeting_partner_requests(meeting_id,requester_id,partner_id)
  values(target_meeting_id,actor,target_partner_id)
  on conflict(meeting_id,requester_id) do update set partner_id=excluded.partner_id,
    request_version=public.meeting_partner_requests.request_version+1,updated_at=now()
  returning * into result;
  return result;
end;
$$;
revoke all on function public.set_meeting_partner_request(uuid,uuid,bigint) from public, anon;
grant execute on function public.set_meeting_partner_request(uuid,uuid,bigint) to authenticated;

-- Serialize attendance cancellation with request and auto-match creation.
create function public.lock_partner_attendance_meeting()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.saturday_meetings where id = case when tg_op='DELETE' then old.meeting_id else new.meeting_id end for update;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function public.lock_partner_attendance_meeting() from public, anon, authenticated;
create trigger attendance_partner_meeting_lock before insert or update or delete on public.attendance
for each row execute function public.lock_partner_attendance_meeting();

create function public.cancel_departed_partner_request()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op='DELETE' then
    update public.meeting_partner_requests set partner_id=null,request_version=request_version+1,updated_at=now()
      where meeting_id=old.meeting_id and requester_id=old.member_id and partner_id is not null;
    return old;
  end if;
  if new.attendance_type not in ('attending','waiting') then
    update public.meeting_partner_requests set partner_id=null,request_version=request_version+1,updated_at=now()
      where meeting_id=new.meeting_id and requester_id=new.member_id and partner_id is not null;
  end if;
  return new;
end;
$$;
revoke all on function public.cancel_departed_partner_request() from public, anon, authenticated;
create trigger attendance_partner_request_cancel after update or delete on public.attendance
for each row execute function public.cancel_departed_partner_request();

alter publication supabase_realtime add table public.meeting_partner_requests;

create trigger court_wait_queue_partner_meeting_lock before insert or update or delete on public.court_wait_queue
for each row execute function public.lock_partner_attendance_meeting();
create trigger guest_applications_partner_meeting_lock before insert or update or delete on public.guest_applications
for each row execute function public.lock_partner_attendance_meeting();
