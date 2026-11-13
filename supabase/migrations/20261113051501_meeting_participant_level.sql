-- Meeting-scoped grade. Existing rows remain readable with a profile fallback;
-- no operational rows are rewritten by this migration.
alter table public.attendance add column participant_level text
  check (participant_level in ('S','A','B','C','D','E','F'));
alter table public.court_matches add column participant_levels jsonb not null default '{}'::jsonb;

create function public.capture_attendance_participant_level()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.participant_level is null and new.member_id is not null then
    select m.level into new.participant_level from public.members m where m.id=new.member_id;
  end if;
  return new;
end; $$;
revoke all on function public.capture_attendance_participant_level() from public,anon,authenticated;
create trigger attendance_participant_level before insert on public.attendance
for each row execute function public.capture_attendance_participant_level();

-- New endpoint keeps the old return contract intact, including absence-reason privacy
-- and confirmed guests that do not yet have a physical attendance row.
create function public.get_meeting_attendance_v2(target_meeting_ids uuid[])
returns table(id uuid,meeting_id uuid,member_id uuid,guest_id uuid,attendance_type text,
  absence_reason text,checked_in boolean,checked_in_at timestamptz,created_at timestamptz,
  updated_at timestamptz,participant_level text)
language sql stable security definer set search_path='' as $$
  select r.*,coalesce(a.participant_level,m.level)
  from public.get_meeting_attendance(target_meeting_ids) r
  left join public.attendance a on a.id=r.id and a.meeting_id=r.meeting_id
  left join public.members m on m.id=r.member_id;
$$;
revoke all on function public.get_meeting_attendance_v2(uuid[]) from public,anon;
grant execute on function public.get_meeting_attendance_v2(uuid[]) to authenticated;

create function public.submit_member_attendance_with_level(
  p_meeting_id uuid,p_attendance_type text,p_level text,p_absence_reason text default null)
returns public.attendance language plpgsql security definer set search_path='' as $$
declare result public.attendance; actor uuid:=public.current_member_id();
begin
  if auth.uid() is null or not public.is_approved_member() then
    raise exception 'approved member required' using errcode='42501';
  end if;
  if p_attendance_type='attending' and (p_level is null or p_level not in ('S','A','B','C','D','E','F')) then
    raise exception 'invalid participant level' using errcode='22023';
  end if;
  -- Same meeting lock as the existing attendance/court RPCs. Duplicate submissions
  -- cannot reset check-in or overwrite a newer operator grade.
  perform 1 from public.saturday_meetings where id=p_meeting_id for update;
  select * into result from public.attendance where meeting_id=p_meeting_id and member_id=actor;
  if p_attendance_type='attending' and result.attendance_type in ('attending','waiting') then
    if result.participant_level is distinct from p_level then
      raise exception 'attendance already submitted; reload and edit participant level' using errcode='PT409';
    end if;
    return result;
  end if;
  result:=public.submit_member_attendance(p_meeting_id,p_attendance_type,p_absence_reason);
  if p_attendance_type='attending' then
    update public.attendance set participant_level=p_level where id=result.id returning * into result;
  end if;
  return result;
end; $$;
revoke all on function public.submit_member_attendance_with_level(uuid,text,text,text) from public,anon;
grant execute on function public.submit_member_attendance_with_level(uuid,text,text,text) to authenticated;

create function public.update_meeting_participant_level(
  p_meeting_id uuid,p_member_id uuid,p_level text,p_expected_level text)
returns public.attendance language plpgsql security definer set search_path='' as $$
declare result public.attendance; effective_level text; profile_level text;
begin
  if auth.uid() is null or not public.is_approved_member() or
    (p_member_id is distinct from public.current_member_id()
      and not public.has_baeruri_permission('attendance_manage')) then
    raise exception 'participant level permission required' using errcode='42501';
  end if;
  if p_level is null or p_level not in ('S','A','B','C','D','E','F') then
    raise exception 'invalid participant level' using errcode='22023';
  end if;
  perform 1 from public.saturday_meetings sm where sm.id=p_meeting_id
    and sm.status in ('scheduled','open')
    and sm.meeting_date >= (now() at time zone 'Asia/Seoul')::date for update;
  if not found then raise exception 'meeting closed' using errcode='55000'; end if;
  select m.level into profile_level from public.members m
    where m.id=p_member_id and m.approval_status='approved' and m.status='active';
  if not found then raise exception 'active member required' using errcode='22023'; end if;
  select * into result from public.attendance a where a.meeting_id=p_meeting_id and a.member_id=p_member_id for update;
  if result.id is null then
    -- Confirmed guest read models can precede attendance materialization.
    if not public.has_baeruri_permission('attendance_manage') then
      raise exception 'attendance required' using errcode='42501';
    end if;
    result:=public.manage_member_attendance(p_meeting_id,p_member_id,'attending',false);
  end if;
  if result.attendance_type not in ('attending','waiting') then
    raise exception 'active attendance required' using errcode='55000';
  end if;
  effective_level:=coalesce(result.participant_level,profile_level);
  if effective_level is distinct from p_expected_level then
    raise exception 'participant level changed' using errcode='PT409';
  end if;
  update public.attendance set participant_level=p_level,updated_at=now()
    where id=result.id returning * into result;
  return result;
end; $$;
revoke all on function public.update_meeting_participant_level(uuid,uuid,text,text) from public,anon;
grant execute on function public.update_meeting_participant_level(uuid,uuid,text,text) to authenticated;
-- Retire the misleading old operator endpoint that wrote the global profile.
revoke all on function public.update_participant_level(uuid,text) from authenticated;

create or replace function public.get_court_wait_queue(target_meeting_id uuid)
returns table(meeting_id uuid,member_id uuid,queue_position integer,status text,
  joined_at timestamptz,updated_at timestamptz,member_name text,member_level text)
language sql stable security definer set search_path='' as $$
  select q.meeting_id,q.member_id,q.queue_position,q.status,q.joined_at,q.updated_at,
    m.name,coalesce(a.participant_level,m.level)
  from public.court_wait_queue q join public.members m on m.id=q.member_id
  left join public.attendance a on a.meeting_id=q.meeting_id and a.member_id=q.member_id
  where q.meeting_id=target_meeting_id and public.is_approved_member() order by q.queue_position;
$$;
revoke all on function public.get_court_wait_queue(uuid) from public,anon;
grant execute on function public.get_court_wait_queue(uuid) to authenticated;

-- Capture at creation/start, preserve started/finished snapshots on later grade edits.
-- A player replacement captures only newly introduced players, preserving the others.
create function public.capture_court_participant_levels()
returns trigger language plpgsql security definer set search_path='' as $$
declare ids uuid[]; old_ids uuid[]; player uuid; grade text; snapshots jsonb:='{}'::jsonb;
begin
  ids:=array[new.player1_member_id,new.player2_member_id,new.player3_member_id,new.player4_member_id];
  if tg_op='UPDATE' then
    if old.status in ('finished','cancelled') then
      new.participant_levels:=old.participant_levels; return new;
    end if;
    old_ids:=array[old.player1_member_id,old.player2_member_id,old.player3_member_id,old.player4_member_id];
  end if;
  foreach player in array ids loop
    if player is null then continue; end if;
    if tg_op='UPDATE' and old.status='playing' and player=any(old_ids) then
      -- Legacy playing rows with no snapshot stay unknown rather than invent history.
      grade:=old.participant_levels->>player::text;
    else
      select coalesce(a.participant_level,m.level) into grade from public.members m
      left join public.attendance a on a.member_id=m.id and a.meeting_id=new.meeting_id where m.id=player;
    end if;
    if grade is not null then snapshots:=snapshots||jsonb_build_object(player::text,grade); end if;
  end loop;
  new.participant_levels:=snapshots;
  return new;
end; $$;
revoke all on function public.capture_court_participant_levels() from public,anon,authenticated;
create trigger court_participant_levels before insert or update on public.court_matches
for each row execute function public.capture_court_participant_levels();
notify pgrst,'reload schema';
