create or replace function public.sync_court_wait_queue(target_meeting_id uuid, target_member_ids uuid[])
returns setof public.court_wait_queue
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_member_id uuid;
  next_position integer;
begin
  if not public.is_baeruri_operator() then
    raise exception 'operator permission required';
  end if;

  delete from public.court_wait_queue q
  where q.meeting_id = target_meeting_id
    and not (q.member_id = any(coalesce(target_member_ids, '{}'::uuid[])));

  select coalesce(max(q.queue_position), 0)
    into next_position
  from public.court_wait_queue q
  where q.meeting_id = target_meeting_id;

  foreach target_member_id in array coalesce(target_member_ids, '{}'::uuid[]) loop
    if exists (
      select 1
      from public.members m
      where m.id = target_member_id
        and m.approval_status = 'approved'
        and m.status = 'active'
    )
    and not exists (
      select 1
      from public.court_wait_queue q
      where q.meeting_id = target_meeting_id
        and q.member_id = target_member_id
    )
    and not exists (
      select 1
      from public.court_matches cm
      where cm.meeting_id = target_meeting_id
        and cm.status in ('waiting', 'playing')
        and target_member_id in (
          cm.player1_member_id,
          cm.player2_member_id,
          cm.player3_member_id,
          cm.player4_member_id
        )
    ) then
      next_position := next_position + 1;
      insert into public.court_wait_queue (
        meeting_id,
        member_id,
        queue_position,
        status,
        joined_at,
        updated_at
      ) values (
        target_meeting_id,
        target_member_id,
        next_position,
        'waiting',
        now(),
        now()
      );
    end if;
  end loop;

  perform public.normalize_court_wait_queue(target_meeting_id);

  return query
  select q.*
  from public.court_wait_queue q
  where q.meeting_id = target_meeting_id
  order by q.queue_position;
end;
$$;

revoke all on function public.sync_court_wait_queue(uuid, uuid[]) from public;
grant execute on function public.sync_court_wait_queue(uuid, uuid[]) to authenticated;
