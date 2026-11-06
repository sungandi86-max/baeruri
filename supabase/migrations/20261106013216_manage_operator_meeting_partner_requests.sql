-- Operator-only preferred-partner management. The member self-service RPC remains unchanged.
create table public.meeting_partner_request_audit (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null,
  requester_id uuid not null,
  old_partner_id uuid,
  new_partner_id uuid,
  old_request_version bigint not null check (old_request_version >= 0),
  new_request_version bigint not null check (new_request_version > old_request_version),
  operator_member_id uuid not null,
  action text not null check (action in ('set','change','cancel')),
  created_at timestamptz not null default now()
);

alter table public.meeting_partner_request_audit enable row level security;
revoke all on public.meeting_partner_request_audit from public, anon, authenticated;

-- Operator context eligibility and read-only guest notes depend on these rows.
-- Preserve the existing publication and add only missing tables so repeated
-- application fails neither existing subscriptions nor this migration.
do $publication$
begin
  if not exists(select 1 from pg_catalog.pg_publication where pubname='supabase_realtime') then
    raise exception 'PARTNER_REALTIME_PUBLICATION_MISSING';
  end if;
  if not exists(
    select 1 from pg_catalog.pg_publication_tables
    where pubname='supabase_realtime' and schemaname='public' and tablename='guest_applications'
  ) then
    alter publication supabase_realtime add table public.guest_applications;
  end if;
  if not exists(
    select 1 from pg_catalog.pg_publication_tables
    where pubname='supabase_realtime' and schemaname='public' and tablename='members'
  ) then
    alter publication supabase_realtime add table public.members;
  end if;
end;
$publication$;

create function public.get_operator_meeting_partner_context(target_meeting_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare result jsonb;
begin
  if public.current_member_id() is null
    or not coalesce(public.has_baeruri_permission('attendance_manage'),false) then
    raise exception 'PARTNER_OPERATOR_REQUIRED';
  end if;
  if not exists(select 1 from public.saturday_meetings where id=target_meeting_id) then
    raise exception 'PARTNER_MEETING_INVALID';
  end if;

  select jsonb_build_object(
    'revision', public.partner_request_revision(target_meeting_id),
    'requests', coalesce((
      select jsonb_agg(
        to_jsonb(r) || jsonb_build_object(
          'games', case when r.partner_id is null then 0
            else public.partner_team_game_count(r.meeting_id,r.requester_id,r.partner_id) end
        )
        order by r.requester_id
      )
      from public.meeting_partner_requests r
      where r.meeting_id=target_meeting_id
    ), '[]'::jsonb),
    'participants', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id',m.id,
          'name',m.name,
          'level',m.level,
          'member_type',m.member_type,
          'attendance_type',case when m.member_type='guest' then 'attending' else a.attendance_type end,
          'application_status',case when m.member_type='guest' then g.status else a.attendance_type end,
          'guest_note',g.note
        )
        order by m.name,m.id
      )
      from public.members m
      left join public.attendance a
        on a.member_id=m.id and a.meeting_id=target_meeting_id
      left join lateral (
        select ga.status,ga.note,ga.confirmed_at
        from public.guest_applications ga
        where ga.member_id=m.id and ga.meeting_id=target_meeting_id
        limit 1
      ) g on m.member_type='guest'
      where m.approval_status='approved' and m.status='active' and (
        (m.member_type in ('sponsor','non_sponsor') and a.attendance_type in ('attending','waiting'))
        or (m.member_type='guest' and (
          g.status in ('approved','attended')
          or (g.status='selected' and g.confirmed_at is not null)
        ))
      )
    ), '[]'::jsonb)
  ) into result;
  return result;
end;
$$;

revoke all on function public.get_operator_meeting_partner_context(uuid) from public, anon;
grant execute on function public.get_operator_meeting_partner_context(uuid) to authenticated;

create function public.manage_meeting_partner_request(
  target_meeting_id uuid,
  target_requester_id uuid,
  target_partner_id uuid,
  expected_version bigint
)
returns public.meeting_partner_requests
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := public.current_member_id();
  meeting public.saturday_meetings;
  previous public.meeting_partner_requests;
  result public.meeting_partner_requests;
  next_version bigint;
  audit_action text;
begin
  if actor is null or not coalesce(public.has_baeruri_permission('attendance_manage'),false) then
    raise exception 'PARTNER_OPERATOR_REQUIRED';
  end if;

  -- This meeting-first lock matches attendance, queue, request and match creation.
  select * into meeting
  from public.saturday_meetings
  where id=target_meeting_id
  for update;
  if not found then raise exception 'PARTNER_MEETING_INVALID'; end if;
  if meeting.status not in ('scheduled','open')
    or meeting.meeting_date < (now() at time zone 'Asia/Seoul')::date then
    raise exception 'PARTNER_MEETING_CLOSED';
  end if;

  select * into previous
  from public.meeting_partner_requests
  where meeting_id=target_meeting_id and requester_id=target_requester_id
  for update;
  if coalesce(previous.request_version,0) is distinct from expected_version then
    raise exception 'PARTNER_VERSION_CONFLICT';
  end if;

  -- Lock members in UUID order so two operators cannot invert participant locks.
  perform 1
  from public.members m
  where m.id = any(array[target_requester_id,target_partner_id]::uuid[])
  order by m.id
  for share;

  if not exists(
    select 1
    from public.members m
    left join public.attendance a
      on a.member_id=m.id and a.meeting_id=target_meeting_id
    where m.id=target_requester_id
      and m.approval_status='approved' and m.status='active'
      and (
        (m.member_type in ('sponsor','non_sponsor') and a.attendance_type in ('attending','waiting'))
        or (m.member_type='guest' and exists(
          select 1 from public.guest_applications g
          where g.member_id=m.id and g.meeting_id=target_meeting_id
            and (g.status in ('approved','attended')
              or (g.status='selected' and g.confirmed_at is not null))
        ))
      )
  ) then raise exception 'PARTNER_REQUESTER_NOT_PARTICIPATING'; end if;

  if target_partner_id is not null then
    if target_partner_id=target_requester_id then raise exception 'PARTNER_SELF_REJECTED'; end if;
    if not exists(
      select 1
      from public.members m
      left join public.attendance a
        on a.member_id=m.id and a.meeting_id=target_meeting_id
      where m.id=target_partner_id
        and m.approval_status='approved' and m.status='active'
        and (
          (m.member_type in ('sponsor','non_sponsor') and a.attendance_type in ('attending','waiting'))
          or (m.member_type='guest' and exists(
            select 1 from public.guest_applications g
            where g.member_id=m.id and g.meeting_id=target_meeting_id
              and (g.status in ('approved','attended')
                or (g.status='selected' and g.confirmed_at is not null))
          ))
        )
    ) then raise exception 'PARTNER_NOT_PARTICIPATING'; end if;
  end if;

  if target_partner_id is null and previous.partner_id is null then
    if previous.requester_id is null then return null; end if;
    return previous;
  end if;
  if previous.requester_id is not null and target_partner_id is not distinct from previous.partner_id then
    return previous;
  end if;

  if previous.requester_id is null then
    insert into public.meeting_partner_requests(meeting_id,requester_id,partner_id)
    values(target_meeting_id,target_requester_id,target_partner_id)
    returning * into result;
    audit_action := 'set';
  else
    update public.meeting_partner_requests
    set partner_id=target_partner_id,
        request_version=request_version+1,
        updated_at=now()
    where meeting_id=target_meeting_id and requester_id=target_requester_id
    returning * into result;
    audit_action := case when target_partner_id is null then 'cancel'
      when previous.partner_id is null then 'set' else 'change' end;
  end if;

  next_version := result.request_version;
  insert into public.meeting_partner_request_audit(
    meeting_id,requester_id,old_partner_id,new_partner_id,
    old_request_version,new_request_version,operator_member_id,action
  ) values(
    target_meeting_id,target_requester_id,previous.partner_id,result.partner_id,
    coalesce(previous.request_version,0),next_version,actor,audit_action
  );
  return result;
end;
$$;

revoke all on function public.manage_meeting_partner_request(uuid,uuid,uuid,bigint) from public, anon;
grant execute on function public.manage_meeting_partner_request(uuid,uuid,uuid,bigint) to authenticated;
