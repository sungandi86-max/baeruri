create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.members (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  nickname text,
  level text,
  sponsor_type text not null default 'non_sponsor' check (sponsor_type in ('sponsor','non_sponsor')),
  status text not null default 'active' check (status in ('active','leave','withdrawn')),
  phone text,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.saturday_meetings (
  id uuid primary key default gen_random_uuid(),
  meeting_date date not null unique,
  title text not null,
  place text,
  start_time time,
  end_time time,
  court_count integer not null default 1 check (court_count > 0),
  capacity integer check (capacity is null or capacity > 0),
  status text not null default 'scheduled' check (status in ('scheduled','open','closed','finished','cancelled')),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.guests (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  invited_by_member_id uuid references public.members(id) on delete set null,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.saturday_meetings(id) on delete cascade,
  member_id uuid references public.members(id) on delete cascade,
  guest_id uuid references public.guests(id) on delete cascade,
  attendance_type text not null default 'attending' check (attendance_type in ('attending','waiting','absent','cancelled')),
  checked_in boolean not null default false,
  checked_in_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((member_id is not null and guest_id is null) or (member_id is null and guest_id is not null)),
  unique (meeting_id, member_id),
  unique (meeting_id, guest_id)
);

create table public.fee_settings (
  id uuid primary key default gen_random_uuid(),
  year integer not null,
  month integer not null check (month between 1 and 12),
  sponsor_monthly_fee integer not null default 0 check (sponsor_monthly_fee >= 0),
  non_sponsor_monthly_fee integer not null default 0 check (non_sponsor_monthly_fee >= 0),
  guest_fee integer not null default 0 check (guest_fee >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (year, month)
);

create table public.fee_payments (
  id uuid primary key default gen_random_uuid(),
  member_id uuid references public.members(id) on delete cascade,
  guest_id uuid references public.guests(id) on delete cascade,
  meeting_id uuid references public.saturday_meetings(id) on delete set null,
  payment_type text not null check (payment_type in ('sponsor_monthly','non_sponsor_monthly','guest')),
  payment_year integer not null,
  payment_month integer not null check (payment_month between 1 and 12),
  amount integer not null default 0 check (amount >= 0),
  paid boolean not null default false,
  paid_at timestamptz,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((member_id is not null and guest_id is null) or (member_id is null and guest_id is not null))
);

create table public.court_matches (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.saturday_meetings(id) on delete cascade,
  match_number integer not null,
  court_number integer not null check (court_number > 0),
  player1_member_id uuid references public.members(id) on delete set null,
  player2_member_id uuid references public.members(id) on delete set null,
  player3_member_id uuid references public.members(id) on delete set null,
  player4_member_id uuid references public.members(id) on delete set null,
  status text not null default 'waiting' check (status in ('waiting','playing','finished','cancelled')),
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (meeting_id, match_number)
);

create table public.tournaments (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  event_type text not null default 'womens_doubles' check (event_type in ('mens_doubles','womens_doubles','mixed_doubles','team')),
  format text not null default 'group_league' check (format in ('group_league','tournament','group_then_knockout')),
  court_count integer not null default 1 check (court_count > 0),
  game_point integer not null default 21 check (game_point > 0),
  group_count integer not null default 1 check (group_count > 0),
  status text not null default 'draft' check (status in ('draft','open','running','finished','cancelled')),
  held_on date,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.tournament_teams (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  team_name text not null,
  player1 text not null,
  player2 text not null,
  level text,
  note text,
  group_code text,
  seed integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tournament_id, team_name)
);

create table public.tournament_matches (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  group_code text,
  match_number integer not null,
  team_a_id uuid not null references public.tournament_teams(id) on delete cascade,
  team_b_id uuid not null references public.tournament_teams(id) on delete cascade,
  court_number integer check (court_number is null or court_number > 0),
  team_a_score integer check (team_a_score is null or team_a_score >= 0),
  team_b_score integer check (team_b_score is null or team_b_score >= 0),
  winner_team_id uuid references public.tournament_teams(id) on delete set null,
  status text not null default 'waiting' check (status in ('waiting','playing','finished','cancelled')),
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tournament_id, match_number),
  check (team_a_id <> team_b_id)
);

create index attendance_meeting_idx on public.attendance(meeting_id);
create index fee_payments_member_period_idx on public.fee_payments(member_id, payment_year, payment_month);
create index court_matches_meeting_status_idx on public.court_matches(meeting_id, status);
create index tournament_teams_tournament_group_idx on public.tournament_teams(tournament_id, group_code);
create index tournament_matches_tournament_group_idx on public.tournament_matches(tournament_id, group_code);

create trigger members_set_updated_at before update on public.members for each row execute function public.set_updated_at();
create trigger saturday_meetings_set_updated_at before update on public.saturday_meetings for each row execute function public.set_updated_at();
create trigger guests_set_updated_at before update on public.guests for each row execute function public.set_updated_at();
create trigger attendance_set_updated_at before update on public.attendance for each row execute function public.set_updated_at();
create trigger fee_settings_set_updated_at before update on public.fee_settings for each row execute function public.set_updated_at();
create trigger fee_payments_set_updated_at before update on public.fee_payments for each row execute function public.set_updated_at();
create trigger court_matches_set_updated_at before update on public.court_matches for each row execute function public.set_updated_at();
create trigger tournaments_set_updated_at before update on public.tournaments for each row execute function public.set_updated_at();
create trigger tournament_teams_set_updated_at before update on public.tournament_teams for each row execute function public.set_updated_at();
create trigger tournament_matches_set_updated_at before update on public.tournament_matches for each row execute function public.set_updated_at();

alter table public.members enable row level security;
alter table public.saturday_meetings enable row level security;
alter table public.guests enable row level security;
alter table public.attendance enable row level security;
alter table public.fee_settings enable row level security;
alter table public.fee_payments enable row level security;
alter table public.court_matches enable row level security;
alter table public.tournaments enable row level security;
alter table public.tournament_teams enable row level security;
alter table public.tournament_matches enable row level security;

revoke all on table public.members, public.saturday_meetings, public.guests, public.attendance, public.fee_settings, public.fee_payments, public.court_matches, public.tournaments, public.tournament_teams, public.tournament_matches from anon, authenticated;
grant select, insert, update, delete on table public.members, public.saturday_meetings, public.guests, public.attendance, public.fee_settings, public.fee_payments, public.court_matches, public.tournaments, public.tournament_teams, public.tournament_matches to service_role;

alter publication supabase_realtime add table public.attendance;
alter publication supabase_realtime add table public.court_matches;
alter publication supabase_realtime add table public.tournament_matches;
