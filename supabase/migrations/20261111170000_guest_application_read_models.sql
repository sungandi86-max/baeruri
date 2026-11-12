-- Read models for operator shared-confirmation management and tokenless scoped
-- guest return. No token/hash, payment, chat body or other identity is exposed.

-- PostgreSQL cannot change a function's OUT row type with CREATE OR REPLACE.
-- Recreate the same input signature and preserve every existing output column
-- before appending the new source/version/audit summary fields.
drop function public.get_guest_applications(uuid);

create function public.get_guest_applications(target_meeting_id uuid)
returns table (
  id uuid,
  meeting_id uuid,
  member_id uuid,
  status text,
  note text,
  applied_at timestamptz,
  decided_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz,
  selected_at timestamptz,
  confirmed_at timestamptz,
  attended_at timestamptz,
  member_name text,
  member_level text,
  member_birth_date date,
  member_birth_year integer,
  member_gender text,
  member_avatar_path text,
  member_type text,
  member_approval_status text,
  member_status text,
  application_source text,
  request_version bigint,
  confirmation_basis text,
  last_decision_action text,
  last_decision_at timestamptz,
  last_decision_actor_member_id uuid
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  current_member uuid := public.current_member_id();
  operator_view boolean := public.is_baeruri_operator();
begin
  if not public.is_approved_member() then
    raise exception 'approved member required' using errcode = '42501';
  end if;

  return query
  select
    ga.id,
    ga.meeting_id,
    ga.member_id,
    ga.status,
    ga.note,
    ga.applied_at,
    ga.decided_at,
    ga.created_at,
    ga.updated_at,
    ga.selected_at,
    ga.confirmed_at,
    ga.attended_at,
    m.name,
    m.level,
    m.birth_date,
    m.birth_year,
    m.gender,
    m.avatar_path,
    m.member_type,
    m.approval_status,
    m.status,
    ga.application_source,
    ga.request_version,
    case when operator_view then audit.confirmation_basis else null end,
    case when operator_view then audit.action else null end,
    case when operator_view then audit.created_at else null end,
    case when operator_view then audit.actor_member_id else null end
  from public.guest_applications ga
  join public.members m on m.id = ga.member_id
  left join lateral (
    select a.confirmation_basis, a.action, a.created_at, a.actor_member_id
    from public.meeting_guest_confirmation_audit a
    where a.application_id = ga.id
    order by a.created_at desc, a.id desc
    limit 1
  ) audit on true
  where ga.meeting_id = target_meeting_id
    and (operator_view or ga.member_id = current_member)
  order by ga.applied_at, ga.id;
end;
$function$;

revoke all on function public.get_guest_applications(uuid)
  from public, anon, authenticated;
grant execute on function public.get_guest_applications(uuid) to authenticated;

create function public.list_my_meeting_guest_admissions()
returns table (
  admission_id uuid,
  meeting_id uuid,
  projected_member_id uuid,
  application_id uuid,
  application_status text,
  application_source text,
  request_version bigint,
  confirmed_at timestamptz,
  approval_revoked_at timestamptz,
  meeting_date date,
  start_time time,
  end_time time,
  meeting_status text,
  meeting_title text,
  meeting_location text
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if auth.uid() is null then
    raise exception 'GUEST_ADMISSION_AUTH_REQUIRED' using errcode = '42501';
  end if;

  return query
  select
    admission.id,
    admission.meeting_id,
    admission.member_id,
    application.id,
    application.status,
    application.application_source,
    application.request_version,
    application.confirmed_at,
    revoked.created_at,
    meeting.meeting_date,
    meeting.start_time,
    meeting.end_time,
    meeting.status,
    meeting.title,
    meeting.place
  from public.meeting_guest_admissions admission
  join public.saturday_meetings meeting on meeting.id = admission.meeting_id
  left join public.guest_applications application
    on application.meeting_id = admission.meeting_id
   and application.member_id = admission.member_id
  left join lateral (
    select audit.created_at
    from public.meeting_guest_confirmation_audit audit
    where audit.application_id = application.id and audit.action = 'revoke'
    order by audit.created_at desc, audit.id desc
    limit 1
  ) revoked on true
  where admission.auth_user_id = auth.uid()
  order by meeting.meeting_date desc, meeting.start_time desc nulls last,
    admission.id;
end;
$function$;

create function public.get_my_meeting_guest_admission(p_meeting_id uuid)
returns table (
  admission_id uuid,
  meeting_id uuid,
  projected_member_id uuid,
  application_id uuid,
  application_status text,
  application_source text,
  request_version bigint,
  confirmed_at timestamptz,
  approval_revoked_at timestamptz,
  meeting_date date,
  start_time time,
  end_time time,
  meeting_status text,
  meeting_title text,
  meeting_location text
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if auth.uid() is null then
    raise exception 'GUEST_ADMISSION_AUTH_REQUIRED' using errcode = '42501';
  end if;

  return query
  select own.admission_id, own.meeting_id, own.projected_member_id,
    own.application_id, own.application_status, own.application_source,
    own.request_version, own.confirmed_at, own.approval_revoked_at,
    own.meeting_date, own.start_time, own.end_time, own.meeting_status,
    own.meeting_title, own.meeting_location
  from public.list_my_meeting_guest_admissions() own
  where own.meeting_id = p_meeting_id;
end;
$function$;

revoke all on function public.list_my_meeting_guest_admissions()
  from public, anon, authenticated;
grant execute on function public.list_my_meeting_guest_admissions()
  to authenticated;

revoke all on function public.get_my_meeting_guest_admission(uuid)
  from public, anon, authenticated;
grant execute on function public.get_my_meeting_guest_admission(uuid)
  to authenticated;

notify pgrst, 'reload schema';
