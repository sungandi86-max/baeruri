alter table public.saturday_meetings add column if not exists wait_clock_started_at timestamptz;

CREATE OR REPLACE FUNCTION public.sync_court_wait_queue(target_meeting_id uuid, target_member_ids uuid[])
 RETURNS SETOF court_wait_queue
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  target_member_id uuid;
  next_position integer;
begin
  if not public.has_baeruri_permission('attendance_manage') then
    raise exception 'attendance management permission required';
  end if;
  -- BEGIN MEETING FIRST LOCK
  perform 1 from public.saturday_meetings sm where sm.id=target_meeting_id for update;
  -- END MEETING FIRST LOCK
  update public.saturday_meetings sm
  set wait_clock_started_at = now()
  where sm.id = target_meeting_id and sm.wait_clock_started_at is null;
  if found then
    update public.court_wait_queue q
    set joined_at = sm.wait_clock_started_at, updated_at = now()
    from public.saturday_meetings sm
    where q.meeting_id = target_meeting_id
      and sm.id = target_meeting_id
      and q.joined_at < sm.wait_clock_started_at;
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
$function$
;
