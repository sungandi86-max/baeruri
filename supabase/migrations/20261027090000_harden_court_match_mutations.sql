-- Candidate only: apply only after the client has moved all court-match writes to mutate_court_match.
create schema if not exists baeruri_match_private;
revoke all on schema baeruri_match_private from public, anon, authenticated;

alter table public.court_matches
  add column if not exists mutation_version bigint not null default 0 check (mutation_version >= 0);

do $validation$
begin
  if exists (
    select 1
    from public.court_matches cm
    where cm.status in ('waiting', 'playing')
      and (
        cm.player1_member_id is null
        or cm.player2_member_id is null
        or cm.player3_member_id is null
        or cm.player4_member_id is null
        or (
          select count(distinct roster.member_id)
          from (values
            (cm.player1_member_id), (cm.player2_member_id),
            (cm.player3_member_id), (cm.player4_member_id)
          ) as roster(member_id)
        ) <> 4
        or exists (
          select 1
          from (values
            (cm.player1_member_id), (cm.player2_member_id),
            (cm.player3_member_id), (cm.player4_member_id)
          ) as roster(member_id)
          left join public.attendance a
            on a.meeting_id = cm.meeting_id
           and a.member_id = roster.member_id
          where a.id is null or a.attendance_type <> 'attending'
        )
      )
  ) then
    raise exception 'COURT_MATCH_EXISTING_ACTIVE_DATA_INVALID' using errcode = '23514';
  end if;
end;
$validation$;

create unique index court_matches_one_active_per_court_uidx
  on public.court_matches(meeting_id, court_number)
  where status in ('waiting', 'playing');

create table baeruri_match_private.active_players (
  meeting_id uuid not null references public.saturday_meetings(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  match_id uuid not null references public.court_matches(id) on delete cascade,
  primary key (meeting_id, member_id),
  unique (match_id, member_id)
);

revoke all on baeruri_match_private.active_players from public, anon, authenticated;

insert into baeruri_match_private.active_players(meeting_id, member_id, match_id)
select cm.meeting_id, roster.member_id, cm.id
from public.court_matches cm
cross join lateral (values
  (cm.player1_member_id), (cm.player2_member_id),
  (cm.player3_member_id), (cm.player4_member_id)
) as roster(member_id)
where cm.status in ('waiting', 'playing')
  and roster.member_id is not null;

create function baeruri_match_private.lock_match_operations()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('baeruri.court_match.operations.v1', 0)
  );
  return null;
end;
$fn$;

revoke all on function baeruri_match_private.lock_match_operations() from public, anon, authenticated;

create function baeruri_match_private.enforce_match_version()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if tg_op = 'INSERT' then
    if new.mutation_version <> 0 then
      raise exception 'COURT_MATCH_STALE_VERSION' using errcode = '40001';
    end if;
  elsif new.mutation_version is distinct from old.mutation_version + 1 then
    raise exception 'COURT_MATCH_STALE_VERSION' using errcode = '40001';
  end if;
  return new;
end;
$fn$;

revoke all on function baeruri_match_private.enforce_match_version() from public, anon, authenticated;

create function baeruri_match_private.enforce_active_players()
returns trigger
language plpgsql
security definer
set search_path = ''
set lock_timeout = '3s'
as $fn$
declare
  roster uuid[];
  roster_count integer;
  target_meeting_id uuid;
begin
  target_meeting_id := case when tg_op = 'DELETE' then old.meeting_id else new.meeting_id end;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('baeruri.court_match.meeting.' || target_meeting_id::text, 0)
  );

  perform 1
  from public.saturday_meetings
  where id = target_meeting_id
  for update;

  if tg_op <> 'INSERT' then
    delete from baeruri_match_private.active_players where match_id = old.id;
  end if;

  if tg_op = 'DELETE' or new.status not in ('waiting', 'playing') then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;

  roster := array[
    new.player1_member_id, new.player2_member_id,
    new.player3_member_id, new.player4_member_id
  ];

  if pg_catalog.cardinality(roster) <> 4 or array_position(roster, null) is not null then
    raise exception 'COURT_MATCH_FOUR_PLAYERS_REQUIRED' using errcode = '23514';
  end if;

  select count(distinct player_id) into roster_count
  from unnest(roster) as players(player_id);
  if roster_count <> 4 then
    raise exception 'COURT_MATCH_DUPLICATE_PLAYER' using errcode = '23514';
  end if;

  perform 1
  from public.attendance
  where meeting_id = new.meeting_id and member_id = any(roster)
  order by member_id
  for update;

  if exists (
    select 1
    from unnest(roster) as players(player_id)
    left join public.attendance a
      on a.meeting_id = new.meeting_id and a.member_id = players.player_id
    where a.id is null or a.attendance_type <> 'attending'
  ) then
    raise exception 'COURT_MATCH_ATTENDING_PLAYER_REQUIRED' using errcode = '23514';
  end if;

  perform 1
  from baeruri_match_private.active_players
  where meeting_id = new.meeting_id and member_id = any(roster)
  order by member_id
  for update;

  insert into baeruri_match_private.active_players(meeting_id, member_id, match_id)
  select new.meeting_id, player_id, new.id
  from unnest(roster) as players(player_id)
  order by player_id;

  return new;
end;
$fn$;

revoke all on function baeruri_match_private.enforce_active_players() from public, anon, authenticated;

create function baeruri_match_private.guard_active_player_attendance()
returns trigger
language plpgsql
security definer
set search_path = ''
set lock_timeout = '3s'
as $fn$
begin
  if old.member_id is null then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('baeruri.court_match.meeting.' || old.meeting_id::text, 0)
  );
  perform 1 from public.saturday_meetings where id = old.meeting_id for update;
  perform 1
  from baeruri_match_private.active_players
  where meeting_id = old.meeting_id and member_id = old.member_id
  order by member_id
  for update;

  if found and (
    tg_op = 'DELETE'
    or new.meeting_id is distinct from old.meeting_id
    or new.member_id is distinct from old.member_id
    or new.attendance_type <> 'attending'
  ) then
    raise exception 'COURT_MATCH_ACTIVE_PLAYER_ATTENDANCE_LOCKED' using errcode = '55000';
  end if;

  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$fn$;

revoke all on function baeruri_match_private.guard_active_player_attendance() from public, anon, authenticated;

create trigger court_matches_lock_operations
before insert or update or delete on public.court_matches
for each statement execute function baeruri_match_private.lock_match_operations();

create trigger attendance_lock_match_operations
before update or delete on public.attendance
for each statement execute function baeruri_match_private.lock_match_operations();

create trigger court_matches_enforce_version
before insert or update on public.court_matches
for each row execute function baeruri_match_private.enforce_match_version();

create trigger court_matches_enforce_active_players
after insert or update or delete on public.court_matches
for each row execute function baeruri_match_private.enforce_active_players();

create trigger attendance_guard_active_court_player
before update of meeting_id, member_id, attendance_type or delete on public.attendance
for each row execute function baeruri_match_private.guard_active_player_attendance();

create function public.mutate_court_match(
  p_operation text,
  p_meeting_id uuid,
  p_match_id uuid default null,
  p_expected_version bigint default null,
  p_match_number integer default null,
  p_court_number integer default null,
  p_player_ids uuid[] default null
) returns public.court_matches
language plpgsql
security definer
set search_path = ''
set lock_timeout = '3s'
as $fn$
declare
  operator_id uuid;
  target_match public.court_matches;
  result_match public.court_matches;
  roster uuid[];
  roster_count integer;
begin
  if auth.uid() is null then
    raise exception 'COURT_MATCH_AUTHENTICATION_REQUIRED' using errcode = '42501';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('baeruri.court_match.operations.v1', 0)
  );

  if p_operation not in ('create', 'start', 'replace', 'finish', 'cancel') then
    raise exception 'COURT_MATCH_UNKNOWN_OPERATION' using errcode = '22023';
  end if;

  select m.id into operator_id
  from public.members m
  where m.auth_user_id = auth.uid()
    and m.approval_status = 'approved'
    and m.status = 'active'
    and m.role in ('operator', 'representative_operator')
    and m.attendance_manage
  for share;
  if operator_id is null or not public.has_baeruri_permission('attendance_manage') then
    raise exception 'COURT_MATCH_OPERATOR_REQUIRED' using errcode = '42501';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('baeruri.court_match.meeting.' || p_meeting_id::text, 0)
  );

  perform 1
  from public.saturday_meetings
  where id = p_meeting_id and status <> 'cancelled'
  for update;
  if not found then
    raise exception 'COURT_MATCH_MEETING_NOT_FOUND' using errcode = 'P0002';
  end if;

  if p_operation <> 'create' then
    select * into target_match
    from public.court_matches
    where id = p_match_id and meeting_id = p_meeting_id
    for update;
    if target_match.id is null then
      raise exception 'COURT_MATCH_NOT_FOUND' using errcode = 'P0002';
    end if;
    if p_expected_version is distinct from target_match.mutation_version then
      raise exception 'COURT_MATCH_STALE_VERSION' using errcode = '40001';
    end if;
  elsif p_match_id is not null or p_expected_version is not null then
    raise exception 'COURT_MATCH_CREATE_ARGUMENTS_INVALID' using errcode = '22023';
  end if;

  roster := case when p_operation in ('create', 'replace') then p_player_ids else
    array[target_match.player1_member_id, target_match.player2_member_id,
          target_match.player3_member_id, target_match.player4_member_id] end;

  if p_operation in ('create', 'replace', 'start') then
    if pg_catalog.cardinality(roster) <> 4 or array_position(roster, null) is not null then
      raise exception 'COURT_MATCH_FOUR_PLAYERS_REQUIRED' using errcode = '23514';
    end if;
    select count(distinct player_id) into roster_count
    from unnest(roster) as players(player_id);
    if roster_count <> 4 then
      raise exception 'COURT_MATCH_DUPLICATE_PLAYER' using errcode = '23514';
    end if;

    perform 1
    from public.attendance
    where meeting_id = p_meeting_id and member_id = any(roster)
    order by member_id
    for update;
    if exists (
      select 1
      from unnest(roster) as players(player_id)
      left join public.attendance a
        on a.meeting_id = p_meeting_id and a.member_id = players.player_id
      where a.id is null or a.attendance_type <> 'attending'
    ) then
      raise exception 'COURT_MATCH_ATTENDING_PLAYER_REQUIRED' using errcode = '23514';
    end if;

    perform 1
    from baeruri_match_private.active_players
    where meeting_id = p_meeting_id and member_id = any(roster)
      and (p_match_id is null or match_id <> p_match_id)
    order by member_id
    for update;
    if found then
      raise exception 'COURT_MATCH_PLAYER_ALREADY_ACTIVE' using errcode = '23505';
    end if;
  end if;

  case p_operation
    when 'create' then
      if p_match_number is null or p_match_number <= 0 or p_court_number is null or p_court_number <= 0 then
        raise exception 'COURT_MATCH_CREATE_ARGUMENTS_INVALID' using errcode = '22023';
      end if;
      insert into public.court_matches(
        meeting_id, match_number, court_number,
        player1_member_id, player2_member_id, player3_member_id, player4_member_id,
        status, started_at, mutation_version
      ) values (
        p_meeting_id, p_match_number, p_court_number,
        roster[1], roster[2], roster[3], roster[4],
        'playing', pg_catalog.clock_timestamp(), 0
      ) returning * into result_match;
    when 'start' then
      if target_match.status <> 'waiting' then
        raise exception 'COURT_MATCH_INVALID_STATE' using errcode = '55000';
      end if;
      update public.court_matches
      set status = 'playing', started_at = pg_catalog.clock_timestamp(), finished_at = null,
          mutation_version = mutation_version + 1
      where id = target_match.id returning * into result_match;
    when 'replace' then
      if target_match.status <> 'playing' then
        raise exception 'COURT_MATCH_INVALID_STATE' using errcode = '55000';
      end if;
      update public.court_matches
      set player1_member_id = roster[1], player2_member_id = roster[2],
          player3_member_id = roster[3], player4_member_id = roster[4],
          mutation_version = mutation_version + 1
      where id = target_match.id returning * into result_match;
    when 'finish' then
      if target_match.status <> 'playing' then
        raise exception 'COURT_MATCH_INVALID_STATE' using errcode = '55000';
      end if;
      update public.court_matches
      set status = 'finished', finished_at = pg_catalog.clock_timestamp(),
          mutation_version = mutation_version + 1
      where id = target_match.id returning * into result_match;
    when 'cancel' then
      if target_match.status not in ('waiting', 'playing') then
        raise exception 'COURT_MATCH_INVALID_STATE' using errcode = '55000';
      end if;
      update public.court_matches
      set status = 'cancelled', finished_at = pg_catalog.clock_timestamp(),
          mutation_version = mutation_version + 1
      where id = target_match.id returning * into result_match;
  end case;

  return result_match;
end;
$fn$;

revoke all on function public.mutate_court_match(text, uuid, uuid, bigint, integer, integer, uuid[]) from public, anon;
grant execute on function public.mutate_court_match(text, uuid, uuid, bigint, integer, integer, uuid[]) to authenticated;

-- Existing read policies remain unchanged. Mutations must use the versioned RPC.
revoke insert, update, delete on public.court_matches from authenticated;
