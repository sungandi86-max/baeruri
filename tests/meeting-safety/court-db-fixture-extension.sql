\set ON_ERROR_STOP on

-- Extend the existing Gate C fixture to the columns consumed by the production queue trigger contract.
alter table public.court_wait_queue add column if not exists status text not null default 'waiting';
alter table public.court_wait_queue add column if not exists joined_at timestamptz not null default now();
alter table public.court_wait_queue add column if not exists updated_at timestamptz not null default now();
alter table public.members add column if not exists name text not null default '합성 회원';
alter table public.members add column if not exists level text not null default 'D';
alter table public.members add column if not exists member_type text not null default 'sponsor';
alter table public.saturday_meetings add column if not exists meeting_date date not null default (now() at time zone 'Asia/Seoul')::date;
create table if not exists public.guest_applications(
  id uuid primary key default gen_random_uuid(), meeting_id uuid not null references public.saturday_meetings(id),
  member_id uuid references public.members(id), status text not null default 'pending', confirmed_at timestamptz,
  note text
);
alter table public.guest_applications add column if not exists note text;
create or replace function public.current_member_id() returns uuid language sql stable security invoker set search_path='' as $$
  select id from public.members where auth_user_id=auth.uid()
$$;
create or replace function public.is_approved_member() returns boolean language sql stable security invoker set search_path='' as $$
  select exists(select 1 from public.members where auth_user_id=auth.uid() and approval_status='approved' and status='active')
$$;
do $publication$ begin
  if not exists(select 1 from pg_publication where pubname='supabase_realtime') then
    create publication supabase_realtime;
  end if;
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='attendance') then
    alter publication supabase_realtime add table public.attendance;
  end if;
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='court_matches') then
    alter publication supabase_realtime add table public.court_matches;
  end if;
end $publication$;

do $preflight$
begin
  if to_regclass('public.court_wait_queue') is null
    or not exists(select 1 from information_schema.columns where table_schema='public' and table_name='court_wait_queue' and column_name='status')
    or not exists(select 1 from information_schema.columns where table_schema='public' and table_name='court_wait_queue' and column_name='queue_position')
    or to_regprocedure('public.current_member_id()') is null
    or to_regprocedure('public.is_approved_member()') is null
    or to_regprocedure('public.fixture_court_match_queue_trigger()') is null
  then
    raise exception 'COURT_LIFECYCLE_QUEUE_FIXTURE_INCOMPLETE';
  end if;
end;
$preflight$;
