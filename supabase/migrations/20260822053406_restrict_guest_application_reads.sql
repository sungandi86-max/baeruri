create or replace function public.get_guest_applications(
  target_meeting_id uuid
)
returns table (
  id uuid,
  meeting_id uuid,
  member_id uuid,
  status text,
  note text,
  applied_at timestamptz,
  decided_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz,
  member_name text,
  member_level text,
  member_birth_date date,
  member_birth_year integer,
  member_gender text,
  member_avatar_path text,
  member_type text,
  member_approval_status text,
  member_status text
)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  current_member uuid := public.current_member_id();
  operator_view boolean := public.is_baeruri_operator();
begin
  if not public.is_approved_member() then
    raise exception 'approved member required';
  end if;

  return query
  select
    ga.id,
    ga.meeting_id,
    ga.member_id,
    ga.status,
    ga.note,
    ga.applied_at,
    ga.decided_at,
    ga.created_at,
    ga.updated_at,
    m.name,
    m.level,
    m.birth_date,
    m.birth_year,
    m.gender,
    m.avatar_path,
    m.member_type,
    m.approval_status,
    m.status
  from public.guest_applications ga
  join public.members m on m.id = ga.member_id
  where ga.meeting_id = target_meeting_id
    and (operator_view or ga.member_id = current_member)
  order by ga.applied_at;
end;
$function$;

revoke execute on function public.get_guest_applications(uuid) from public;
revoke execute on function public.get_guest_applications(uuid) from anon;
grant execute on function public.get_guest_applications(uuid) to authenticated;

revoke select on table public.guest_applications from authenticated;
