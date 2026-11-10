CREATE OR REPLACE FUNCTION public.enforce_preferred_partner_match()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare ids uuid[]; pair uuid[]; player uuid; meeting public.saturday_meetings;
begin
  if tg_op='UPDATE' and new.meeting_id <> old.meeting_id then raise exception 'PARTNER_MEETING_IMMUTABLE'; end if;
  select * into meeting from public.saturday_meetings where id=new.meeting_id for update;
  if auth.uid() is not null and not public.has_baeruri_permission('attendance_manage') then raise exception 'PARTNER_OPERATOR_REQUIRED'; end if;
  if new.status not in ('waiting','playing') then return new; end if;
  if meeting.status not in ('scheduled','open') or meeting.meeting_date < (now() at time zone 'Asia/Seoul')::date then raise exception 'PARTNER_MEETING_CLOSED'; end if;
  ids := array[new.player1_member_id,new.player2_member_id,new.player3_member_id,new.player4_member_id];
  if array_position(ids,null) is not null or (select count(distinct x) from unnest(ids) x) <> 4 then raise exception 'PARTNER_PLAYER_IDS_INVALID'; end if;
  if exists(select 1 from public.court_matches c where c.meeting_id=new.meeting_id and c.id is distinct from new.id and c.status in ('waiting','playing')
    and ((new.status='playing' and c.status='playing' and c.court_number=new.court_number)
      or array[c.player1_member_id,c.player2_member_id,c.player3_member_id,c.player4_member_id] && ids)) then raise exception 'PARTNER_ACTIVE_MATCH_CONFLICT'; end if;
  foreach player in array ids loop
    perform 1 from public.members m where m.id=player and m.status='active' and m.approval_status='approved' for share;
    if not found then raise exception 'PARTNER_PLAYER_INVALID'; end if;
    if not exists(select 1 from public.attendance a where a.meeting_id=new.meeting_id and a.member_id=player and a.attendance_type='attending')
      and not exists(select 1 from public.guest_applications g join public.members gm on gm.id=g.member_id and gm.member_type='guest' where g.meeting_id=new.meeting_id and g.member_id=player and (g.status in ('approved','attended') or (g.status='selected' and g.confirmed_at is not null))) then raise exception 'PARTNER_ATTENDANCE_CHANGED'; end if;
  end loop;
  -- Manual game start and in-progress substitution are operator-controlled.
  -- Keep all attendance, active-player, court and version guards.
  if coalesce(pg_catalog.current_setting('baeruri.manual_plan_start',true),'') = 'on'
     or (tg_op='UPDATE' and old.status='playing' and new.status='playing'
         and array[old.player1_member_id,old.player2_member_id,old.player3_member_id,old.player4_member_id] is distinct from ids)
  then return new; end if;
  foreach pair slice 1 in array array[[ids[1],ids[2]],[ids[3],ids[4]]] loop
    -- General pair policy is unchanged when neither player currently requests this pair.
    if exists(select 1 from public.meeting_partner_requests r where r.meeting_id=new.meeting_id
      and ((r.requester_id=pair[1] and r.partner_id=pair[2]) or (r.requester_id=pair[2] and r.partner_id=pair[1])))
      and public.partner_team_game_count(new.meeting_id,pair[1],pair[2],new.id) >= 3 then raise exception 'PARTNER_LIMIT_REACHED'; end if;
  end loop;
  return new;
end;
$function$
;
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
      -- Scheduling is an intent, not a court/roster reservation. A player may
      -- already be playing or be listed in multiple future matches.
      if not public.participation_checked_in(p_meeting_id,player)
        or exists (select 1 from public.meeting_participation mp
           where mp.meeting_id=p_meeting_id and mp.member_id=player and mp.state<>'ACTIVE')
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
  perform pg_catalog.set_config('baeruri.manual_plan_start','on',true);
  select * into created_match from public.mutate_court_match('create',p_meeting_id,null,null,null,p_court_number,target_plan.players,null);
  perform pg_catalog.set_config('baeruri.manual_plan_start','off',true);
  update public.court_manual_plans
    set status='started',court_number=p_court_number,match_id=created_match.id,updated_at=now()
    where id=target_plan.id returning * into saved;
  return saved;
end;
$function$
;
