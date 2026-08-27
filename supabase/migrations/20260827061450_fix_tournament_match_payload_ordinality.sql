create or replace function public.replace_tournament_group_matches(
  target_tournament_id uuid,
  matches jsonb
)
returns setof public.tournament_matches
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_format text;
  v_court_count integer;
  v_count integer;
begin
  if not public.is_baeruri_operator() then
    raise exception 'operator permission required' using errcode = '42501';
  end if;

  if jsonb_typeof(matches) <> 'array' then
    raise exception 'matches must be a JSON array' using errcode = '22023';
  end if;

  select t.format, t.court_count
    into v_format, v_court_count
  from public.tournaments t
  where t.id = target_tournament_id;

  if not found then
    raise exception 'tournament not found' using errcode = 'P0002';
  end if;

  if v_format not in ('group_league', 'group_then_knockout') then
    raise exception 'tournament format does not support group matches' using errcode = '22023';
  end if;

  if exists (
    select 1
    from public.tournament_matches tm
    where tm.tournament_id = target_tournament_id
      and tm.stage = 'group'
      and tm.status in ('playing', 'finished')
  ) then
    raise exception 'group matches already started or finished' using errcode = '55000';
  end if;

  with payload as (
    select x.group_code, x.team_a_id, x.team_b_id, x.court_number
    from jsonb_array_elements(matches) as j(value)
    cross join lateral jsonb_to_record(j.value) as x(
      group_code text,
      team_a_id uuid,
      team_b_id uuid,
      court_number integer
    )
  )
  select count(*) into v_count
  from payload p
  where p.group_code is null
     or btrim(p.group_code) = ''
     or p.team_a_id is null
     or p.team_b_id is null
     or p.team_a_id = p.team_b_id
     or p.court_number is null
     or p.court_number < 1
     or p.court_number > v_court_count
     or not exists (
       select 1
       from public.tournament_teams ta
       where ta.id = p.team_a_id
         and ta.tournament_id = target_tournament_id
         and ta.group_code = p.group_code
     )
     or not exists (
       select 1
       from public.tournament_teams tb
       where tb.id = p.team_b_id
         and tb.tournament_id = target_tournament_id
         and tb.group_code = p.group_code
     );

  if v_count > 0 then
    raise exception 'invalid group match payload' using errcode = '22023';
  end if;

  delete from public.tournament_matches tm
  where tm.tournament_id = target_tournament_id
    and tm.stage = 'group';

  return query
  with payload as (
    select
      x.group_code,
      x.team_a_id,
      x.team_b_id,
      x.court_number,
      j.ordinality::integer as seq
    from jsonb_array_elements(matches) with ordinality as j(value, ordinality)
    cross join lateral jsonb_to_record(j.value) as x(
      group_code text,
      team_a_id uuid,
      team_b_id uuid,
      court_number integer
    )
  ), inserted as (
    insert into public.tournament_matches (
      tournament_id,
      group_code,
      match_number,
      team_a_id,
      team_b_id,
      court_number,
      status,
      stage,
      round_number,
      bracket_position
    )
    select
      target_tournament_id,
      p.group_code,
      p.seq,
      p.team_a_id,
      p.team_b_id,
      p.court_number,
      'waiting',
      'group',
      null,
      null
    from payload p
    order by p.seq
    returning *
  )
  select * from inserted order by match_number;
end;
$$;

create or replace function public.replace_tournament_knockout_matches(
  target_tournament_id uuid,
  matches jsonb
)
returns setof public.tournament_matches
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_format text;
  v_court_count integer;
  v_base_match_number integer;
  v_count integer;
begin
  if not public.is_baeruri_operator() then
    raise exception 'operator permission required' using errcode = '42501';
  end if;

  if jsonb_typeof(matches) <> 'array' then
    raise exception 'matches must be a JSON array' using errcode = '22023';
  end if;

  select t.format, t.court_count
    into v_format, v_court_count
  from public.tournaments t
  where t.id = target_tournament_id;

  if not found then
    raise exception 'tournament not found' using errcode = 'P0002';
  end if;

  if v_format not in ('tournament', 'group_then_knockout') then
    raise exception 'tournament format does not support knockout matches' using errcode = '22023';
  end if;

  if exists (
    select 1
    from public.tournament_matches tm
    where tm.tournament_id = target_tournament_id
      and tm.stage = 'knockout'
      and tm.status in ('playing', 'finished')
  ) then
    raise exception 'knockout matches already started or finished' using errcode = '55000';
  end if;

  with payload as (
    select x.round_number, x.bracket_position, x.team_a_id, x.team_b_id, x.court_number
    from jsonb_array_elements(matches) as j(value)
    cross join lateral jsonb_to_record(j.value) as x(
      round_number integer,
      bracket_position integer,
      team_a_id uuid,
      team_b_id uuid,
      court_number integer
    )
  )
  select count(*) into v_count
  from payload p
  where p.round_number is null
     or p.round_number < 1
     or p.bracket_position is null
     or p.bracket_position < 1
     or p.team_a_id is null
     or p.team_b_id is null
     or p.team_a_id = p.team_b_id
     or p.court_number is null
     or p.court_number < 1
     or p.court_number > v_court_count
     or not exists (
       select 1
       from public.tournament_teams ta
       where ta.id = p.team_a_id
         and ta.tournament_id = target_tournament_id
     )
     or not exists (
       select 1
       from public.tournament_teams tb
       where tb.id = p.team_b_id
         and tb.tournament_id = target_tournament_id
     );

  if v_count > 0 then
    raise exception 'invalid knockout match payload' using errcode = '22023';
  end if;

  if exists (
    with payload as (
      select x.round_number, x.bracket_position
      from jsonb_array_elements(matches) as j(value)
      cross join lateral jsonb_to_record(j.value) as x(
        round_number integer,
        bracket_position integer
      )
    )
    select 1
    from payload
    group by round_number, bracket_position
    having count(*) > 1
  ) then
    raise exception 'duplicate knockout bracket position' using errcode = '23505';
  end if;

  delete from public.tournament_matches tm
  where tm.tournament_id = target_tournament_id
    and tm.stage = 'knockout';

  select coalesce(max(tm.match_number), 0)
    into v_base_match_number
  from public.tournament_matches tm
  where tm.tournament_id = target_tournament_id;

  return query
  with payload as (
    select
      x.round_number,
      x.bracket_position,
      x.team_a_id,
      x.team_b_id,
      x.court_number,
      j.ordinality::integer as seq
    from jsonb_array_elements(matches) with ordinality as j(value, ordinality)
    cross join lateral jsonb_to_record(j.value) as x(
      round_number integer,
      bracket_position integer,
      team_a_id uuid,
      team_b_id uuid,
      court_number integer
    )
  ), inserted as (
    insert into public.tournament_matches (
      tournament_id,
      group_code,
      match_number,
      team_a_id,
      team_b_id,
      court_number,
      status,
      stage,
      round_number,
      bracket_position
    )
    select
      target_tournament_id,
      null,
      v_base_match_number + p.seq,
      p.team_a_id,
      p.team_b_id,
      p.court_number,
      'waiting',
      'knockout',
      p.round_number,
      p.bracket_position
    from payload p
    order by p.round_number, p.bracket_position, p.seq
    returning *
  )
  select * from inserted order by round_number, bracket_position, match_number;
end;
$$;

revoke all on function public.replace_tournament_group_matches(uuid, jsonb) from public, anon;
revoke all on function public.replace_tournament_knockout_matches(uuid, jsonb) from public, anon;
grant execute on function public.replace_tournament_group_matches(uuid, jsonb) to authenticated;
grant execute on function public.replace_tournament_knockout_matches(uuid, jsonb) to authenticated;
