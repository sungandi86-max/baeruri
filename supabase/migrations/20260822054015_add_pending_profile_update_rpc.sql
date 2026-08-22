create or replace function public.update_pending_profile(
  target_name text,
  target_birth_date date,
  target_gender text,
  target_level text,
  target_avatar_path text
)
returns public.members
language plpgsql
security definer
set search_path = ''
as $function$
declare
  current_auth_user uuid := auth.uid();
  result_row public.members;
begin
  if current_auth_user is null then
    raise exception 'authenticated user required';
  end if;

  if nullif(btrim(target_name), '') is null
    or target_birth_date is null
    or target_birth_date < date '1900-01-01'
    or target_birth_date > current_date
    or target_gender not in ('female', 'male')
    or target_level not in ('S', 'A', 'B', 'C', 'D', 'E')
    or nullif(btrim(target_avatar_path), '') is null then
    raise exception 'complete profile required';
  end if;

  update public.members
  set name = btrim(target_name),
      birth_date = target_birth_date,
      birth_year = extract(year from target_birth_date)::integer,
      gender = target_gender,
      level = target_level,
      avatar_path = btrim(target_avatar_path),
      updated_at = now()
  where auth_user_id = current_auth_user
    and approval_status = 'pending'
  returning * into result_row;

  if result_row.id is null then
    raise exception 'pending profile not found';
  end if;

  return result_row;
end;
$function$;

revoke execute on function public.update_pending_profile(text, date, text, text, text) from public;
revoke execute on function public.update_pending_profile(text, date, text, text, text) from anon;
grant execute on function public.update_pending_profile(text, date, text, text, text) to authenticated;
