create or replace function public.normalize_court_wait_queue(target_meeting_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  position_offset integer;
begin
  select coalesce(max(q.queue_position), 0) + count(*)::integer + 1
    into position_offset
  from public.court_wait_queue q
  where q.meeting_id = target_meeting_id;

  if position_offset is null or position_offset < 1 then
    position_offset := 1;
  end if;

  update public.court_wait_queue q
  set queue_position = q.queue_position + position_offset,
      updated_at = now()
  where q.meeting_id = target_meeting_id;

  with ranked as (
    select
      q.meeting_id,
      q.member_id,
      row_number() over (
        order by
          case when q.status = 'waiting' then 0 else 1 end,
          q.queue_position,
          q.joined_at,
          q.member_id
      )::integer as new_position
    from public.court_wait_queue q
    where q.meeting_id = target_meeting_id
  )
  update public.court_wait_queue q
  set queue_position = r.new_position,
      updated_at = now()
  from ranked r
  where q.meeting_id = r.meeting_id
    and q.member_id = r.member_id;
end;
$$;

revoke all on function public.normalize_court_wait_queue(uuid) from public;
grant execute on function public.normalize_court_wait_queue(uuid) to authenticated;
