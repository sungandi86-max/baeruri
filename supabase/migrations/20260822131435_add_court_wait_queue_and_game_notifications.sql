create table if not exists public.court_wait_queue (
  meeting_id uuid not null references public.saturday_meetings(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  queue_position integer not null check (queue_position > 0),
  status text not null default 'waiting' check (status in ('waiting','paused')),
  joined_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (meeting_id, member_id)
);

create unique index if not exists court_wait_queue_meeting_position_uidx
  on public.court_wait_queue (meeting_id, queue_position);
create index if not exists court_wait_queue_meeting_status_idx
  on public.court_wait_queue (meeting_id, status, queue_position);

alter table public.court_wait_queue enable row level security;

drop policy if exists court_wait_queue_approved_read on public.court_wait_queue;
create policy court_wait_queue_approved_read on public.court_wait_queue for select to authenticated using (public.is_approved_member());
drop policy if exists court_wait_queue_operator_insert on public.court_wait_queue;
create policy court_wait_queue_operator_insert on public.court_wait_queue for insert to authenticated with check (public.is_baeruri_operator());
drop policy if exists court_wait_queue_operator_update on public.court_wait_queue;
create policy court_wait_queue_operator_update on public.court_wait_queue for update to authenticated using (public.is_baeruri_operator()) with check (public.is_baeruri_operator());
drop policy if exists court_wait_queue_operator_delete on public.court_wait_queue;
create policy court_wait_queue_operator_delete on public.court_wait_queue for delete to authenticated using (public.is_baeruri_operator());

grant select on public.court_wait_queue to authenticated;

create or replace function public.normalize_court_wait_queue(target_meeting_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  with ranked as (
    select q.meeting_id, q.member_id,
           row_number() over(order by case when q.status='waiting' then 0 else 1 end, q.queue_position, q.joined_at, q.member_id) as new_position
    from public.court_wait_queue q where q.meeting_id=target_meeting_id
  )
  update public.court_wait_queue q set queue_position = -r.new_position, updated_at=now()
  from ranked r where q.meeting_id=r.meeting_id and q.member_id=r.member_id;
  update public.court_wait_queue set queue_position = -queue_position, updated_at=now()
  where meeting_id=target_meeting_id and queue_position < 0;
end; $$;
revoke all on function public.normalize_court_wait_queue(uuid) from public, anon, authenticated;

create or replace function public.get_court_wait_queue(target_meeting_id uuid)
returns table(meeting_id uuid, member_id uuid, queue_position integer, status text, joined_at timestamptz, updated_at timestamptz, member_name text, member_level text)
language sql stable security definer set search_path = '' as $$
  select q.meeting_id,q.member_id,q.queue_position,q.status,q.joined_at,q.updated_at,m.name,m.level
  from public.court_wait_queue q join public.members m on m.id=q.member_id
  where q.meeting_id=target_meeting_id and public.is_approved_member()
  order by q.queue_position;
$$;
grant execute on function public.get_court_wait_queue(uuid) to authenticated;

create or replace function public.add_court_wait_queue_member(target_meeting_id uuid, target_member_id uuid)
returns setof public.court_wait_queue language plpgsql security definer set search_path = '' as $$
declare next_position integer;
begin
  if not public.is_baeruri_operator() then raise exception 'operator permission required'; end if;
  if not exists(select 1 from public.saturday_meetings sm where sm.id=target_meeting_id and sm.status <> 'cancelled') then raise exception 'meeting not found'; end if;
  if not exists(select 1 from public.members m where m.id=target_member_id and m.approval_status='approved' and m.status='active') then raise exception 'approved member required'; end if;
  if exists(select 1 from public.court_matches cm where cm.meeting_id=target_meeting_id and cm.status in ('waiting','playing') and target_member_id in (cm.player1_member_id,cm.player2_member_id,cm.player3_member_id,cm.player4_member_id)) then raise exception 'member already assigned to match'; end if;
  select coalesce(max(queue_position),0)+1 into next_position from public.court_wait_queue where meeting_id=target_meeting_id;
  insert into public.court_wait_queue(meeting_id,member_id,queue_position,status,joined_at,updated_at)
  values(target_meeting_id,target_member_id,next_position,'waiting',now(),now())
  on conflict(meeting_id,member_id) do update set status='waiting',updated_at=now();
  return query select * from public.court_wait_queue where meeting_id=target_meeting_id order by queue_position;
end; $$;
grant execute on function public.add_court_wait_queue_member(uuid,uuid) to authenticated;

create or replace function public.remove_court_wait_queue_member(target_meeting_id uuid, target_member_id uuid)
returns setof public.court_wait_queue language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_baeruri_operator() then raise exception 'operator permission required'; end if;
  delete from public.court_wait_queue where meeting_id=target_meeting_id and member_id=target_member_id;
  perform public.normalize_court_wait_queue(target_meeting_id);
  return query select * from public.court_wait_queue where meeting_id=target_meeting_id order by queue_position;
end; $$;
grant execute on function public.remove_court_wait_queue_member(uuid,uuid) to authenticated;

create or replace function public.set_court_wait_queue_paused(target_meeting_id uuid, target_member_id uuid, target_paused boolean)
returns setof public.court_wait_queue language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_baeruri_operator() then raise exception 'operator permission required'; end if;
  update public.court_wait_queue set status=case when target_paused then 'paused' else 'waiting' end,updated_at=now()
  where meeting_id=target_meeting_id and member_id=target_member_id;
  if not found then raise exception 'queue member not found'; end if;
  perform public.normalize_court_wait_queue(target_meeting_id);
  return query select * from public.court_wait_queue where meeting_id=target_meeting_id order by queue_position;
end; $$;
grant execute on function public.set_court_wait_queue_paused(uuid,uuid,boolean) to authenticated;

create or replace function public.move_court_wait_queue_member(target_meeting_id uuid, target_member_id uuid, target_position integer)
returns setof public.court_wait_queue language plpgsql security definer set search_path = '' as $$
declare old_top4 uuid[]; new_top4 uuid[]; previous_position integer; max_position integer; moved_member uuid;
begin
  if not public.is_baeruri_operator() then raise exception 'operator permission required'; end if;
  if target_position < 1 then raise exception 'invalid queue position'; end if;
  select array_agg(member_id order by queue_position) into old_top4 from (select member_id,queue_position from public.court_wait_queue where meeting_id=target_meeting_id and status='waiting' order by queue_position limit 4) s;
  select queue_position into previous_position from public.court_wait_queue where meeting_id=target_meeting_id and member_id=target_member_id for update;
  if previous_position is null then raise exception 'queue member not found'; end if;
  select count(*) into max_position from public.court_wait_queue where meeting_id=target_meeting_id;
  target_position := least(target_position,max_position);
  update public.court_wait_queue set queue_position=-999999,updated_at=now() where meeting_id=target_meeting_id and member_id=target_member_id;
  if target_position < previous_position then
    update public.court_wait_queue set queue_position=queue_position+1,updated_at=now() where meeting_id=target_meeting_id and queue_position>=target_position and queue_position<previous_position;
  elsif target_position > previous_position then
    update public.court_wait_queue set queue_position=queue_position-1,updated_at=now() where meeting_id=target_meeting_id and queue_position>previous_position and queue_position<=target_position;
  end if;
  update public.court_wait_queue set queue_position=target_position,updated_at=now() where meeting_id=target_meeting_id and member_id=target_member_id;
  perform public.normalize_court_wait_queue(target_meeting_id);
  select array_agg(member_id order by queue_position) into new_top4 from (select member_id,queue_position from public.court_wait_queue where meeting_id=target_meeting_id and status='waiting' order by queue_position limit 4) s;
  foreach moved_member in array coalesce(new_top4,'{}'::uuid[]) loop
    if not (moved_member = any(coalesce(old_top4,'{}'::uuid[]))) then
      perform public.create_member_notification(moved_member,'court_queue_top4','다음 경기 준비','다음 경기 후보에 포함되었어요. 코트 주변에서 준비해주세요.','현장모드','meeting',target_meeting_id,jsonb_build_object('meeting_id',target_meeting_id,'position',(select queue_position from public.court_wait_queue where meeting_id=target_meeting_id and member_id=moved_member)),'court-queue:'||target_meeting_id::text||':top4:'||moved_member::text||':'||extract(epoch from date_trunc('minute',now()))::bigint::text,public.current_member_id());
    end if;
  end loop;
  return query select * from public.court_wait_queue where meeting_id=target_meeting_id order by queue_position;
end; $$;
grant execute on function public.move_court_wait_queue_member(uuid,uuid,integer) to authenticated;

create or replace function public.sync_court_wait_queue(target_meeting_id uuid, target_member_ids uuid[])
returns setof public.court_wait_queue language plpgsql security definer set search_path = '' as $$
declare member_id uuid; next_position integer;
begin
  if not public.is_baeruri_operator() then raise exception 'operator permission required'; end if;
  delete from public.court_wait_queue q where q.meeting_id=target_meeting_id and not (q.member_id = any(coalesce(target_member_ids,'{}'::uuid[])));
  select coalesce(max(queue_position),0) into next_position from public.court_wait_queue where meeting_id=target_meeting_id;
  foreach member_id in array coalesce(target_member_ids,'{}'::uuid[]) loop
    if exists(select 1 from public.members m where m.id=member_id and m.approval_status='approved' and m.status='active')
      and not exists(select 1 from public.court_wait_queue q where q.meeting_id=target_meeting_id and q.member_id=member_id)
      and not exists(select 1 from public.court_matches cm where cm.meeting_id=target_meeting_id and cm.status in ('waiting','playing') and member_id in (cm.player1_member_id,cm.player2_member_id,cm.player3_member_id,cm.player4_member_id)) then
      next_position := next_position+1;
      insert into public.court_wait_queue(meeting_id,member_id,queue_position,status,joined_at,updated_at) values(target_meeting_id,member_id,next_position,'waiting',now(),now());
    end if;
  end loop;
  perform public.normalize_court_wait_queue(target_meeting_id);
  return query select * from public.court_wait_queue where meeting_id=target_meeting_id order by queue_position;
end; $$;
grant execute on function public.sync_court_wait_queue(uuid,uuid[]) to authenticated;

create or replace function public.notify_court_match_changes()
returns trigger language plpgsql security definer set search_path = '' as $$
declare actor_id uuid := public.current_member_id(); player_id uuid; old_players uuid[]; new_players uuid[]; match_players uuid[];
begin
  if tg_op='INSERT' then
    match_players := array_remove(array[new.player1_member_id,new.player2_member_id,new.player3_member_id,new.player4_member_id],null);
    foreach player_id in array match_players loop
      perform public.create_member_notification(player_id,'court_match_assigned','경기 입장 안내',new.court_number::text||'번 코트 경기에 입장해주세요.','현장모드','court_match',new.id,jsonb_build_object('meeting_id',new.meeting_id,'court_match_id',new.id,'court_number',new.court_number),'court-match:'||new.id::text||':assigned:'||player_id::text,actor_id);
      delete from public.court_wait_queue where meeting_id=new.meeting_id and member_id=player_id;
    end loop;
    perform public.normalize_court_wait_queue(new.meeting_id);
    return new;
  end if;
  old_players := array_remove(array[old.player1_member_id,old.player2_member_id,old.player3_member_id,old.player4_member_id],null);
  new_players := array_remove(array[new.player1_member_id,new.player2_member_id,new.player3_member_id,new.player4_member_id],null);
  foreach player_id in array new_players loop
    if not (player_id = any(old_players)) then
      perform public.create_member_notification(player_id,'court_match_player_added','경기에 투입되었어요',new.court_number::text||'번 코트 경기에 투입되었어요.','현장모드','court_match',new.id,jsonb_build_object('meeting_id',new.meeting_id,'court_match_id',new.id,'court_number',new.court_number),'court-match:'||new.id::text||':player-added:'||player_id::text,actor_id);
      delete from public.court_wait_queue where meeting_id=new.meeting_id and member_id=player_id;
    end if;
  end loop;
  foreach player_id in array old_players loop
    if not (player_id = any(new_players)) and not exists(select 1 from public.court_wait_queue q where q.meeting_id=new.meeting_id and q.member_id=player_id) then
      insert into public.court_wait_queue(meeting_id,member_id,queue_position,status,joined_at,updated_at) values(new.meeting_id,player_id,(select coalesce(max(queue_position),0)+1 from public.court_wait_queue where meeting_id=new.meeting_id),'waiting',now(),now());
    end if;
  end loop;
  if new.status='finished' and old.status is distinct from 'finished' then
    foreach player_id in array new_players loop
      perform public.create_member_notification(player_id,'court_match_finished','경기가 종료되었어요','경기 결과를 확인해주세요.','현장모드','court_match',new.id,jsonb_build_object('meeting_id',new.meeting_id,'court_match_id',new.id,'court_number',new.court_number),'court-match:'||new.id::text||':finished:'||player_id::text,actor_id);
      if not exists(select 1 from public.court_wait_queue q where q.meeting_id=new.meeting_id and q.member_id=player_id) then
        insert into public.court_wait_queue(meeting_id,member_id,queue_position,status,joined_at,updated_at) values(new.meeting_id,player_id,(select coalesce(max(queue_position),0)+1 from public.court_wait_queue where meeting_id=new.meeting_id),'waiting',now(),now());
      end if;
    end loop;
  end if;
  perform public.normalize_court_wait_queue(new.meeting_id);
  return new;
end; $$;
revoke all on function public.notify_court_match_changes() from public, anon, authenticated;

drop trigger if exists court_matches_notify_changes on public.court_matches;
create trigger court_matches_notify_changes after insert or update on public.court_matches for each row execute function public.notify_court_match_changes();

do $$ begin
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='court_wait_queue') then
    alter publication supabase_realtime add table public.court_wait_queue;
  end if;
end $$;
