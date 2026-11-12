alter table public.court_matches
  add column result_code text,
  add constraint court_matches_result_code_check
    check (result_code is null or result_code in ('team_a', 'team_b', 'no_record')),
  add constraint court_matches_result_status_check
    check (result_code is null or status = 'finished');

revoke all on function public.mutate_court_match(text, uuid, uuid, bigint, integer, integer, uuid[])
  from public, anon, authenticated;
drop function public.mutate_court_match(text, uuid, uuid, bigint, integer, integer, uuid[]);

create function public.mutate_court_match(
  p_operation text,
  p_meeting_id uuid,
  p_match_id uuid,
  p_expected_version bigint,
  p_match_number integer,
  p_court_number integer,
  p_player_ids uuid[],
  p_result_code text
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
  next_match_number integer;
  meeting_status text;
  meeting_court_count integer;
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

  select sm.status, sm.court_count
    into meeting_status, meeting_court_count
  from public.saturday_meetings sm
  where sm.id = p_meeting_id
  for update;
  if not found then
    raise exception 'COURT_MATCH_MEETING_NOT_FOUND' using errcode = 'P0002';
  end if;

  if p_operation in ('create', 'start', 'replace')
     and meeting_status not in ('scheduled', 'open') then
    raise exception 'COURT_MATCH_MEETING_CLOSED' using errcode = '55000';
  end if;

  if p_operation = 'create' then
    select coalesce(max(cm.match_number), 0) + 1
      into next_match_number
    from public.court_matches cm
    where cm.meeting_id = p_meeting_id;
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

  if p_operation <> 'finish' and p_result_code is not null then
    raise exception 'COURT_MATCH_RESULT_ONLY_ALLOWED_ON_FINISH' using errcode = '22023';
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
      if p_court_number is null or p_court_number <= 0 then
        raise exception 'COURT_MATCH_CREATE_ARGUMENTS_INVALID' using errcode = '22023';
      end if;
      if p_court_number > meeting_court_count then
        raise exception 'COURT_MATCH_COURT_OUT_OF_RANGE' using errcode = '22023';
      end if;
      insert into public.court_matches(
        meeting_id, match_number, court_number,
        player1_member_id, player2_member_id, player3_member_id, player4_member_id,
        status, started_at, mutation_version
      ) values (
        p_meeting_id, next_match_number, p_court_number,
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
      if p_result_code is null or p_result_code not in ('team_a', 'team_b', 'no_record') then
        raise exception 'COURT_MATCH_RESULT_REQUIRED' using errcode = '22023';
      end if;
      update public.court_matches
      set status = 'finished', result_code = p_result_code,
          finished_at = pg_catalog.clock_timestamp(),
          mutation_version = mutation_version + 1
      where id = target_match.id returning * into result_match;
    when 'cancel' then
      if target_match.status not in ('waiting', 'playing') then
        raise exception 'COURT_MATCH_INVALID_STATE' using errcode = '55000';
      end if;
      update public.court_matches
      set status = 'cancelled', result_code = null,
          finished_at = pg_catalog.clock_timestamp(),
          mutation_version = mutation_version + 1
      where id = target_match.id returning * into result_match;
      -- The notification trigger returns players after finish, but cancellation
      -- also releases their active roster. Return eligible players atomically.
      insert into public.court_wait_queue(meeting_id,member_id,queue_position,status,joined_at,updated_at)
      select p_meeting_id,players.member_id,
        (select coalesce(max(q.queue_position),0) from public.court_wait_queue q where q.meeting_id=p_meeting_id)
          + row_number() over(order by players.ordinality),
        'waiting',pg_catalog.clock_timestamp(),pg_catalog.clock_timestamp()
      from unnest(array[target_match.player1_member_id,target_match.player2_member_id,
        target_match.player3_member_id,target_match.player4_member_id]) with ordinality players(member_id,ordinality)
      join public.members m on m.id=players.member_id and m.approval_status='approved' and m.status='active'
      join public.attendance a on a.meeting_id=p_meeting_id and a.member_id=players.member_id
        and a.attendance_type='attending' and a.checked_in
      where not exists(select 1 from public.court_wait_queue q where q.meeting_id=p_meeting_id and q.member_id=players.member_id)
      on conflict(meeting_id,member_id) do nothing;
      perform public.normalize_court_wait_queue(p_meeting_id);
  end case;

  return result_match;
end;
$fn$;

revoke all on function public.mutate_court_match(text, uuid, uuid, bigint, integer, integer, uuid[], text)
  from public, anon;
grant execute on function public.mutate_court_match(text, uuid, uuid, bigint, integer, integer, uuid[], text)
  to authenticated;

revoke insert, update, delete on public.court_matches from authenticated;
