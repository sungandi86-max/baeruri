-- Unapplied candidate. Requires the preceding two preferred-partner candidates.
create table public.meeting_participation (
  meeting_id uuid not null references public.saturday_meetings(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  state text not null default 'ACTIVE' check (state in ('ACTIVE','RESTING','FINISHED_TODAY')),
  return_requested boolean not null default false,
  version bigint not null default 1 check (version > 0),
  updated_at timestamptz not null default now(),
  primary key (meeting_id,member_id),
  check (not return_requested or state='FINISHED_TODAY')
);
alter table public.meeting_participation enable row level security;
revoke all on public.meeting_participation from public,anon,authenticated;
grant select on public.meeting_participation to authenticated;
create policy participation_read on public.meeting_participation for select to authenticated using (
  public.is_approved_member() and (member_id=public.current_member_id() or public.has_baeruri_permission('attendance_manage'))
);

create function public.participation_checked_in(meeting uuid, player uuid)
returns boolean language sql volatile security definer set search_path='' as $$
  select exists(select 1 from public.members m
    join public.attendance a on a.member_id=m.id and a.meeting_id=meeting
    where m.id=player and m.status='active' and m.approval_status='approved'
      and a.attendance_type='attending' and a.checked_in and (
        m.member_type in ('sponsor','non_sponsor')
        or (m.member_type='guest' and exists(select 1 from public.guest_applications g where g.meeting_id=meeting and g.member_id=player
          and (g.status in ('approved','attended') or (g.status='selected' and g.confirmed_at is not null))))
      ));
$$;
revoke all on function public.participation_checked_in(uuid,uuid) from public,anon,authenticated;

create function public.get_meeting_participation(target_meeting_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if not public.is_approved_member() then raise exception 'PARTICIPATION_AUTH_REQUIRED'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
    'member_id',m.id,'name',m.name,'state',coalesce(p.state,'ACTIVE'),'version',coalesce(p.version,0),
    'return_requested',coalesce(p.return_requested,false),'checked_in',public.participation_checked_in(target_meeting_id,m.id),
    'assigned',exists(select 1 from public.court_matches c where c.meeting_id=target_meeting_id and c.status in ('waiting','playing')
      and m.id=any(array[c.player1_member_id,c.player2_member_id,c.player3_member_id,c.player4_member_id]))
  ) order by m.id) from public.members m left join public.meeting_participation p on p.meeting_id=target_meeting_id and p.member_id=m.id
  where m.status='active' and m.approval_status='approved'
    and (m.id=public.current_member_id() or public.has_baeruri_permission('attendance_manage'))
    and (exists(select 1 from public.attendance a where a.meeting_id=target_meeting_id and a.member_id=m.id and a.attendance_type in ('attending','waiting'))
      or exists(select 1 from public.guest_applications g where g.meeting_id=target_meeting_id and g.member_id=m.id and (g.status in ('approved','attended') or (g.status='selected' and g.confirmed_at is not null))))), '[]'::jsonb);
end;
$$;
revoke all on function public.get_meeting_participation(uuid) from public,anon;
grant execute on function public.get_meeting_participation(uuid) to authenticated;

create function public.set_my_meeting_participation(target_meeting_id uuid,target_state text,expected_version bigint)
returns public.meeting_participation language plpgsql security definer set search_path='' as $$
declare actor uuid:=public.current_member_id(); meeting public.saturday_meetings; previous public.meeting_participation; result public.meeting_participation; next_state text; request_return boolean;
begin
  select * into meeting from public.saturday_meetings where id=target_meeting_id for update;
  if not found or meeting.status not in ('scheduled','open') or meeting.meeting_date<>(now() at time zone 'Asia/Seoul')::date then raise exception 'PARTICIPATION_CLOSED'; end if;
  perform 1 from public.members where id=actor and status='active' and approval_status='approved' for share;
  if not found then raise exception 'PARTICIPATION_AUTH_REQUIRED'; end if;
  if not public.participation_checked_in(target_meeting_id,actor) then raise exception 'PARTICIPATION_CHECKIN_REQUIRED'; end if;
  if target_state is null or target_state not in ('ACTIVE','RESTING','FINISHED_TODAY') then raise exception 'PARTICIPATION_INVALID_STATE'; end if;
  select * into previous from public.meeting_participation where meeting_id=target_meeting_id and member_id=actor;
  if coalesce(previous.version,0) is distinct from expected_version then raise exception 'PARTICIPATION_VERSION_CONFLICT'; end if;
  if exists(select 1 from public.court_matches c where c.meeting_id=target_meeting_id and c.status in ('waiting','playing')
    and actor=any(array[c.player1_member_id,c.player2_member_id,c.player3_member_id,c.player4_member_id])) then raise exception 'PARTICIPATION_ASSIGNED'; end if;
  if previous.state='FINISHED_TODAY' and target_state='RESTING' then raise exception 'PARTICIPATION_INVALID_TRANSITION'; end if;
  request_return:=coalesce(previous.state='FINISHED_TODAY' and target_state='ACTIVE',false);
  next_state:=case when request_return then 'FINISHED_TODAY' else target_state end;
  insert into public.meeting_participation(meeting_id,member_id,state,return_requested)
    values(target_meeting_id,actor,next_state,request_return)
    on conflict(meeting_id,member_id) do update set state=excluded.state,return_requested=excluded.return_requested,
      version=public.meeting_participation.version+1,updated_at=now() returning * into result;
  -- Only an actual RESTING -> ACTIVE transition joins the tail. No-op ACTIVE cannot reorder.
  if next_state='ACTIVE' and previous.state='RESTING' then
    delete from public.court_wait_queue where meeting_id=target_meeting_id and member_id=actor;
    insert into public.court_wait_queue(meeting_id,member_id,queue_position,status,joined_at)
      values(target_meeting_id,actor,(select coalesce(max(q.queue_position),0)+1 from public.court_wait_queue q where q.meeting_id=target_meeting_id),'waiting',now());
  elsif next_state<>'ACTIVE' then
    delete from public.court_wait_queue where meeting_id=target_meeting_id and member_id=actor;
  end if;
  return result;
end;
$$;
revoke all on function public.set_my_meeting_participation(uuid,text,bigint) from public,anon;
grant execute on function public.set_my_meeting_participation(uuid,text,bigint) to authenticated;

-- A finished member cannot self-activate. Pending returns remain excluded until
-- the narrowly scoped approval RPC in 103000 confirms return. No arbitrary operator state editing.
create function public.guard_participation_match()
returns trigger language plpgsql security definer set search_path='' as $$
declare player uuid; ids uuid[];
begin
  if new.status not in ('waiting','playing') then return new; end if;
  if tg_op='UPDATE' then
    if new.status=old.status and array[new.player1_member_id,new.player2_member_id,new.player3_member_id,new.player4_member_id]
      =array[old.player1_member_id,old.player2_member_id,old.player3_member_id,old.player4_member_id] then return new; end if;
  end if;
  perform 1 from public.saturday_meetings where id=new.meeting_id for update;
  ids:=array[new.player1_member_id,new.player2_member_id,new.player3_member_id,new.player4_member_id];
  foreach player in array ids loop
    if not public.participation_checked_in(new.meeting_id,player)
      or exists(select 1 from public.meeting_participation p where p.meeting_id=new.meeting_id and p.member_id=player and p.state<>'ACTIVE')
      then raise exception 'PARTICIPATION_PLAYER_UNAVAILABLE'; end if;
  end loop;
  return new;
end;
$$;
revoke all on function public.guard_participation_match() from public,anon,authenticated;
create trigger court_matches_participation_guard before insert or update on public.court_matches for each row execute function public.guard_participation_match();
alter publication supabase_realtime add table public.meeting_participation;
