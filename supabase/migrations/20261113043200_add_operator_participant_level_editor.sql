create or replace function public.update_participant_level(p_member_id uuid, p_level text)
returns public.members language plpgsql security definer
set search_path to ''
as $$
declare result public.members;
begin
  if not public.has_baeruri_permission('member_manage') then
    raise exception 'member management permission required' using errcode='42501';
  end if;
  if p_level is null or p_level not in ('S','A','B','C','D','E','F') then
    raise exception 'invalid participant level' using errcode='22023';
  end if;
  update public.members set level=p_level,updated_at=now()
   where id=p_member_id and approval_status='approved' and status <> 'withdrawn'
   returning * into result;
  if result.id is null then raise exception 'approved member not found' using errcode='22023'; end if;
  return result;
end;
$$;
revoke all on function public.update_participant_level(uuid,text) from public,anon;
grant execute on function public.update_participant_level(uuid,text) to authenticated;