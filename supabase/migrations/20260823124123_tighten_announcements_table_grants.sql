revoke truncate, trigger, references on table public.announcements from anon;
revoke truncate, trigger, references on table public.announcements from authenticated;

revoke all on table public.announcements from anon;
grant select on table public.announcements to authenticated;
