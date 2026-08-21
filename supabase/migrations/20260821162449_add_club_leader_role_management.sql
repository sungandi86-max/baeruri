create unique index if not exists members_single_club_leader_idx
  on public.members ((role))
  where role = 'representative_operator';

create or replace function public.update_member_role(
  target_member_id uuid,
  target_role text
)
returns public.members
language plpgsql
security definer
set search_path = ''
as $function$
declare
  caller_member public.members;
  target_member public.members;
  updated_member public.members;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('baeruri.club-leader-role-management', 0)
  );

  select *
  into caller_member
  from public.members
  where auth_user_id = (select auth.uid())
    and approval_status = 'approved'
    and status = 'active'
  for update;

  if caller_member.id is null
    or caller_member.role <> 'representative_operator' then
    raise exception 'club leader permission required';
  end if;

  if target_role is null or target_role not in ('member', 'operator') then
    raise exception 'invalid member role';
  end if;

  select *
  into target_member
  from public.members
  where id = target_member_id
    and approval_status = 'approved'
  for update;

  if target_member.id is null then
    raise exception 'approved member not found';
  end if;

  if target_member.role = 'representative_operator' then
    raise exception 'club leader role can only be changed through transfer_club_leader';
  end if;

  update public.members
  set role = target_role,
      updated_at = now()
  where id = target_member.id
  returning * into updated_member;

  return updated_member;
end;
$function$;

create or replace function public.transfer_club_leader(
  target_member_id uuid
)
returns public.members
language plpgsql
security definer
set search_path = ''
as $function$
declare
  caller_member public.members;
  target_member public.members;
  leader_count integer;
  updated_member public.members;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('baeruri.club-leader-role-management', 0)
  );

  select *
  into caller_member
  from public.members
  where auth_user_id = (select auth.uid())
    and approval_status = 'approved'
    and status = 'active'
  for update;

  if caller_member.id is null
    or caller_member.role <> 'representative_operator' then
    raise exception 'club leader permission required';
  end if;

  select count(*)
  into leader_count
  from public.members
  where role = 'representative_operator';

  if leader_count <> 1 then
    raise exception 'exactly one current club leader is required';
  end if;

  select *
  into target_member
  from public.members
  where id = target_member_id
    and approval_status = 'approved'
    and status = 'active'
  for update;

  if target_member.id is null then
    raise exception 'approved active member not found';
  end if;

  if target_member.id = caller_member.id then
    return caller_member;
  end if;

  update public.members
  set role = 'operator',
      updated_at = now()
  where id = caller_member.id;

  update public.members
  set role = 'representative_operator',
      updated_at = now()
  where id = target_member.id
  returning * into updated_member;

  return updated_member;
end;
$function$;

revoke execute on function public.update_member_role(uuid, text) from public;
revoke execute on function public.update_member_role(uuid, text) from anon;
grant execute on function public.update_member_role(uuid, text) to authenticated;

revoke execute on function public.transfer_club_leader(uuid) from public;
revoke execute on function public.transfer_club_leader(uuid) from anon;
grant execute on function public.transfer_club_leader(uuid) to authenticated;
