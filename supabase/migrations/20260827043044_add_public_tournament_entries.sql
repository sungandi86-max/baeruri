create table if not exists public.tournament_entries (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  name text not null,
  level text,
  phone text,
  note text,
  status text not null default 'pending',
  team_id uuid references public.tournament_teams(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tournament_entries_name_check check (btrim(name) <> ''),
  constraint tournament_entries_status_check check (status in ('pending','paired','rejected','cancelled')),
  constraint tournament_entries_pair_check check (
    (status = 'paired' and team_id is not null)
    or
    (status <> 'paired' and team_id is null)
  )
);

create index if not exists tournament_entries_tournament_status_idx
  on public.tournament_entries (tournament_id, status, created_at);

create index if not exists tournament_entries_team_id_idx
  on public.tournament_entries (team_id)
  where team_id is not null;

create unique index if not exists tournament_entries_tournament_phone_unique_idx
  on public.tournament_entries (tournament_id, phone)
  where phone is not null and btrim(phone) <> '' and status in ('pending','paired');

alter table public.tournament_entries enable row level security;

revoke all on table public.tournament_entries from anon;
revoke all on table public.tournament_entries from authenticated;
grant select on table public.tournament_entries to authenticated;

drop policy if exists tournament_entries_operator_read on public.tournament_entries;
create policy tournament_entries_operator_read
  on public.tournament_entries
  for select
  to authenticated
  using (public.is_baeruri_operator());

drop trigger if exists tournament_entries_set_updated_at on public.tournament_entries;
create trigger tournament_entries_set_updated_at
before update on public.tournament_entries
for each row execute function public.set_updated_at();

create or replace function public.submit_tournament_entry(
  target_tournament_id uuid,
  participant_name text,
  participant_level text default null,
  participant_phone text default null,
  participant_note text default null
)
returns table (
  entry_id uuid,
  tournament_id uuid,
  applicant_name text,
  status text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := nullif(btrim(participant_name), '');
  v_level text := nullif(btrim(participant_level), '');
  v_phone text := nullif(regexp_replace(coalesce(participant_phone, ''), '[^0-9+]', '', 'g'), '');
  v_note text := nullif(btrim(participant_note), '');
  v_status text;
  v_entry public.tournament_entries;
begin
  select t.status into v_status
  from public.tournaments t
  where t.id = target_tournament_id;

  if not found then
    raise exception 'tournament not found' using errcode = 'P0002';
  end if;

  if v_status <> 'open' then
    raise exception 'tournament entry is not open' using errcode = '55000';
  end if;

  if v_name is null then
    raise exception 'participant name is required' using errcode = '22023';
  end if;

  if v_phone is not null and exists (
    select 1
    from public.tournament_entries e
    where e.tournament_id = target_tournament_id
      and e.phone = v_phone
      and e.status in ('pending','paired')
  ) then
    raise exception 'entry already exists for this phone number' using errcode = '23505';
  end if;

  insert into public.tournament_entries (
    tournament_id, name, level, phone, note, status
  ) values (
    target_tournament_id, v_name, v_level, v_phone, v_note, 'pending'
  )
  returning * into v_entry;

  return query
  select v_entry.id, v_entry.tournament_id, v_entry.name, v_entry.status, v_entry.created_at;
end;
$$;

create or replace function public.pair_tournament_entries(
  target_tournament_id uuid,
  entry_a_id uuid,
  entry_b_id uuid,
  target_team_name text,
  target_level text default null,
  target_note text default null
)
returns public.tournament_teams
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entry_a public.tournament_entries;
  v_entry_b public.tournament_entries;
  v_team public.tournament_teams;
  v_team_name text := nullif(btrim(target_team_name), '');
  v_level text := nullif(btrim(target_level), '');
  v_note text := nullif(btrim(target_note), '');
begin
  if not public.is_baeruri_operator() then
    raise exception 'operator permission required' using errcode = '42501';
  end if;

  if entry_a_id = entry_b_id then
    raise exception 'two different entries are required' using errcode = '22023';
  end if;

  if v_team_name is null then
    raise exception 'team name is required' using errcode = '22023';
  end if;

  perform 1 from public.tournaments t where t.id = target_tournament_id for update;
  if not found then
    raise exception 'tournament not found' using errcode = 'P0002';
  end if;

  select * into v_entry_a
  from public.tournament_entries e
  where e.id = entry_a_id
  for update;

  select * into v_entry_b
  from public.tournament_entries e
  where e.id = entry_b_id
  for update;

  if v_entry_a.id is null or v_entry_b.id is null then
    raise exception 'entry not found' using errcode = 'P0002';
  end if;

  if v_entry_a.tournament_id <> target_tournament_id or v_entry_b.tournament_id <> target_tournament_id then
    raise exception 'entries must belong to the tournament' using errcode = '22023';
  end if;

  if v_entry_a.status <> 'pending' or v_entry_b.status <> 'pending'
     or v_entry_a.team_id is not null or v_entry_b.team_id is not null then
    raise exception 'entries must be pending and unpaired' using errcode = '55000';
  end if;

  insert into public.tournament_teams (
    tournament_id, team_name, player1, player2, level, note
  ) values (
    target_tournament_id,
    v_team_name,
    v_entry_a.name,
    v_entry_b.name,
    v_level,
    v_note
  )
  returning * into v_team;

  update public.tournament_entries
  set status = 'paired', team_id = v_team.id
  where id in (entry_a_id, entry_b_id);

  return v_team;
end;
$$;

create or replace function public.unpair_tournament_team(
  target_team_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_team public.tournament_teams;
begin
  if not public.is_baeruri_operator() then
    raise exception 'operator permission required' using errcode = '42501';
  end if;

  select * into v_team
  from public.tournament_teams t
  where t.id = target_team_id
  for update;

  if v_team.id is null then
    raise exception 'team not found' using errcode = 'P0002';
  end if;

  if exists (
    select 1 from public.tournament_matches m
    where m.tournament_id = v_team.tournament_id
      and (m.team_a_id = target_team_id or m.team_b_id = target_team_id)
  ) then
    raise exception 'team cannot be unpaired after match schedule creation' using errcode = '55000';
  end if;

  update public.tournament_entries
  set status = 'pending', team_id = null
  where team_id = target_team_id;

  delete from public.tournament_teams where id = target_team_id;
end;
$$;

create or replace function public.set_tournament_entry_status(
  target_entry_id uuid,
  target_status text
)
returns public.tournament_entries
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entry public.tournament_entries;
begin
  if not public.is_baeruri_operator() then
    raise exception 'operator permission required' using errcode = '42501';
  end if;

  if target_status not in ('pending','rejected','cancelled') then
    raise exception 'unsupported entry status' using errcode = '22023';
  end if;

  select * into v_entry
  from public.tournament_entries e
  where e.id = target_entry_id
  for update;

  if v_entry.id is null then
    raise exception 'entry not found' using errcode = 'P0002';
  end if;

  if v_entry.status = 'paired' or v_entry.team_id is not null then
    raise exception 'paired entry must be unpaired through its team' using errcode = '55000';
  end if;

  update public.tournament_entries
  set status = target_status,
      team_id = null
  where id = target_entry_id
  returning * into v_entry;

  return v_entry;
end;
$$;

revoke all on function public.submit_tournament_entry(uuid, text, text, text, text) from public;
revoke all on function public.pair_tournament_entries(uuid, uuid, uuid, text, text, text) from public;
revoke all on function public.unpair_tournament_team(uuid) from public;
revoke all on function public.set_tournament_entry_status(uuid, text) from public;

grant execute on function public.submit_tournament_entry(uuid, text, text, text, text) to anon, authenticated;
grant execute on function public.pair_tournament_entries(uuid, uuid, uuid, text, text, text) to authenticated;
grant execute on function public.unpair_tournament_team(uuid) to authenticated;
grant execute on function public.set_tournament_entry_status(uuid, text) to authenticated;
