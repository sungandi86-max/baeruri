alter table public.tournament_matches
  add column if not exists stage text not null default 'group',
  add column if not exists round_number integer,
  add column if not exists bracket_position integer;

alter table public.tournament_matches
  drop constraint if exists tournament_matches_stage_check,
  add constraint tournament_matches_stage_check check (stage in ('group','knockout')),
  drop constraint if exists tournament_matches_round_number_check,
  add constraint tournament_matches_round_number_check check (round_number is null or round_number > 0),
  drop constraint if exists tournament_matches_bracket_position_check,
  add constraint tournament_matches_bracket_position_check check (bracket_position is null or bracket_position > 0),
  drop constraint if exists tournament_matches_stage_fields_check,
  add constraint tournament_matches_stage_fields_check check (
    (stage='group' and round_number is null and bracket_position is null)
    or (stage='knockout' and round_number is not null and bracket_position is not null)
  );

create unique index if not exists tournament_matches_one_playing_per_court_idx
  on public.tournament_matches (tournament_id,court_number)
  where status='playing' and court_number is not null;

grant select on table public.tournaments, public.tournament_teams, public.tournament_matches to authenticated;
grant insert, update, delete on table public.tournaments, public.tournament_teams to authenticated;
revoke insert, update, delete on table public.tournament_matches from authenticated;
revoke all on table public.tournaments, public.tournament_teams, public.tournament_matches from anon;

drop policy if exists tournaments_approved_read on public.tournaments;
create policy tournaments_approved_read on public.tournaments for select to authenticated using (public.is_approved_member());
drop policy if exists tournaments_operator_insert on public.tournaments;
create policy tournaments_operator_insert on public.tournaments for insert to authenticated with check (public.is_baeruri_operator());
drop policy if exists tournaments_operator_update on public.tournaments;
create policy tournaments_operator_update on public.tournaments for update to authenticated using (public.is_baeruri_operator()) with check (public.is_baeruri_operator());
drop policy if exists tournaments_operator_delete on public.tournaments;
create policy tournaments_operator_delete on public.tournaments for delete to authenticated using (public.is_baeruri_operator());

drop policy if exists tournament_teams_approved_read on public.tournament_teams;
create policy tournament_teams_approved_read on public.tournament_teams for select to authenticated using (public.is_approved_member());
drop policy if exists tournament_teams_operator_insert on public.tournament_teams;
create policy tournament_teams_operator_insert on public.tournament_teams for insert to authenticated with check (public.is_baeruri_operator());
drop policy if exists tournament_teams_operator_update on public.tournament_teams;
create policy tournament_teams_operator_update on public.tournament_teams for update to authenticated using (public.is_baeruri_operator()) with check (public.is_baeruri_operator());
drop policy if exists tournament_teams_operator_delete on public.tournament_teams;
create policy tournament_teams_operator_delete on public.tournament_teams for delete to authenticated using (public.is_baeruri_operator());

drop policy if exists tournament_matches_approved_read on public.tournament_matches;
create policy tournament_matches_approved_read on public.tournament_matches for select to authenticated using (public.is_approved_member());

create or replace function public.replace_tournament_group_matches(target_tournament_id uuid, matches jsonb)
returns setof public.tournament_matches
language plpgsql security definer set search_path=''
as $$
declare
  v_format text;
  v_court_count integer;
  v_count integer;
begin
  if not public.is_baeruri_operator() then raise exception 'operator permission required' using errcode='42501'; end if;
  if jsonb_typeof(matches) <> 'array' then raise exception 'matches must be a JSON array' using errcode='22023'; end if;
  select t.format,t.court_count into v_format,v_court_count from public.tournaments t where t.id=target_tournament_id;
  if not found then raise exception 'tournament not found' using errcode='P0002'; end if;
  if v_format not in ('group_league','group_then_knockout') then raise exception 'tournament format does not support group matches' using errcode='22023'; end if;
  if exists(select 1 from public.tournament_matches tm where tm.tournament_id=target_tournament_id and tm.stage='group' and tm.status in ('playing','finished')) then raise exception 'group matches already started or finished' using errcode='55000'; end if;
  with payload as (
    select * from jsonb_to_recordset(matches) as x(group_code text,team_a_id uuid,team_b_id uuid,court_number integer)
  )
  select count(*) into v_count from payload p
  where p.group_code is null or btrim(p.group_code)='' or p.team_a_id is null or p.team_b_id is null or p.team_a_id=p.team_b_id
    or p.court_number is null or p.court_number<1 or p.court_number>v_court_count
    or not exists(select 1 from public.tournament_teams ta where ta.id=p.team_a_id and ta.tournament_id=target_tournament_id and ta.group_code=p.group_code)
    or not exists(select 1 from public.tournament_teams tb where tb.id=p.team_b_id and tb.tournament_id=target_tournament_id and tb.group_code=p.group_code);
  if v_count>0 then raise exception 'invalid group match payload' using errcode='22023'; end if;
  delete from public.tournament_matches tm where tm.tournament_id=target_tournament_id and tm.stage='group';
  return query
  with payload as (
    select x.group_code,x.team_a_id,x.team_b_id,x.court_number,x.ordinality::integer as seq
    from jsonb_to_recordset(matches) with ordinality as x(group_code text,team_a_id uuid,team_b_id uuid,court_number integer,ordinality bigint)
  ), inserted as (
    insert into public.tournament_matches(tournament_id,group_code,match_number,team_a_id,team_b_id,court_number,status,stage,round_number,bracket_position)
    select target_tournament_id,p.group_code,p.seq,p.team_a_id,p.team_b_id,p.court_number,'waiting','group',null,null from payload p order by p.seq returning *
  ) select * from inserted order by match_number;
end;$$;

create or replace function public.replace_tournament_knockout_matches(target_tournament_id uuid, matches jsonb)
returns setof public.tournament_matches
language plpgsql security definer set search_path=''
as $$
declare
  v_format text;
  v_court_count integer;
  v_base_match_number integer;
  v_count integer;
begin
  if not public.is_baeruri_operator() then raise exception 'operator permission required' using errcode='42501'; end if;
  if jsonb_typeof(matches) <> 'array' then raise exception 'matches must be a JSON array' using errcode='22023'; end if;
  select t.format,t.court_count into v_format,v_court_count from public.tournaments t where t.id=target_tournament_id;
  if not found then raise exception 'tournament not found' using errcode='P0002'; end if;
  if v_format not in ('tournament','group_then_knockout') then raise exception 'tournament format does not support knockout matches' using errcode='22023'; end if;
  if exists(select 1 from public.tournament_matches tm where tm.tournament_id=target_tournament_id and tm.stage='knockout' and tm.status in ('playing','finished')) then raise exception 'knockout matches already started or finished' using errcode='55000'; end if;
  with payload as (
    select * from jsonb_to_recordset(matches) as x(round_number integer,bracket_position integer,team_a_id uuid,team_b_id uuid,court_number integer)
  )
  select count(*) into v_count from payload p
  where p.round_number is null or p.round_number<1 or p.bracket_position is null or p.bracket_position<1
    or p.team_a_id is null or p.team_b_id is null or p.team_a_id=p.team_b_id
    or p.court_number is null or p.court_number<1 or p.court_number>v_court_count
    or not exists(select 1 from public.tournament_teams ta where ta.id=p.team_a_id and ta.tournament_id=target_tournament_id)
    or not exists(select 1 from public.tournament_teams tb where tb.id=p.team_b_id and tb.tournament_id=target_tournament_id);
  if v_count>0 then raise exception 'invalid knockout match payload' using errcode='22023'; end if;
  if exists(
    with payload as (select * from jsonb_to_recordset(matches) as x(round_number integer,bracket_position integer))
    select 1 from payload group by round_number,bracket_position having count(*)>1
  ) then raise exception 'duplicate knockout bracket position' using errcode='23505'; end if;
  delete from public.tournament_matches tm where tm.tournament_id=target_tournament_id and tm.stage='knockout';
  select coalesce(max(tm.match_number),0) into v_base_match_number from public.tournament_matches tm where tm.tournament_id=target_tournament_id;
  return query
  with payload as (
    select x.round_number,x.bracket_position,x.team_a_id,x.team_b_id,x.court_number,x.ordinality::integer as seq
    from jsonb_to_recordset(matches) with ordinality as x(round_number integer,bracket_position integer,team_a_id uuid,team_b_id uuid,court_number integer,ordinality bigint)
  ), inserted as (
    insert into public.tournament_matches(tournament_id,group_code,match_number,team_a_id,team_b_id,court_number,status,stage,round_number,bracket_position)
    select target_tournament_id,null,v_base_match_number+p.seq,p.team_a_id,p.team_b_id,p.court_number,'waiting','knockout',p.round_number,p.bracket_position
    from payload p order by p.round_number,p.bracket_position,p.seq returning *
  ) select * from inserted order by round_number,bracket_position,match_number;
end;$$;

create or replace function public.set_tournament_match_state(target_match_id uuid,target_status text,score_a integer default null,score_b integer default null)
returns public.tournament_matches
language plpgsql security definer set search_path=''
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
end;$$;

revoke all on function public.replace_tournament_group_matches(uuid,jsonb) from public, anon;
revoke all on function public.replace_tournament_knockout_matches(uuid,jsonb) from public, anon;
revoke all on function public.set_tournament_match_state(uuid,text,integer,integer) from public, anon;
grant execute on function public.replace_tournament_group_matches(uuid,jsonb) to authenticated;
grant execute on function public.replace_tournament_knockout_matches(uuid,jsonb) to authenticated;
grant execute on function public.set_tournament_match_state(uuid,text,integer,integer) to authenticated;
