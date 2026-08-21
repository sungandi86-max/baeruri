create or replace function public.update_member_type(
  target_member_id uuid,
  target_member_type text
)
returns public.members
language plpgsql
security definer
set search_path = ''
as $function$
declare
  updated_member public.members;
begin
  if not public.is_baeruri_operator() then
    raise exception 'operator permission required';
  end if;

  if target_member_type is null
    or target_member_type not in ('guest', 'sponsor', 'non_sponsor') then
    raise exception 'invalid member type';
  end if;

  update public.members
  set member_type = target_member_type,
      sponsor_type = case
        when target_member_type in ('sponsor', 'non_sponsor') then target_member_type
        else null
      end,
      updated_at = now()
  where id = target_member_id
    and approval_status = 'approved'
  returning * into updated_member;

  if updated_member.id is null then
    raise exception 'approved member not found';
  end if;

  return updated_member;
end;
$function$;

revoke execute on function public.update_member_type(uuid, text) from public;
revoke execute on function public.update_member_type(uuid, text) from anon;
grant execute on function public.update_member_type(uuid, text) to authenticated;
