create or replace function public.delete_announcement(
  target_announcement_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  deleted_announcement_id uuid;
begin
  if not public.is_baeruri_operator() then
    raise exception 'operator permission required';
  end if;

  if not exists (
    select 1
    from public.announcements a
    where a.id = target_announcement_id
  ) then
    raise exception 'announcement not found';
  end if;

  delete from public.notifications n
  where n.target_type = 'announcement'
    and n.target_id = target_announcement_id;

  delete from public.announcements a
  where a.id = target_announcement_id
  returning a.id into deleted_announcement_id;

  return deleted_announcement_id;
end;
$$;

revoke all on function public.delete_announcement(uuid) from public;
revoke all on function public.delete_announcement(uuid) from anon;
grant execute on function public.delete_announcement(uuid) to authenticated;
