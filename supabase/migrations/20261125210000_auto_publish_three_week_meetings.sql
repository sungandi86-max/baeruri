-- Keep three upcoming Saturday meetings available for advance attendance signup.
-- Run at 00:05 KST daily (15:05 UTC), including on Saturdays.
-- Do not recreate cancelled meetings, change manually edited schedules,
-- or touch existing attendance records.
create or replace function public.generate_next_saturday_meeting(
  base_at timestamp with time zone default now()
) returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  kst_date date := (base_at at time zone 'Asia/Seoul')::date;
  first_saturday date;
  target_date date;
  week_offset integer;
  new_id uuid;
  first_created_id uuid := null;
begin
  -- Serialize manual invocations and the cron job.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('baeruri.auto_saturday_meeting.v1', 0)
  );
  first_saturday := kst_date + ((6 - extract(dow from kst_date)::integer + 7) % 7);
  for week_offset in 0..2 loop
    target_date := first_saturday + week_offset * 7;
    -- Treat cancelled meetings as intentionally closed, never reopen them.
    if exists (
      select 1 from public.saturday_meetings sm where sm.meeting_date = target_date
    ) then
      continue;
    end if;

    insert into public.saturday_meetings (
      meeting_date, title, place, start_time, end_time,
      court_count, capacity, status, meeting_type, creation_source
    ) values (
      target_date,
      extract(month from target_date)::integer || '월 '
        || extract(day from target_date)::integer || '일 토요일 정모',
      '공릉로 265',
      time '15:00', time '18:00',
      2, 20, 'scheduled', 'regular', 'automatic'
    )
    on conflict do nothing
    returning id into new_id;
    if first_created_id is null then first_created_id := new_id; end if;
  end loop;
  return first_created_id;
end;
$function$;

-- Explicitly restrict this privileged maintenance function to scheduled DB operations.
revoke all on function public.generate_next_saturday_meeting(timestamptz) from public, anon, authenticated;

-- Same existing named cron task; update cadence rather than adding a duplicate job.
select cron.schedule(
  'baeruri-weekly-meeting-create',
  '5 15 * * *',
  'select public.generate_next_saturday_meeting();'
);

-- Seed the rolling three-week window immediately; the daily cron maintains it.
select public.generate_next_saturday_meeting();
