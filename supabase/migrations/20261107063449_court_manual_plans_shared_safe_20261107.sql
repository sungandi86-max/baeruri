
create table if not exists public.court_manual_plans (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.saturday_meetings(id) on delete cascade,
  players uuid[] not null,
  status text not null default 'pending' check (status in ('pending','started','cancelled')),
  court_number integer,
  match_id uuid references public.court_matches(id) on delete set null,
  created_by uuid not null references public.members(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint court_manual_plans_four_players check (cardinality(players)=4)
);
create index if not exists court_manual_plans_meeting_pending_idx on public.court_manual_plans(meeting_id,created_at) where status='pending';
alter table public.court_manual_plans enable row level security;
revoke all on public.court_manual_plans from anon, authenticated;
create or replace function public.get_court_manual_plans(target_meeting_id uuid)
returns jsonb language sql stable security definer set search_path to ''
as $$
  select case when public.has_baeruri_permission('attendance_manage') then
    coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'meeting_id',p.meeting_id,
      'players',p.players,'created_at',p.created_at) order by p.created_at,p.id)
      from public.court_manual_plans p where p.meeting_id=target_meeting_id and p.status='pending'), '[]'::jsonb)
    else '[]'::jsonb end;
$$;
create or replace function public.manage_court_manual_plan(
  p_operation text, p_meeting_id uuid, p_players uuid[] default null,
  p_plan_id uuid default null, p_court_number integer default null
)
returns public.court_manual_plans
language plpgsql security definer set search_path to '' set lock_timeout to '3s'
as $$
declare
  actor_id uuid;
  meeting_row public.saturday_meetings;
  target_plan public.court_manual_plans;
  created_match public.court_matches;
  n integer;
  player uuid;
  saved public.court_manual_plans;
begin
  if auth.uid() is null or not coalesce(public.has_baeruri_permission('attendance_manage'),false) then
    raise exception 'MANUAL_PLAN_OPERATOR_REQUIRED';
  end if;
  select id into actor_id from public.members
   where auth_user_id=auth.uid() and approval_status='approved' and status='active'
     and role in ('operator','representative_operator') and attendance_manage for share;
  if actor_id is null then raise exception 'MANUAL_PLAN_OPERATOR_REQUIRED'; end if;
  if p_operation not in ('create','start','cancel') then raise exception 'MANUAL_PLAN_INVALID_ACTION'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('baeruri.court_match.operations.v1',0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('baeruri.court_match.meeting.'||p_meeting_id::text,0));
  select * into meeting_row from public.saturday_meetings
   where id=p_meeting_id for update;
  if not found or meeting_row.status not in ('open','scheduled')
    or meeting_row.meeting_date <> (now() at time zone 'Asia/Seoul')::date then
    raise exception 'MANUAL_PLAN_MEETING_CLOSED';
  end if;
  if p_operation='create' then
    if p_plan_id is not null or p_court_number is not null
      or p_players is null or cardinality(p_players)<>4
      or array_position(p_players,null) is not null then
      raise exception 'MANUAL_PLAN_FOUR_PLAYERS_REQUIRED';
    end if;
    select count(distinct x) into n from unnest(p_players) x;
    if n<>4 then raise exception 'MANUAL_PLAN_DUPLICATE_PLAYER'; end if;
    foreach player in array p_players loop
      if not exists (
        select 1 from public.court_wait_queue q
        where q.meeting_id=p_meeting_id and q.member_id=player and q.status='waiting'
      ) or not public.participation_checked_in(p_meeting_id,player)
        or exists (select 1 from public.meeting_participation mp
           where mp.meeting_id=p_meeting_id and mp.member_id=player and mp.state<>'ACTIVE')
        or exists (select 1 from baeruri_match_private.active_players ap
           where ap.meeting_id=p_meeting_id and ap.member_id=player)
        or exists (select 1 from public.court_manual_plans p
           where p.meeting_id=p_meeting_id and p.status='pending' and player=any(p.players))
        then raise exception 'MANUAL_PLAN_PLAYER_NOT_AVAILABLE'; end if;
    end loop;
    insert into public.court_manual_plans(meeting_id,players,created_by)
      values(p_meeting_id,p_players,actor_id) returning * into saved;
    return saved;
  end if;
  if p_players is not null or p_plan_id is null then raise exception 'MANUAL_PLAN_INVALID_ARGUMENTS'; end if;
  select * into target_plan from public.court_manual_plans
    where id=p_plan_id and meeting_id=p_meeting_id for update;
  if not found or target_plan.status<>'pending' then raise exception 'MANUAL_PLAN_STALE'; end if;
  if p_operation='cancel' then
    update public.court_manual_plans set status='cancelled',updated_at=now()
    where id=target_plan.id returning * into saved;
    return saved;
  end if;
  if p_court_number is null or p_court_number<1 or p_court_number>meeting_row.court_count
    then raise exception 'MANUAL_PLAN_COURT_INVALID'; end if;
  if exists (select 1 from public.court_matches cm
    where cm.meeting_id=p_meeting_id and cm.court_number=p_court_number
    and cm.status in ('waiting','playing')) then raise exception 'MANUAL_PLAN_COURT_BUSY'; end if;
  foreach player in array target_plan.players loop
    if not exists(select 1 from public.court_wait_queue q
      where q.meeting_id=p_meeting_id and q.member_id=player and q.status='waiting')
      or not public.participation_checked_in(p_meeting_id,player)
      or exists (select 1 from public.meeting_participation mp
        where mp.meeting_id=p_meeting_id and mp.member_id=player and mp.state<>'ACTIVE')
      or exists (select 1 from baeruri_match_private.active_players ap
        where ap.meeting_id=p_meeting_id and ap.member_id=player)
      then raise exception 'MANUAL_PLAN_PLAYER_NOT_AVAILABLE'; end if;
  end loop;
  select public.mutate_court_match('create',p_meeting_id,null,null,null,p_court_number,target_plan.players,null)
    into created_match;
  update public.court_manual_plans
    set status='started',court_number=p_court_number,match_id=created_match.id,updated_at=now()
    where id=target_plan.id returning * into saved;
  return saved;
end;
$$;
revoke all on function public.get_court_manual_plans(uuid) from public;
revoke all on function public.manage_court_manual_plan(text,uuid,uuid[],uuid,integer) from public;
grant execute on function public.get_court_manual_plans(uuid) to authenticated;
grant execute on function public.manage_court_manual_plan(text,uuid,uuid[],uuid,integer) to authenticated;
