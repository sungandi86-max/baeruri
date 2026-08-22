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
  remaining_operator_count integer;
  updated_member public.members;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('baeruri.operator-role-management', 0)
  );

  select *
  into caller_member
  from public.members
  where auth_user_id = (select auth.uid())
    and approval_status = 'approved'
    and status = 'active'
  for update;

  if caller_member.id is null
    or caller_member.role not in ('operator', 'representative_operator') then
    raise exception 'operator permission required';
  end if;

  if target_role is null or target_role not in ('member', 'operator') then
    raise exception 'invalid member role';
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
    raise exception 'operators cannot change their own role';
  end if;

  if target_member.role in ('operator', 'representative_operator')
    and target_role = 'member' then
    select count(*)
    into remaining_operator_count
    from public.members
    where id <> target_member.id
      and approval_status = 'approved'
      and status = 'active'
      and role in ('operator', 'representative_operator');

    if remaining_operator_count < 1 then
      raise exception 'at least one active operator is required';
    end if;
  end if;

  update public.members
  set role = target_role,
      updated_at = now()
  where id = target_member.id
  returning * into updated_member;

  return updated_member;
end;
$function$;

revoke execute on function public.update_member_role(uuid, text) from public;
revoke execute on function public.update_member_role(uuid, text) from anon;
grant execute on function public.update_member_role(uuid, text) to authenticated;
