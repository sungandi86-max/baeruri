-- TEAM BAERURI: RLS for guest applications

-- Keep legacy guests table for historical/operator data. Guest-member applications should
-- use member_id-linked rows once the frontend is migrated. Until then, approved members
-- can read guest records and operators manage writes.
alter table public.guests enable row level security;

drop policy if exists "guests_approved_read" on public.guests;
create policy "guests_approved_read"
on public.guests
for select
to authenticated
using ((select public.is_approved_member()));

drop policy if exists "guests_operator_insert" on public.guests;
create policy "guests_operator_insert"
on public.guests
for insert
to authenticated
with check ((select public.is_baeruri_operator()));

drop policy if exists "guests_operator_update" on public.guests;
create policy "guests_operator_update"
on public.guests
for update
to authenticated
using ((select public.is_baeruri_operator()))
with check ((select public.is_baeruri_operator()));

drop policy if exists "guests_operator_delete" on public.guests;
create policy "guests_operator_delete"
on public.guests
for delete
to authenticated
using ((select public.is_baeruri_operator()));

revoke all on public.guests from anon;
revoke all on public.guests from authenticated;
grant select, insert, update, delete on public.guests to authenticated;
