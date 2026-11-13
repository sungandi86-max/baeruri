-- Age bands are visible only for guests already in the caller's approved member directory.
create or replace function public.get_visible_guest_age_groups()
returns table(member_id uuid, age_group text)
language sql stable security definer
set search_path to ''
as $$
  select m.id, m.guest_age_group
  from public.get_member_directory() as d
  join public.members as m on m.id = d.id
  where m.member_type = 'guest' and m.guest_age_group is not null
$$;
revoke all on function public.get_visible_guest_age_groups() from public, anon;
grant execute on function public.get_visible_guest_age_groups() to authenticated;

-- Operators with member_manage permission may amend guest age bands.
create or replace function public.update_guest_age_group(p_member_id uuid, p_age_group text)
returns public.members
language plpgsql security definer
set search_path to ''
as $$
declare result public.members;
begin
  if not public.has_baeruri_permission('member_manage') then
    raise exception 'member management permission required' using errcode='42501';
  end if;
  if p_age_group not in ('20대','30대','40대') or p_age_group is null then
    raise exception 'invalid guest age group' using errcode='22023';
  end if;
  update public.members
    set guest_age_group=p_age_group, updated_at=now()
  where id=p_member_id and member_type='guest'
    and approval_status='approved' and status <> 'withdrawn'
  returning * into result;
  if result.id is null then
    raise exception 'approved guest member not found' using errcode='22023';
  end if;
  return result;
end;
$$;
revoke all on function public.update_guest_age_group(uuid,text) from public, anon;
grant execute on function public.update_guest_age_group(uuid,text) to authenticated;
