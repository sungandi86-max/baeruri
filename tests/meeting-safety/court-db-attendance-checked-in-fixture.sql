\set ON_ERROR_STOP on
alter table public.attendance add column if not exists checked_in boolean not null default false;
alter table public.attendance add column if not exists checked_in_at timestamptz;
update public.attendance set checked_in=true,checked_in_at=coalesce(checked_in_at,now()) where attendance_type='attending';
