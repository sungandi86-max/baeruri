create or replace function public.get_public_tournament_entry_info(
  target_tournament_id uuid
)
returns table (
  id uuid,
  name text,
  held_on date,
  event_type text,
  status text,
  is_entry_open boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    t.id,
    t.name,
    t.held_on,
    t.event_type,
    t.status,
    (t.status = 'open') as is_entry_open
  from public.tournaments t
  where t.id = target_tournament_id;
$$;

revoke all on function public.get_public_tournament_entry_info(uuid) from public;
grant execute on function public.get_public_tournament_entry_info(uuid) to anon, authenticated;
