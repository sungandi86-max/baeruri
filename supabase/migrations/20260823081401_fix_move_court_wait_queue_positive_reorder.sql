create or replace function public.move_court_wait_queue_member(
  target_meeting_id uuid,
  target_member_id uuid,
  target_position integer
)
returns setof public.court_wait_queue
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_top4 uuid[];
  new_top4 uuid[];
  current_order uuid[];
  base_order uuid[];
  new_order uuid[];
  member_count integer;
  safe_position integer;
  position_offset integer;
  i integer;
  moved_member uuid;
begin
  if not public.is_baeruri_operator() then
    raise exception 'operator permission required';
  end if;

  if target_position < 1 then
    raise exception 'invalid queue position';
  end if;

  select array_agg(s.member_id order by s.queue_position)
    into current_order
  from (
    select q.member_id, q.queue_position
    from public.court_wait_queue q
    where q.meeting_id = target_meeting_id
    order by q.queue_position
  ) s;

  if current_order is null or array_length(current_order, 1) is null then
    raise exception 'queue is empty';
  end if;

  if not (target_member_id = any(current_order)) then
    raise exception 'queue member not found';
  end if;

  select array_agg(s.member_id order by s.queue_position)
    into old_top4
  from (
    select q.member_id, q.queue_position
    from public.court_wait_queue q
    where q.meeting_id = target_meeting_id
      and q.status = 'waiting'
    order by q.queue_position
    limit 4
  ) s;

  member_count := array_length(current_order, 1);
  safe_position := least(target_position, member_count);
  base_order := array_remove(current_order, target_member_id);

  new_order := coalesce(base_order[1:safe_position-1], '{}'::uuid[])
    || array[target_member_id]::uuid[]
    || coalesce(base_order[safe_position:array_length(base_order,1)], '{}'::uuid[]);

  select coalesce(max(q.queue_position), 0) + member_count + 1
    into position_offset
  from public.court_wait_queue q
  where q.meeting_id = target_meeting_id;

  update public.court_wait_queue q
  set queue_position = q.queue_position + position_offset,
      updated_at = now()
  where q.meeting_id = target_meeting_id;

  for i in 1..array_length(new_order, 1) loop
    update public.court_wait_queue q
    set queue_position = i,
        updated_at = now()
    where q.meeting_id = target_meeting_id
      and q.member_id = new_order[i];
  end loop;

  select array_agg(s.member_id order by s.queue_position)
    into new_top4
  from (
    select q.member_id, q.queue_position
    from public.court_wait_queue q
    where q.meeting_id = target_meeting_id
      and q.status = 'waiting'
    order by q.queue_position
    limit 4
  ) s;

  foreach moved_member in array coalesce(new_top4, '{}'::uuid[]) loop
    if not (moved_member = any(coalesce(old_top4, '{}'::uuid[]))) then
      perform public.create_member_notification(
        moved_member,
        'court_queue_top4',
        '다음 경기 준비',
        '다음 경기 후보에 포함되었어요. 코트 주변에서 준비해주세요.',
        '현장모드',
        'meeting',
        target_meeting_id,
        jsonb_build_object(
          'meeting_id', target_meeting_id,
          'position', (
            select q.queue_position
            from public.court_wait_queue q
            where q.meeting_id = target_meeting_id
              and q.member_id = moved_member
          )
        ),
        'court-queue:' || target_meeting_id::text || ':top4:' || moved_member::text || ':' || extract(epoch from date_trunc('minute', now()))::bigint::text,
        public.current_member_id()
      );
    end if;
  end loop;

  return query
  select q.*
  from public.court_wait_queue q
  where q.meeting_id = target_meeting_id
  order by q.queue_position;
end;
$$;

revoke all on function public.move_court_wait_queue_member(uuid, uuid, integer) from public;
grant execute on function public.move_court_wait_queue_member(uuid, uuid, integer) to authenticated;
