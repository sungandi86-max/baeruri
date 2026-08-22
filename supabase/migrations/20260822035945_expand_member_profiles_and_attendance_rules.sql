alter table public.members
  add column if not exists birth_date date,
  add column if not exists gender text;

alter table public.members
  drop constraint if exists members_birth_date_check,
  add constraint members_birth_date_check
    check (birth_date is null or (birth_date >= date '1900-01-01' and birth_date <= current_date)),
  drop constraint if exists members_gender_check,
  add constraint members_gender_check
    check (gender is null or gender in ('female', 'male'));

alter table public.attendance
  add column if not exists absence_reason text;

update public.attendance
set absence_reason = '사유 미기록 (기존 데이터)'
where attendance_type = 'absent'
  and nullif(btrim(absence_reason), '') is null;

alter table public.attendance
  drop constraint if exists attendance_absence_reason_check,
  add constraint attendance_absence_reason_check
    check (
      (attendance_type = 'absent' and nullif(btrim(absence_reason), '') is not null)
      or (attendance_type <> 'absent' and absence_reason is null)
    );

drop policy if exists members_insert_own_pending_profile on public.members;
create policy members_insert_own_pending_profile
on public.members
for insert
to authenticated
with check (
  auth_user_id = (select auth.uid())
  and approval_status = 'pending'
  and role = 'member'
  and member_type is null
  and sponsor_type is null
  and status = 'active'
  and nullif(btrim(name), '') is not null
  and birth_date is not null
  and birth_year = extract(year from birth_date)::integer
  and gender in ('female', 'male')
  and level in ('S', 'A', 'B', 'C', 'D', 'E')
  and nullif(btrim(avatar_path), '') is not null
);

drop policy if exists members_update_own_pending_profile on public.members;
create policy members_update_own_pending_profile
on public.members
for update
to authenticated
using (
  auth_user_id = (select auth.uid())
  and approval_status = 'pending'
)
with check (
  auth_user_id = (select auth.uid())
  and approval_status = 'pending'
  and role = 'member'
  and member_type is null
  and sponsor_type is null
  and status = 'active'
  and nullif(btrim(name), '') is not null
  and birth_date is not null
  and birth_year = extract(year from birth_date)::integer
  and gender in ('female', 'male')
  and level in ('S', 'A', 'B', 'C', 'D', 'E')
  and nullif(btrim(avatar_path), '') is not null
);

create or replace function public.get_member_directory()
returns table (
  id uuid,
  name text,
  level text,
  birth_date date,
  birth_year integer,
  gender text,
  avatar_path text,
  member_type text,
  role text,
  status text
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if not public.is_approved_member() then
    raise exception 'approved member required';
  end if;

  return query
  select
    m.id,
    m.name,
    m.level,
    m.birth_date,
    m.birth_year,
    m.gender,
    m.avatar_path,
    m.member_type,
    m.role,
    m.status
  from public.members m
  where m.approval_status = 'approved'
    and m.status <> 'withdrawn'
  order by m.name;
end;
$function$;

create or replace function public.update_my_profile(
  target_name text,
  target_birth_date date,
  target_gender text,
  target_level text,
  target_avatar_path text default null
)
returns public.members
language plpgsql
security definer
set search_path = ''
as $function$
declare
  updated_member public.members;
begin
  if nullif(btrim(target_name), '') is null then
    raise exception 'real name required';
  end if;

  if target_birth_date is null
    or target_birth_date < date '1900-01-01'
    or target_birth_date > current_date then
    raise exception 'invalid birth date';
  end if;

  if target_gender is null or target_gender not in ('female', 'male') then
    raise exception 'invalid gender';
  end if;

  if target_level is null or target_level not in ('S', 'A', 'B', 'C', 'D', 'E') then
    raise exception 'invalid level';
  end if;

  update public.members
  set name = btrim(target_name),
      birth_date = target_birth_date,
      birth_year = extract(year from target_birth_date)::integer,
      gender = target_gender,
      level = target_level,
      avatar_path = coalesce(nullif(btrim(target_avatar_path), ''), avatar_path),
      updated_at = now()
  where auth_user_id = (select auth.uid())
    and approval_status = 'approved'
    and status = 'active'
  returning * into updated_member;

  if updated_member.id is null then
    raise exception 'approved active member not found';
  end if;

  return updated_member;
end;
$function$;

drop policy if exists attendance_member_insert_own on public.attendance;
create policy attendance_member_insert_own
on public.attendance
for insert
to authenticated
with check (
  (
    member_id = (select public.current_member_id())
    and guest_id is null
    and exists (
      select 1
      from public.members m
      where m.id = attendance.member_id
        and m.auth_user_id = (select auth.uid())
        and m.approval_status = 'approved'
        and m.status = 'active'
        and m.member_type in ('sponsor', 'non_sponsor')
    )
  )
  or (select public.is_baeruri_operator())
);

drop policy if exists attendance_member_update_own_or_operator on public.attendance;
create policy attendance_member_update_own_or_operator
on public.attendance
for update
to authenticated
using (
  member_id = (select public.current_member_id())
  or (select public.is_baeruri_operator())
)
with check (
  (
    member_id = (select public.current_member_id())
    and guest_id is null
    and exists (
      select 1
      from public.members m
      where m.id = attendance.member_id
        and m.auth_user_id = (select auth.uid())
        and m.approval_status = 'approved'
        and m.status = 'active'
        and m.member_type in ('sponsor', 'non_sponsor')
    )
  )
  or (select public.is_baeruri_operator())
);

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

  if current_member.id is null
    or current_member.member_type not in ('sponsor', 'non_sponsor') then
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
  for update;

  if not found then
    raise exception 'meeting not found';
  end if;

  final_attendance_type := target_attendance_type;
  if target_attendance_type = 'attending' and meeting_capacity is not null then
    select
      count(*) filter (where a.attendance_type = 'attending')
      + (
        select count(*)
        from public.guest_applications ga
        where ga.meeting_id = target_meeting_id
          and ga.status = 'approved'
      )
    into occupied_seats
    from public.attendance a
    where a.meeting_id = target_meeting_id
      and a.member_id <> current_member.id;

    if occupied_seats >= meeting_capacity then
      final_attendance_type := 'waiting';
    end if;
  end if;

  insert into public.attendance (
    meeting_id,
    member_id,
    guest_id,
    attendance_type,
    absence_reason,
    checked_in,
    checked_in_at,
    updated_at
  )
  values (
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

create or replace function public.submit_guest_application(
  target_meeting_id uuid,
  application_note text default null
)
returns public.guest_applications
language plpgsql
security definer
set search_path = ''
as $function$
declare
  current_member uuid;
  result_row public.guest_applications;
begin
  current_member := public.current_member_id();

  if current_member is null then
    raise exception 'approved member required';
  end if;

  if not exists (
    select 1
    from public.members m
    where m.id = current_member
      and m.auth_user_id = (select auth.uid())
      and m.approval_status = 'approved'
      and m.status = 'active'
      and m.member_type = 'guest'
  ) then
    raise exception 'guest member required';
  end if;

  if not exists (
    select 1
    from public.saturday_meetings sm
    where sm.id = target_meeting_id
  ) then
    raise exception 'meeting not found';
  end if;

  insert into public.guest_applications (
    meeting_id,
    member_id,
    status,
    note,
    applied_at,
    decided_at,
    updated_at
  )
  values (
    target_meeting_id,
    current_member,
    'pending',
    nullif(btrim(application_note), ''),
    now(),
    null,
    now()
  )
  on conflict (meeting_id, member_id)
  do update set
    status = 'pending',
    note = excluded.note,
    applied_at = now(),
    decided_at = null,
    updated_at = now()
  where public.guest_applications.status in ('cancelled', 'rejected')
  returning * into result_row;

  if result_row.id is null then
    raise exception 'application already exists';
  end if;

  return result_row;
end;
$function$;

revoke execute on function public.get_member_directory() from public;
revoke execute on function public.get_member_directory() from anon;
grant execute on function public.get_member_directory() to authenticated;

revoke execute on function public.update_my_profile(text, date, text, text, text) from public;
revoke execute on function public.update_my_profile(text, date, text, text, text) from anon;
grant execute on function public.update_my_profile(text, date, text, text, text) to authenticated;

revoke execute on function public.submit_member_attendance(uuid, text, text) from public;
revoke execute on function public.submit_member_attendance(uuid, text, text) from anon;
grant execute on function public.submit_member_attendance(uuid, text, text) to authenticated;

revoke execute on function public.submit_guest_application(uuid, text) from public;
revoke execute on function public.submit_guest_application(uuid, text) from anon;
grant execute on function public.submit_guest_application(uuid, text) to authenticated;
