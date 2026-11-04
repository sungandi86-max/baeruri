-- Candidate only. Existing RPCs, RLS and result storage are not replaced.
create function public.enforce_preferred_partner_match()
returns trigger language plpgsql security definer set search_path = '' as $$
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
  foreach pair slice 1 in array array[[ids[1],ids[2]],[ids[3],ids[4]]] loop
    -- General pair policy is unchanged when neither player currently requests this pair.
    if exists(select 1 from public.meeting_partner_requests r where r.meeting_id=new.meeting_id
      and ((r.requester_id=pair[1] and r.partner_id=pair[2]) or (r.requester_id=pair[2] and r.partner_id=pair[1])))
      and public.partner_team_game_count(new.meeting_id,pair[1],pair[2],new.id) >= 3 then raise exception 'PARTNER_LIMIT_REACHED'; end if;
  end loop;
  return new;
end;
$$;
revoke all on function public.enforce_preferred_partner_match() from public, anon, authenticated;
create trigger court_matches_preferred_partner_guard before insert or update on public.court_matches
for each row execute function public.enforce_preferred_partner_match();

create function public.create_preferred_partner_match(target_meeting_id uuid, target_court_number integer, target_player_ids uuid[], expected_partner_revision text)
returns public.court_matches language plpgsql security definer set search_path = '' as $$
declare actor uuid := public.current_member_id(); meeting public.saturday_meetings; player uuid; result public.court_matches;
begin
  select * into meeting from public.saturday_meetings where id=target_meeting_id for update;
  if not found then raise exception 'PARTNER_MEETING_INVALID'; end if;
  perform 1 from public.members where id=actor for share;
  if not public.has_baeruri_permission('attendance_manage') then raise exception 'PARTNER_OPERATOR_REQUIRED'; end if;
  if meeting.status not in ('scheduled','open') or meeting.meeting_date < (now() at time zone 'Asia/Seoul')::date then raise exception 'PARTNER_MEETING_CLOSED'; end if;
  if expected_partner_revision is distinct from public.partner_request_revision(target_meeting_id) then raise exception 'PARTNER_VERSION_CONFLICT'; end if;
  if cardinality(target_player_ids) is distinct from 4 or array_ndims(target_player_ids) is distinct from 1 or array_lower(target_player_ids,1) is distinct from 1
    or array_position(target_player_ids,null) is not null or (select count(distinct x) from unnest(target_player_ids) x) <> 4 then raise exception 'PARTNER_PLAYER_IDS_INVALID'; end if;
  if target_court_number is null or target_court_number < 1 or target_court_number > meeting.court_count then raise exception 'PARTNER_COURT_INVALID'; end if;
  foreach player in array target_player_ids loop
    if not exists(select 1 from public.court_wait_queue q where q.meeting_id=target_meeting_id and q.member_id=player and q.status='waiting') then raise exception 'PARTNER_QUEUE_CHANGED'; end if;
    if not exists(select 1 from public.members m where m.id=player and m.status='active' and m.approval_status='approved') then raise exception 'PARTNER_PLAYER_INVALID'; end if;
    if not exists(select 1 from public.attendance a where a.meeting_id=target_meeting_id and a.member_id=player and a.attendance_type='attending')
      and not exists(select 1 from public.guest_applications g join public.members gm on gm.id=g.member_id and gm.member_type='guest' where g.meeting_id=target_meeting_id and g.member_id=player and (g.status in ('approved','attended') or (g.status='selected' and g.confirmed_at is not null))) then raise exception 'PARTNER_ATTENDANCE_CHANGED'; end if;
  end loop;
  insert into public.court_matches(meeting_id,match_number,court_number,player1_member_id,player2_member_id,player3_member_id,player4_member_id,status,started_at)
  values(target_meeting_id,(select coalesce(max(c.match_number),0)+1 from public.court_matches c where c.meeting_id=target_meeting_id),target_court_number,
    target_player_ids[1],target_player_ids[2],target_player_ids[3],target_player_ids[4],'playing',now()) returning * into result;
  return result;
end;
$$;
revoke all on function public.create_preferred_partner_match(uuid,integer,uuid[],text) from public, anon;
grant execute on function public.create_preferred_partner_match(uuid,integer,uuid[],text) to authenticated;
