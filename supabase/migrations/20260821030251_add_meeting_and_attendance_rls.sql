-- TEAM BAERURI: RLS for weekly meetings and attendance

create or replace function public.current_member_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.id
  from public.members m
  where m.auth_user_id = auth.uid()
    and m.approval_status = 'approved'
    and m.status = 'active'
  limit 1;
$$;

revoke all on function public.current_member_id() from public;
grant execute on function public.current_member_id() to authenticated;

-- Weekly meetings: public can read schedule info; only operators can modify.
alter table public.saturday_meetings enable row level security;

drop policy if exists "meetings_public_read" on public.saturday_meetings;
create policy "meetings_public_read"
on public.saturday_meetings
for select
to anon, authenticated
using (true);

drop policy if exists "meetings_operator_insert" on public.saturday_meetings;
create policy "meetings_operator_insert"
on public.saturday_meetings
for insert
to authenticated
with check ((select public.is_baeruri_operator()));

drop policy if exists "meetings_operator_update" on public.saturday_meetings;
create policy "meetings_operator_update"
on public.saturday_meetings
for update
to authenticated
using ((select public.is_baeruri_operator()))
with check ((select public.is_baeruri_operator()));

drop policy if exists "meetings_operator_delete" on public.saturday_meetings;
create policy "meetings_operator_delete"
on public.saturday_meetings
for delete
to authenticated
using ((select public.is_baeruri_operator()));

revoke all on public.saturday_meetings from anon;
revoke all on public.saturday_meetings from authenticated;
grant select on public.saturday_meetings to anon, authenticated;
grant insert, update, delete on public.saturday_meetings to authenticated;

-- Attendance: approved members can see the participant list, manage only their own row;
-- operators can manage all rows. Legacy guest_id rows remain operator-managed only.
alter table public.attendance enable row level security;

drop policy if exists "attendance_approved_read" on public.attendance;
create policy "attendance_approved_read"
on public.attendance
for select
to authenticated
using ((select public.is_approved_member()));

drop policy if exists "attendance_member_insert_own" on public.attendance;
create policy "attendance_member_insert_own"
on public.attendance
for insert
to authenticated
with check (
  (member_id = (select public.current_member_id()) and guest_id is null)
  or (select public.is_baeruri_operator())
);

drop policy if exists "attendance_member_update_own_or_operator" on public.attendance;
create policy "attendance_member_update_own_or_operator"
on public.attendance
for update
to authenticated
using (
  member_id = (select public.current_member_id())
  or (select public.is_baeruri_operator())
)
with check (
  (member_id = (select public.current_member_id()) and guest_id is null)
  or (select public.is_baeruri_operator())
);

drop policy if exists "attendance_member_delete_own_or_operator" on public.attendance;
create policy "attendance_member_delete_own_or_operator"
on public.attendance
for delete
to authenticated
using (
  member_id = (select public.current_member_id())
  or (select public.is_baeruri_operator())
);

revoke all on public.attendance from anon;
revoke all on public.attendance from authenticated;
grant select, insert, update, delete on public.attendance to authenticated;
