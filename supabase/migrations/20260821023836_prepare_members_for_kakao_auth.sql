-- TEAM BAERURI: prepare member profiles for Supabase Auth + Kakao OAuth

alter table public.members
  add column if not exists auth_user_id uuid,
  add column if not exists birth_year integer,
  add column if not exists avatar_path text,
  add column if not exists member_type text,
  add column if not exists role text not null default 'member',
  add column if not exists approval_status text not null default 'pending',
  add column if not exists approved_at timestamptz,
  add column if not exists withdrawn_at timestamptz;

-- Kakao-authenticated users are linked by auth.users primary key.
alter table public.members
  drop constraint if exists members_auth_user_id_fkey,
  add constraint members_auth_user_id_fkey
    foreign key (auth_user_id) references auth.users(id) on delete cascade;

create unique index if not exists members_auth_user_id_key
  on public.members(auth_user_id)
  where auth_user_id is not null;

-- Keep sponsor_type only as a legacy compatibility field.
alter table public.members
  alter column sponsor_type drop default,
  alter column sponsor_type drop not null;

alter table public.members
  drop constraint if exists members_sponsor_type_check,
  add constraint members_sponsor_type_check
    check (sponsor_type is null or sponsor_type in ('sponsor', 'non_sponsor'));

alter table public.members
  drop constraint if exists members_member_type_check,
  add constraint members_member_type_check
    check (member_type is null or member_type in ('guest', 'sponsor', 'non_sponsor')),
  drop constraint if exists members_role_check,
  add constraint members_role_check
    check (role in ('member', 'operator', 'representative_operator')),
  drop constraint if exists members_approval_status_check,
  add constraint members_approval_status_check
    check (approval_status in ('pending', 'approved', 'rejected')),
  drop constraint if exists members_birth_year_check,
  add constraint members_birth_year_check
    check (birth_year is null or birth_year between 1900 and extract(year from current_date)::integer);

-- Authorization helpers. Security-sensitive values live in public.members, not user metadata.
create or replace function public.is_approved_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.members m
    where m.auth_user_id = auth.uid()
      and m.approval_status = 'approved'
      and m.status = 'active'
  );
$$;

create or replace function public.is_baeruri_operator()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.members m
    where m.auth_user_id = auth.uid()
      and m.approval_status = 'approved'
      and m.status = 'active'
      and m.role in ('operator', 'representative_operator')
  );
$$;

revoke all on function public.is_approved_member() from public;
revoke all on function public.is_baeruri_operator() from public;
grant execute on function public.is_approved_member() to authenticated;
grant execute on function public.is_baeruri_operator() to authenticated;

-- Members RLS: users may create/read their own pending profile; operators may read all.
alter table public.members enable row level security;

drop policy if exists "members_select_own_or_operator" on public.members;
create policy "members_select_own_or_operator"
on public.members
for select
to authenticated
using (
  auth_user_id = (select auth.uid())
  or (select public.is_baeruri_operator())
);

drop policy if exists "members_insert_own_pending_profile" on public.members;
create policy "members_insert_own_pending_profile"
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
);

drop policy if exists "members_update_own_pending_profile" on public.members;
create policy "members_update_own_pending_profile"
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
);

-- Restrict normal members to profile fields; approval/roles stay server-controlled.
revoke all on public.members from anon;
revoke all on public.members from authenticated;
grant select, insert on public.members to authenticated;
grant update (name, birth_year, level, avatar_path, updated_at) on public.members to authenticated;

-- Operator-only approval RPC prevents members from elevating their own type/role.
create or replace function public.approve_member(
  target_member_id uuid,
  target_member_type text
)
returns public.members
language plpgsql
security definer
set search_path = ''
as $$
declare
  updated_member public.members;
begin
  if not public.is_baeruri_operator() then
    raise exception 'operator permission required';
  end if;

  if target_member_type not in ('guest', 'sponsor', 'non_sponsor') then
    raise exception 'invalid member type';
  end if;

  update public.members
  set approval_status = 'approved',
      member_type = target_member_type,
      sponsor_type = case
        when target_member_type in ('sponsor', 'non_sponsor') then target_member_type
        else null
      end,
      approved_at = now(),
      updated_at = now()
  where id = target_member_id
    and approval_status = 'pending'
  returning * into updated_member;

  if updated_member.id is null then
    raise exception 'pending member not found';
  end if;

  return updated_member;
end;
$$;

revoke all on function public.approve_member(uuid, text) from public;
grant execute on function public.approve_member(uuid, text) to authenticated;

create or replace function public.reject_member(target_member_id uuid)
returns public.members
language plpgsql
security definer
set search_path = ''
as $$
declare
  updated_member public.members;
begin
  if not public.is_baeruri_operator() then
    raise exception 'operator permission required';
  end if;

  update public.members
  set approval_status = 'rejected',
      updated_at = now()
  where id = target_member_id
    and approval_status = 'pending'
  returning * into updated_member;

  if updated_member.id is null then
    raise exception 'pending member not found';
  end if;

  return updated_member;
end;
$$;

revoke all on function public.reject_member(uuid) from public;
grant execute on function public.reject_member(uuid) to authenticated;

-- Private profile photo bucket. Files should be stored as <auth.uid()>/<filename>.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('member-avatars', 'member-avatars', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "member_avatars_insert_own_folder" on storage.objects;
create policy "member_avatars_insert_own_folder"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'member-avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "member_avatars_update_own_folder" on storage.objects;
create policy "member_avatars_update_own_folder"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'member-avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
)
with check (
  bucket_id = 'member-avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "member_avatars_delete_own_folder" on storage.objects;
create policy "member_avatars_delete_own_folder"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'member-avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "member_avatars_select_approved_members" on storage.objects;
create policy "member_avatars_select_approved_members"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'member-avatars'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or (select public.is_approved_member())
  )
);
