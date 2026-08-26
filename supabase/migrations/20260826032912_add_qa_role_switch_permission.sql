alter table public.members
  add column if not exists qa_role_switch boolean not null default false;

update public.members
set qa_role_switch = true,
    updated_at = now()
where name = '박숙현'
  and role in ('operator', 'representative_operator')
  and approval_status = 'approved'
  and status = 'active';
