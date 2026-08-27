-- TEAM BAERURI: authenticated guest applications + fee access controls

create table if not exists public.guest_applications (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.saturday_meetings(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  status text not null default 'pending',
  note text,
  applied_at timestamptz not null default now(),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint guest_applications_status_check
    check (status in ('pending','waiting','approved','rejected','cancelled')),
  constraint guest_applications_meeting_member_key
    unique (meeting_id, member_id)
);

alter table public.guest_applications enable row level security;

-- Approved guest members may read only their own applications; operators may read all.
drop policy if exists "guest_applications_select_own_or_operator" on public.guest_applications;
create policy "guest_applications_select_own_or_operator"
on public.guest_applications
for select
to authenticated
using (
  member_id = (select public.current_member_id())
  or (select public.is_baeruri_operator())
);

-- Only approved active members whose member_type is guest may apply for themselves.
drop policy if exists "guest_applications_insert_own_guest" on public.guest_applications;
create policy "guest_applications_insert_own_guest"
on public.guest_applications
for insert
to authenticated
with check (
  member_id = (select public.current_member_id())
  and exists (
    select 1
    from public.members m
    where m.id = member_id
      and m.auth_user_id = auth.uid()
      and m.approval_status = 'approved'
      and m.status = 'active'
      and m.member_type = 'guest'
  )
  and status = 'pending'
);

-- A guest member may only cancel their own undecided application.
drop policy if exists "guest_applications_update_own_cancel_or_operator" on public.guest_applications;
create policy "guest_applications_update_own_cancel_or_operator"
on public.guest_applications
for update
to authenticated
using (
  (member_id = (select public.current_member_id()) and status in ('pending','waiting'))
  or (select public.is_baeruri_operator())
)
with check (
  (member_id = (select public.current_member_id()) and status = 'cancelled')
  or (select public.is_baeruri_operator())
);

-- Operators may remove malformed/duplicate legacy rows if needed.
drop policy if exists "guest_applications_operator_delete" on public.guest_applications;
create policy "guest_applications_operator_delete"
on public.guest_applications
for delete
to authenticated
using ((select public.is_baeruri_operator()));

revoke all on public.guest_applications from anon;
revoke all on public.guest_applications from authenticated;
grant select, insert, update on public.guest_applications to authenticated;
grant delete on public.guest_applications to authenticated;

-- Operator RPCs for application decisions.
create or replace function public.set_guest_application_status(
  target_application_id uuid,
  target_status text
)
returns public.guest_applications
language plpgsql
security definer
set search_path = ''
as $$
declare
  updated_application public.guest_applications;
begin
  if not public.is_baeruri_operator() then
    raise exception 'operator permission required';
  end if;

  if target_status not in ('waiting','approved','rejected') then
    raise exception 'invalid guest application status';
  end if;

  update public.guest_applications
  set status = target_status,
      decided_at = now(),
      updated_at = now()
  where id = target_application_id
  returning * into updated_application;

  if updated_application.id is null then
    raise exception 'guest application not found';
  end if;

  return updated_application;
end;
$$;

revoke all on function public.set_guest_application_status(uuid, text) from public;
grant execute on function public.set_guest_application_status(uuid, text) to authenticated;

-- Fee settings: approved members may read; operators manage.
alter table public.fee_settings enable row level security;

drop policy if exists "fee_settings_approved_read" on public.fee_settings;
create policy "fee_settings_approved_read"
on public.fee_settings
for select
to authenticated
using ((select public.is_approved_member()));

drop policy if exists "fee_settings_operator_insert" on public.fee_settings;
create policy "fee_settings_operator_insert"
on public.fee_settings
for insert
to authenticated
with check ((select public.is_baeruri_operator()));

drop policy if exists "fee_settings_operator_update" on public.fee_settings;
create policy "fee_settings_operator_update"
on public.fee_settings
for update
to authenticated
using ((select public.is_baeruri_operator()))
with check ((select public.is_baeruri_operator()));

drop policy if exists "fee_settings_operator_delete" on public.fee_settings;
create policy "fee_settings_operator_delete"
on public.fee_settings
for delete
to authenticated
using ((select public.is_baeruri_operator()));

revoke all on public.fee_settings from anon;
revoke all on public.fee_settings from authenticated;
grant select, insert, update, delete on public.fee_settings to authenticated;

-- Fee payments: members see only their own rows; operators see/manage all.
alter table public.fee_payments enable row level security;

drop policy if exists "fee_payments_select_own_or_operator" on public.fee_payments;
create policy "fee_payments_select_own_or_operator"
on public.fee_payments
for select
to authenticated
using (
  member_id = (select public.current_member_id())
  or (select public.is_baeruri_operator())
);

drop policy if exists "fee_payments_operator_insert" on public.fee_payments;
create policy "fee_payments_operator_insert"
on public.fee_payments
for insert
to authenticated
with check ((select public.is_baeruri_operator()));

drop policy if exists "fee_payments_operator_update" on public.fee_payments;
create policy "fee_payments_operator_update"
on public.fee_payments
for update
to authenticated
using ((select public.is_baeruri_operator()))
with check ((select public.is_baeruri_operator()));

drop policy if exists "fee_payments_operator_delete" on public.fee_payments;
create policy "fee_payments_operator_delete"
on public.fee_payments
for delete
to authenticated
using ((select public.is_baeruri_operator()));

revoke all on public.fee_payments from anon;
revoke all on public.fee_payments from authenticated;
grant select, insert, update, delete on public.fee_payments to authenticated;
