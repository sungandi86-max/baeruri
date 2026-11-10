CREATE OR REPLACE FUNCTION public.manage_court_manual_plan(p_operation text, p_meeting_id uuid, p_players uuid[] DEFAULT NULL::uuid[], p_plan_id uuid DEFAULT NULL::uuid, p_court_number integer DEFAULT NULL::integer)
 RETURNS court_manual_plans
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET lock_timeout TO '3s'
AS $function$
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
  update public.court_manual_plans set status='started',updated_at=now() where id=target_plan.id;
  select public.mutate_court_match('create',p_meeting_id,null,null,null,p_court_number,target_plan.players,null)
    into created_match;
  update public.court_manual_plans
    set status='started',court_number=p_court_number,match_id=created_match.id,updated_at=now()
    where id=target_plan.id returning * into saved;
  return saved;
end;
$function$
;
create or replace function public.guard_court_manual_reserved_players()
returns trigger language plpgsql security definer set search_path to ''
as $guard$
declare participant uuid;
begin
  if new.status not in ('waiting','playing') then return new; end if;
  if tg_op='UPDATE' and new.status=old.status
    and array[new.player1_member_id,new.player2_member_id,new.player3_member_id,new.player4_member_id]
      = array[old.player1_member_id,old.player2_member_id,old.player3_member_id,old.player4_member_id]
    then return new; end if;
  foreach participant in array array[new.player1_member_id,new.player2_member_id,new.player3_member_id,new.player4_member_id] loop
    if exists(select 1 from public.court_manual_plans p where p.meeting_id=new.meeting_id
      and p.status='pending' and participant=any(p.players))
      then raise exception 'MANUAL_PLAN_PLAYER_RESERVED'; end if;
  end loop;
  return new;
end;
$guard$;
drop trigger if exists court_matches_guard_manual_reservation on public.court_matches;
create trigger court_matches_guard_manual_reservation
before insert or update on public.court_matches for each row execute function public.guard_court_manual_reserved_players();
revoke all on function public.guard_court_manual_reserved_players() from public;
