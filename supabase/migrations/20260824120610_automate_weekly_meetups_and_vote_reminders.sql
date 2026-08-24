create extension if not exists pg_cron with schema pg_catalog;

alter table public.saturday_meetings
  add column if not exists meeting_type text not null default 'regular',
  add column if not exists creation_source text not null default 'manual';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.saturday_meetings'::regclass
      and conname = 'saturday_meetings_meeting_type_check'
  ) then
    alter table public.saturday_meetings
      add constraint saturday_meetings_meeting_type_check
      check (meeting_type in ('regular', 'mixed'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.saturday_meetings'::regclass
      and conname = 'saturday_meetings_creation_source_check'
  ) then
    alter table public.saturday_meetings
      add constraint saturday_meetings_creation_source_check
      check (creation_source in ('manual', 'automatic'));
  end if;
end $$;

create index if not exists attendance_meeting_member_idx
  on public.attendance (meeting_id, member_id)
  where member_id is not null;

create or replace function public.generate_next_saturday_meeting(base_at timestamptz default now())
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  kst_date date := (base_at at time zone 'Asia/Seoul')::date;
  target_date date;
  created_id uuid;
begin
  target_date := kst_date + ((6 - extract(dow from kst_date)::int + 7) % 7);
  if target_date = kst_date then
    target_date := target_date + 7;
  end if;

  if exists (
    select 1
    from public.saturday_meetings m
    where m.meeting_date = target_date
  ) then
    return null;
  end if;

  insert into public.saturday_meetings (
    meeting_date,
    title,
    place,
    start_time,
    end_time,
    court_count,
    capacity,
    status,
    meeting_type,
    creation_source
  ) values (
    target_date,
    extract(month from target_date)::int || '월 ' || extract(day from target_date)::int || '일 토요일 정모',
    '공릉로 265',
    time '15:00',
    time '18:00',
    2,
    20,
    'scheduled',
    'regular',
    'automatic'
  )
  returning id into created_id;

  return created_id;
exception
  when unique_violation then
    return null;
end;
$$;

revoke all on function public.generate_next_saturday_meeting(timestamptz) from public, anon, authenticated;
grant execute on function public.generate_next_saturday_meeting(timestamptz) to postgres, service_role;

create or replace function public.send_weekly_meeting_vote_reminders(run_at timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  kst_ts timestamp := run_at at time zone 'Asia/Seoul';
  kst_date date := (run_at at time zone 'Asia/Seoul')::date;
  target_date date;
  target_meeting_id uuid;
  target_title text;
  inserted_count integer := 0;
begin
  if extract(dow from kst_date)::int <> 4
     or kst_ts::time < time '12:00'
     or kst_ts::time >= time '13:00' then
    return 0;
  end if;

  target_date := kst_date + 2;

  select m.id, m.title
    into target_meeting_id, target_title
  from public.saturday_meetings m
  where m.meeting_date = target_date
    and m.status <> 'cancelled'
  order by m.created_at asc
  limit 1;

  if target_meeting_id is null then
    return 0;
  end if;

  insert into public.notifications (
    recipient_member_id,
    type,
    title,
    message,
    target_type,
    target_id,
    target_route,
    metadata,
    dedupe_key
  )
  select
    m.id,
    'meeting_vote_reminder',
    '정모 투표를 잊지 마세요 🏸',
    extract(month from target_date)::int || '월 ' || extract(day from target_date)::int || '일 정모 참석 투표가 곧 마감돼요. 참석 여부를 알려주세요!',
    'meeting',
    target_meeting_id,
    '참석투표',
    jsonb_build_object('meeting_id', target_meeting_id, 'meeting_date', target_date, 'meeting_title', target_title),
    'meeting_vote_reminder:' || target_meeting_id::text || ':' || m.id::text
  from public.members m
  where m.member_type in ('sponsor', 'non_sponsor')
    and m.approval_status = 'approved'
    and m.status = 'active'
    and not exists (
      select 1
      from public.attendance a
      where a.meeting_id = target_meeting_id
        and a.member_id = m.id
    )
  on conflict (dedupe_key) where dedupe_key is not null do nothing;

  get diagnostics inserted_count = row_count;
  return inserted_count;
end;
$$;

revoke all on function public.send_weekly_meeting_vote_reminders(timestamptz) from public, anon, authenticated;
grant execute on function public.send_weekly_meeting_vote_reminders(timestamptz) to postgres, service_role;

create or replace function public.queue_web_push_delivery()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  dispatch_url text;
begin
  if new.type not in (
    'court_match_assigned',
    'court_match_player_added',
    'court_queue_top4',
    'announcement_published',
    'meeting_vote_reminder'
  ) then
    return new;
  end if;

  begin
    select decrypted_secret into dispatch_url
    from vault.decrypted_secrets
    where name = 'web_push_dispatch_url'
    limit 1;

    if nullif(dispatch_url, '') is null then
      return new;
    end if;

    perform net.http_post(
      url := dispatch_url,
      headers := jsonb_build_object('Content-Type', 'application/json'),
      body := jsonb_build_object('notification_id', new.id),
      timeout_milliseconds := 5000
    );
  exception
    when others then
      raise warning 'web push dispatch enqueue failed for notification %: %', new.id, sqlerrm;
  end;

  return new;
end;
$$;

do $$
declare
  existing_job bigint;
begin
  select jobid into existing_job from cron.job where jobname = 'baeruri-weekly-meeting-create' limit 1;
  if existing_job is not null then perform cron.unschedule(existing_job); end if;

  select jobid into existing_job from cron.job where jobname = 'baeruri-meeting-vote-reminder' limit 1;
  if existing_job is not null then perform cron.unschedule(existing_job); end if;
end $$;

select cron.schedule(
  'baeruri-weekly-meeting-create',
  '5 15 * * 6',
  $$select public.generate_next_saturday_meeting();$$
);

select cron.schedule(
  'baeruri-meeting-vote-reminder',
  '*/5 3 * * 4',
  $$select public.send_weekly_meeting_vote_reminders();$$
);
