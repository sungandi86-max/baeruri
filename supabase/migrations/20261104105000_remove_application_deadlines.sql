-- Remove weekly application deadlines; keep identities, row locks, queues and grants.

-- Source: 20260822054010_sync_guest_participants_and_capacity.sql; submit_member_attendance
create or replace function public.submit_member_attendance(
  target_meeting_id uuid,
  target_attendance_type text,
  target_absence_reason text default null
)
returns public.attendance
language plpgsql
security definer
set search_path = ''
as $function$
declare
  current_member public.members;
  meeting_capacity integer;
  occupied_seats integer;
  final_attendance_type text;
  normalized_reason text;
  result_row public.attendance;
begin
  select *
    into current_member
  from public.members m
  where m.auth_user_id = (select auth.uid())
    and m.approval_status = 'approved'
    and m.status = 'active'
  limit 1;

  if current_member.id is null or current_member.member_type not in ('sponsor', 'non_sponsor') then
    raise exception 'formal member required';
  end if;

  if target_attendance_type not in ('attending', 'absent', 'cancelled') then
    raise exception 'invalid attendance type';
  end if;

  normalized_reason := nullif(btrim(target_absence_reason), '');
  if target_attendance_type = 'absent' and normalized_reason is null then
    raise exception 'absence reason required';
  end if;

  select sm.capacity
    into meeting_capacity
  from public.saturday_meetings sm
  where sm.id = target_meeting_id
    and (target_attendance_type <> 'attending' or (sm.status in ('scheduled', 'open')
      and sm.meeting_date >= (now() at time zone 'Asia/Seoul')::date))
  for update;

  if not found then
    raise exception 'meeting application unavailable';
  end if;

  final_attendance_type := target_attendance_type;
  if target_attendance_type = 'attending' and meeting_capacity is not null then
    select
      (select count(*)
        from public.attendance a
        join public.members m on m.id = a.member_id
        where a.meeting_id = target_meeting_id
          and a.member_id <> current_member.id
          and a.attendance_type = 'attending'
          and m.member_type in ('sponsor', 'non_sponsor'))
      +
      (select count(*)
        from public.guest_applications ga
        where ga.meeting_id = target_meeting_id
          and ga.status = 'approved')
      into occupied_seats;

    if occupied_seats >= meeting_capacity then
      final_attendance_type := 'waiting';
    end if;
  end if;

  insert into public.attendance (
    meeting_id, member_id, guest_id, attendance_type, absence_reason,
    checked_in, checked_in_at, updated_at
  ) values (
    target_meeting_id,
    current_member.id,
    null,
    final_attendance_type,
    case when final_attendance_type = 'absent' then normalized_reason else null end,
    false,
    null,
    now()
  )
  on conflict (meeting_id, member_id)
  do update set
    attendance_type = excluded.attendance_type,
    absence_reason = excluded.absence_reason,
    checked_in = false,
    checked_in_at = null,
    updated_at = now()
  returning * into result_row;

  return result_row;
end;
$function$;

-- Source: 20260825101913_add_member_permissions_and_guest_waitlist_automation.sql; submit_guest_waitlist_application
create or replace function public.submit_guest_waitlist_application(target_meeting_id uuid, application_note text default null)
returns public.guest_applications
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_member uuid := public.current_member_id();
  target_meeting public.saturday_meetings;
  seoul_now timestamp without time zone := now() at time zone 'Asia/Seoul';
  result_row public.guest_applications;
  applicant_name text;
begin
  if current_member is null or not exists (
    select 1 from public.members m
    where m.id = current_member
      and m.auth_user_id = auth.uid()
      and m.approval_status = 'approved'
      and m.status = 'active'
      and m.member_type = 'guest'
  ) then
    raise exception 'guest member required';
  end if;

  select * into target_meeting
  from public.saturday_meetings sm
  where sm.id = target_meeting_id
  for update;

  if target_meeting.id is null or target_meeting.status not in ('scheduled', 'open') then
    raise exception 'active meeting required';
  end if;

  if seoul_now::date > target_meeting.meeting_date
     or seoul_now >= target_meeting.meeting_date + coalesce(target_meeting.start_time, time '00:00') then
    raise exception 'guest application unavailable';
  end if;

  insert into public.guest_applications(
    meeting_id, member_id, status, note, applied_at, decided_at,
    selected_at, confirmed_at, attended_at, updated_at
  ) values (
    target_meeting_id, current_member, 'waiting', nullif(btrim(application_note),''),
    now(), null, null, null, null, now()
  )
  on conflict(meeting_id, member_id) do update
    set status='waiting', note=excluded.note, applied_at=now(), decided_at=null,
        selected_at=null, confirmed_at=null, attended_at=null, updated_at=now()
  where public.guest_applications.status in ('cancelled','rejected')
  returning * into result_row;

  if result_row.id is null then
    raise exception 'application already exists';
  end if;

  select m.name into applicant_name from public.members m where m.id=current_member;

  perform public.create_member_notification(
    current_member,
    'guest_waitlist_received',
    '게스트 대기 신청이 접수되었습니다',
    extract(month from target_meeting.meeting_date)::int || '월 ' || extract(day from target_meeting.meeting_date)::int || '일 정모 게스트 대기 신청이 완료되었습니다.',
    '게스트모집', 'guest_application', result_row.id,
    jsonb_build_object('meeting_id',target_meeting_id,'status','waiting'),
    'guest-waitlist:'||result_row.id::text||':received',
    current_member
  );

  perform public.notify_baeruri_operators(
    'guest_application_created','새 게스트 대기 신청이 들어왔어요',
    coalesce(applicant_name,'게스트')||'님이 '||to_char(target_meeting.meeting_date,'MM"월" DD"일"')||' 정모 게스트 대기를 신청했어요.',
    '게스트모집','guest_application',result_row.id,
    jsonb_build_object('meeting_id',target_meeting_id,'member_id',current_member,'status','waiting'),
    'guest-waitlist:'||result_row.id::text||':operator',current_member
  );

  return result_row;
end;
$$;

-- Source: 20260824120610_automate_weekly_meetups_and_vote_reminders.sql; send_weekly_meeting_vote_reminders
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
    extract(month from target_date)::int || '월 ' || extract(day from target_date)::int || '일 정모 참석 여부를 알려주세요!',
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
