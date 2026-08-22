create or replace function public.approve_member(
  target_member_id uuid,
  target_member_type text
)
returns public.members
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_member public.members;
  updated_member public.members;
begin
  if not public.is_baeruri_operator() then
    raise exception 'operator permission required';
  end if;

  if target_member_type not in ('guest', 'sponsor', 'non_sponsor') then
    raise exception 'invalid member type';
  end if;

  select *
  into target_member
  from public.members
  where id = target_member_id
    and approval_status = 'pending'
  for update;

  if target_member.id is null then
    raise exception 'pending member not found';
  end if;

  if nullif(btrim(target_member.name), '') is null
    or target_member.birth_date is null
    or target_member.birth_year <> extract(year from target_member.birth_date)::integer
    or target_member.gender not in ('female', 'male')
    or target_member.level not in ('S', 'A', 'B', 'C', 'D', 'E')
    or nullif(btrim(target_member.avatar_path), '') is null then
    raise exception 'complete member profile required';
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
  where id = target_member.id
  returning * into updated_member;

  return updated_member;
end;
$function$;

revoke execute on function public.approve_member(uuid, text) from public;
revoke execute on function public.approve_member(uuid, text) from anon;
grant execute on function public.approve_member(uuid, text) to authenticated;
