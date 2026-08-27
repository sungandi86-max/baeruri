-- TEAM BAERURI: allow cancelled guest re-application and secure live court matches

-- Guest re-application: keep one row per meeting/member and reactivate cancelled rows safely.
create or replace function public.submit_guest_application(
  target_meeting_id uuid,
  application_note text default null
)
returns public.guest_applications
language plpgsql
security definer
set search_path = ''
as $$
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
      and m.auth_user_id = auth.uid()
      and m.approval_status = 'approved'
      and m.status = 'active'
      and m.member_type = 'guest'
  ) then
    raise exception 'guest member required';
  end if;

  -- Meeting must exist; recruitment-window checks remain in the app for now.
  if not exists (
    select 1 from public.saturday_meetings sm where sm.id = target_meeting_id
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
    application_note,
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
  where public.guest_applications.status = 'cancelled'
  returning * into result_row;

  if result_row.id is null then
    raise exception 'application already exists';
  end if;

  return result_row;
end;
$$;

revoke all on function public.submit_guest_application(uuid, text) from public;
grant execute on function public.submit_guest_application(uuid, text) to authenticated;

-- Court matches RLS for live regular-meeting operation.
alter table public.court_matches enable row level security;

-- Approved members can read the live board for regular meetings.
drop policy if exists "court_matches_approved_read" on public.court_matches;
create policy "court_matches_approved_read"
on public.court_matches
for select
to authenticated
using ((select public.is_approved_member()));

-- Only operators may create/update/delete live court matches.
drop policy if exists "court_matches_operator_insert" on public.court_matches;
create policy "court_matches_operator_insert"
on public.court_matches
for insert
to authenticated
with check ((select public.is_baeruri_operator()));

drop policy if exists "court_matches_operator_update" on public.court_matches;
create policy "court_matches_operator_update"
on public.court_matches
for update
to authenticated
using ((select public.is_baeruri_operator()))
with check ((select public.is_baeruri_operator()));

drop policy if exists "court_matches_operator_delete" on public.court_matches;
create policy "court_matches_operator_delete"
on public.court_matches
for delete
to authenticated
using ((select public.is_baeruri_operator()));

revoke all on public.court_matches from anon;
revoke all on public.court_matches from authenticated;
grant select, insert, update, delete on public.court_matches to authenticated;

-- Realtime publication for live court updates; idempotent add.
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'court_matches'
  ) then
    alter publication supabase_realtime add table public.court_matches;
  end if;
end
$$;
