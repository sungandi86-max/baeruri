alter table public.tournaments
  add column if not exists competition_type text not null default 'team',
  add column if not exists individual_win_points integer not null default 3,
  add column if not exists individual_loss_points integer not null default 0;

alter table public.tournaments
  drop constraint if exists tournaments_competition_type_check,
  add constraint tournaments_competition_type_check
    check (competition_type in ('team','individual_points')),
  drop constraint if exists tournaments_individual_win_points_check,
  add constraint tournaments_individual_win_points_check
    check (individual_win_points >= 0),
  drop constraint if exists tournaments_individual_loss_points_check,
  add constraint tournaments_individual_loss_points_check
    check (individual_loss_points >= 0);

create table public.tournament_individual_matches (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  match_number integer not null,
  player_a1_entry_id uuid not null references public.tournament_entries(id) on delete cascade,
  player_a2_entry_id uuid not null references public.tournament_entries(id) on delete cascade,
  player_b1_entry_id uuid not null references public.tournament_entries(id) on delete cascade,
  player_b2_entry_id uuid not null references public.tournament_entries(id) on delete cascade,
  court_number integer,
  team_a_score integer,
  team_b_score integer,
  status text not null default 'waiting',
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tournament_individual_matches_number_unique unique (tournament_id, match_number),
  constraint tournament_individual_matches_court_check check (court_number is null or court_number > 0),
  constraint tournament_individual_matches_score_a_check check (team_a_score is null or team_a_score >= 0),
  constraint tournament_individual_matches_score_b_check check (team_b_score is null or team_b_score >= 0),
  constraint tournament_individual_matches_status_check check (status in ('waiting','playing','finished','cancelled')),
  constraint tournament_individual_matches_distinct_players_check check (
    player_a1_entry_id <> player_a2_entry_id and
    player_a1_entry_id <> player_b1_entry_id and
    player_a1_entry_id <> player_b2_entry_id and
    player_a2_entry_id <> player_b1_entry_id and
    player_a2_entry_id <> player_b2_entry_id and
    player_b1_entry_id <> player_b2_entry_id
  )
);

create index tournament_individual_matches_tournament_status_idx
  on public.tournament_individual_matches (tournament_id, status, match_number);

create unique index tournament_individual_matches_one_playing_per_court_idx
  on public.tournament_individual_matches (tournament_id, court_number)
  where status='playing' and court_number is not null;

alter table public.tournament_individual_matches enable row level security;
revoke all on table public.tournament_individual_matches from anon;
revoke all on table public.tournament_individual_matches from authenticated;
grant select on table public.tournament_individual_matches to authenticated;

create policy tournament_individual_matches_approved_read
  on public.tournament_individual_matches
  for select to authenticated
  using (public.is_approved_member());

create trigger tournament_individual_matches_set_updated_at
before update on public.tournament_individual_matches
for each row execute function public.set_updated_at();

create or replace function public.replace_tournament_individual_matches(
  target_tournament_id uuid,
  matches jsonb
)
returns setof public.tournament_individual_matches
language plpgsql
security definer
set search_path=''
as $$
declare
  v_court_count integer;
  v_competition_type text;
  v_count integer;
begin
  if not public.is_baeruri_operator() then
    raise exception 'operator permission required' using errcode='42501';
  end if;
  if jsonb_typeof(matches) <> 'array' then
    raise exception 'matches must be a JSON array' using errcode='22023';
  end if;

  select t.court_count, t.competition_type
    into v_court_count, v_competition_type
  from public.tournaments t
  where t.id=target_tournament_id;
  if not found then raise exception 'tournament not found' using errcode='P0002'; end if;
  if v_competition_type <> 'individual_points' then
    raise exception 'tournament is not individual points mode' using errcode='22023';
  end if;

  if exists (
    select 1 from public.tournament_individual_matches m
    where m.tournament_id=target_tournament_id
      and m.status in ('playing','finished')
  ) then
    raise exception 'individual matches already started or finished' using errcode='55000';
  end if;

  with payload as (
    select x.player_a1_entry_id,x.player_a2_entry_id,x.player_b1_entry_id,x.player_b2_entry_id,x.court_number
    from jsonb_array_elements(matches) as j(value)
    cross join lateral jsonb_to_record(j.value) as x(
      player_a1_entry_id uuid,
      player_a2_entry_id uuid,
      player_b1_entry_id uuid,
      player_b2_entry_id uuid,
      court_number integer
    )
  )
  select count(*) into v_count
  from payload p
  where p.player_a1_entry_id is null or p.player_a2_entry_id is null
     or p.player_b1_entry_id is null or p.player_b2_entry_id is null
     or p.player_a1_entry_id=p.player_a2_entry_id
     or p.player_a1_entry_id=p.player_b1_entry_id
     or p.player_a1_entry_id=p.player_b2_entry_id
     or p.player_a2_entry_id=p.player_b1_entry_id
     or p.player_a2_entry_id=p.player_b2_entry_id
     or p.player_b1_entry_id=p.player_b2_entry_id
     or p.court_number is null or p.court_number < 1 or p.court_number > v_court_count
     or not exists (select 1 from public.tournament_entries e where e.id=p.player_a1_entry_id and e.tournament_id=target_tournament_id and e.status not in ('rejected','cancelled'))
     or not exists (select 1 from public.tournament_entries e where e.id=p.player_a2_entry_id and e.tournament_id=target_tournament_id and e.status not in ('rejected','cancelled'))
     or not exists (select 1 from public.tournament_entries e where e.id=p.player_b1_entry_id and e.tournament_id=target_tournament_id and e.status not in ('rejected','cancelled'))
     or not exists (select 1 from public.tournament_entries e where e.id=p.player_b2_entry_id and e.tournament_id=target_tournament_id and e.status not in ('rejected','cancelled'));

  if v_count>0 then raise exception 'invalid individual match payload' using errcode='22023'; end if;

  delete from public.tournament_individual_matches where tournament_id=target_tournament_id;

  return query
  with payload as (
    select x.player_a1_entry_id,x.player_a2_entry_id,x.player_b1_entry_id,x.player_b2_entry_id,x.court_number,j.ordinality::integer as seq
    from jsonb_array_elements(matches) with ordinality as j(value,ordinality)
    cross join lateral jsonb_to_record(j.value) as x(
      player_a1_entry_id uuid,
      player_a2_entry_id uuid,
      player_b1_entry_id uuid,
      player_b2_entry_id uuid,
      court_number integer
    )
  ), inserted as (
    insert into public.tournament_individual_matches(
      tournament_id,match_number,player_a1_entry_id,player_a2_entry_id,player_b1_entry_id,player_b2_entry_id,court_number,status
    )
    select target_tournament_id,p.seq,p.player_a1_entry_id,p.player_a2_entry_id,p.player_b1_entry_id,p.player_b2_entry_id,p.court_number,'waiting'
    from payload p order by p.seq
    returning *
  )
  select * from inserted order by match_number;
end;
$$;

create or replace function public.set_tournament_individual_match_state(
  target_match_id uuid,
  target_status text,
  score_a integer default null,
  score_b integer default null
)
returns public.tournament_individual_matches
language plpgsql
security definer
set search_path=''
as $$
declare
  v_match public.tournament_individual_matches;
  v_court_count integer;
begin
  if not public.is_baeruri_operator() then
    raise exception 'operator permission required' using errcode='42501';
  end if;

  select * into v_match
  from public.tournament_individual_matches m
  where m.id=target_match_id
  for update;
  if not found then raise exception 'match not found' using errcode='P0002'; end if;

  select t.court_count into v_court_count
  from public.tournaments t where t.id=v_match.tournament_id;

  if target_status='playing' then
    if v_match.status not in ('waiting','playing') then raise exception 'only waiting matches can be started' using errcode='22023'; end if;
    if v_match.court_number is null or v_match.court_number<1 or v_match.court_number>v_court_count then raise exception 'valid court assignment required' using errcode='22023'; end if;
    if exists (
      select 1 from public.tournament_matches tm
      where tm.tournament_id=v_match.tournament_id
        and tm.court_number=v_match.court_number
        and tm.status='playing'
    ) then raise exception 'court already has a playing match' using errcode='23505'; end if;

    update public.tournament_individual_matches
    set status='playing',started_at=coalesce(started_at,now()),finished_at=null
    where id=target_match_id returning * into v_match;

  elsif target_status='finished' then
    if v_match.status not in ('playing','finished') then raise exception 'match must be playing before finish' using errcode='22023'; end if;
    if score_a is null or score_b is null or score_a<0 or score_b<0 then raise exception 'valid scores are required' using errcode='22023'; end if;
    if score_a=score_b then raise exception 'draw score is not allowed' using errcode='22023'; end if;

    update public.tournament_individual_matches
    set status='finished',team_a_score=score_a,team_b_score=score_b,started_at=coalesce(started_at,now()),finished_at=now()
    where id=target_match_id returning * into v_match;

  elsif target_status='cancelled' then
    if v_match.status='finished' then raise exception 'finished match cannot be cancelled' using errcode='22023'; end if;
    update public.tournament_individual_matches
    set status='cancelled',finished_at=now()
    where id=target_match_id returning * into v_match;
  else
    raise exception 'unsupported target status' using errcode='22023';
  end if;

  return v_match;
end;
$$;

create or replace function public.set_tournament_match_state(
  target_match_id uuid,
  target_status text,
  score_a integer default null,
  score_b integer default null
)
returns public.tournament_matches
language plpgsql
security definer
set search_path=''
as $$
declare
  v_match public.tournament_matches;
  v_court_count integer;
  v_winner uuid;
begin
  if not public.is_baeruri_operator() then raise exception 'operator permission required' using errcode='42501'; end if;
  select tm.* into v_match from public.tournament_matches tm where tm.id=target_match_id for update;
  if not found then raise exception 'match not found' using errcode='P0002'; end if;
  select t.court_count into v_court_count from public.tournaments t where t.id=v_match.tournament_id;
  if target_status='playing' then
    if v_match.status not in ('waiting','playing') then raise exception 'only waiting matches can be started' using errcode='22023'; end if;
    if v_match.court_number is null or v_match.court_number<1 or v_match.court_number>v_court_count then raise exception 'valid court assignment required' using errcode='22023'; end if;
    if exists (
      select 1 from public.tournament_individual_matches im
      where im.tournament_id=v_match.tournament_id
        and im.court_number=v_match.court_number
        and im.status='playing'
    ) then raise exception 'court already has a playing match' using errcode='23505'; end if;
    update public.tournament_matches set status='playing',started_at=coalesce(started_at,now()),finished_at=null where id=target_match_id returning * into v_match;
  elsif target_status='finished' then
    if v_match.status not in ('playing','finished') then raise exception 'match must be playing before finish' using errcode='22023'; end if;
    if score_a is null or score_b is null or score_a<0 or score_b<0 then raise exception 'valid scores are required' using errcode='22023'; end if;
    if score_a=score_b then raise exception 'draw score is not allowed' using errcode='22023'; end if;
    v_winner:=case when score_a>score_b then v_match.team_a_id else v_match.team_b_id end;
    update public.tournament_matches set status='finished',team_a_score=score_a,team_b_score=score_b,winner_team_id=v_winner,started_at=coalesce(started_at,now()),finished_at=now() where id=target_match_id returning * into v_match;
  elsif target_status='cancelled' then
    if v_match.status='finished' then raise exception 'finished match cannot be cancelled' using errcode='22023'; end if;
    update public.tournament_matches set status='cancelled',finished_at=now() where id=target_match_id returning * into v_match;
  else
    raise exception 'unsupported target status' using errcode='22023';
  end if;
  return v_match;
end;
$$;

drop function public.get_public_tournament_entry_info(uuid);
create function public.get_public_tournament_entry_info(target_tournament_id uuid)
returns table (
  id uuid,
  name text,
  held_on date,
  event_type text,
  status text,
  is_entry_open boolean,
  competition_type text
)
language sql
stable
security definer
set search_path=''
as $$
  select t.id,t.name,t.held_on,t.event_type,t.status,(t.status='open') as is_entry_open,t.competition_type
  from public.tournaments t
  where t.id=target_tournament_id;
$$;

revoke all on function public.replace_tournament_individual_matches(uuid,jsonb) from public,anon;
revoke all on function public.set_tournament_individual_match_state(uuid,text,integer,integer) from public,anon;
revoke all on function public.get_public_tournament_entry_info(uuid) from public;
grant execute on function public.replace_tournament_individual_matches(uuid,jsonb) to authenticated;
grant execute on function public.set_tournament_individual_match_state(uuid,text,integer,integer) to authenticated;
grant execute on function public.get_public_tournament_entry_info(uuid) to anon,authenticated;
