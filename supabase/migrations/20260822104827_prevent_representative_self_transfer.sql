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

  select *
  into target_member
  from public.members
  where id = target_member_id
    and approval_status = 'approved'
    and status = 'active'
    and role in ('operator', 'representative_operator')
  for update;

  if target_member.id is null then
    raise exception 'approved active operator not found';
  end if;

  if target_member.id = caller_member.id then
    raise exception 'operators cannot appoint themselves as representative';
  end if;

  if target_member.role = 'representative_operator' then
    return target_member;
  end if;

  update public.members
  set role = 'operator',
      updated_at = now()
  where role = 'representative_operator';

  update public.members
  set role = 'representative_operator',
      updated_at = now()
  where id = target_member.id
  returning * into updated_member;

  return updated_member;
end;
$function$;

revoke execute on function public.transfer_club_leader(uuid) from public;
revoke execute on function public.transfer_club_leader(uuid) from anon;
grant execute on function public.transfer_club_leader(uuid) to authenticated;
