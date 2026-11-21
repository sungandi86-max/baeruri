-- Permit approved attendees to read saved pending match plans for their meeting.
-- The mutation RPC remains restricted to operators.
create or replace function public.get_court_manual_plans(target_meeting_id uuid)
returns jsonb language sql stable security definer set search_path to ''
as $$
  select case when auth.uid() is not null and (
    coalesce(public.has_baeruri_permission('attendance_manage'), false)
    or exists (
      select 1 from public.members m
      join public.attendance a on a.member_id = m.id
      where m.auth_user_id = auth.uid()
        and m.approval_status = 'approved'
        and m.status = 'active'
        and a.meeting_id = target_meeting_id
        and a.attendance_type = 'attending'
    )
  ) then
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'meeting_id', p.meeting_id,
        'players', p.players, 'created_at', p.created_at
      ) order by p.created_at, p.id)
      from public.court_manual_plans p
      where p.meeting_id = target_meeting_id and p.status = 'pending'
    ), '[]'::jsonb)
  else '[]'::jsonb end;
$$;
revoke all on function public.get_court_manual_plans(uuid) from public;
grant execute on function public.get_court_manual_plans(uuid) to authenticated;
