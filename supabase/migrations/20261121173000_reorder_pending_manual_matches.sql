alter table public.court_manual_plans add column if not exists sort_order integer;

create or replace function public.reorder_court_manual_plans(
  p_meeting_id uuid, p_plan_ids uuid[]
) returns void
language plpgsql security definer set search_path to '' set lock_timeout to '3s'
as $$
declare
  expected_ids uuid[];
  plan_count integer;
begin
  if auth.uid() is null or not coalesce(public.has_baeruri_permission('attendance_manage'),false)
    or not exists (
      select 1 from public.members m where m.auth_user_id=auth.uid()
      and m.approval_status='approved' and m.status='active'
      and m.role in ('operator','representative_operator') and m.attendance_manage
    ) then raise exception 'MANUAL_PLAN_OPERATOR_REQUIRED'; end if;
  if p_meeting_id is null or p_plan_ids is null then raise exception 'MANUAL_PLAN_INVALID_ARGUMENTS'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('baeruri.court_match.operations.v1',0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('baeruri.court_match.meeting.'||p_meeting_id::text,0));
  perform 1 from public.saturday_meetings sm
    where sm.id=p_meeting_id and sm.status in ('open','scheduled')
    and sm.meeting_date=(now() at time zone 'Asia/Seoul')::date for update;
  if not found then raise exception 'MANUAL_PLAN_MEETING_CLOSED'; end if;
  select array_agg(p.id order by p.sort_order nulls last,p.created_at,p.id),count(*)
    into expected_ids,plan_count from public.court_manual_plans p
    where p.meeting_id=p_meeting_id and p.status='pending';
  if coalesce(cardinality(p_plan_ids),0)<>plan_count
    or coalesce(cardinality(expected_ids),0)<>plan_count
    or (select count(distinct id) from unnest(p_plan_ids) id)<>plan_count
    or exists(select 1 from unnest(p_plan_ids) id where not (id=any(coalesce(expected_ids,'{}'::uuid[]))))
    then raise exception 'MANUAL_PLAN_STALE'; end if;
  update public.court_manual_plans p
    set sort_order=ordered.ordinality::integer,updated_at=now()
    from unnest(p_plan_ids) with ordinality ordered(id,ordinality)
    where p.id=ordered.id and p.meeting_id=p_meeting_id and p.status='pending';
end;
$$;
revoke all on function public.reorder_court_manual_plans(uuid,uuid[]) from public;
grant execute on function public.reorder_court_manual_plans(uuid,uuid[]) to authenticated;

create or replace function public.get_court_manual_plans(target_meeting_id uuid)
returns jsonb language sql stable security definer set search_path to ''
as $$
  select case when auth.uid() is not null and (
    coalesce(public.has_baeruri_permission('attendance_manage'), false)
    or exists (
      select 1 from public.members m join public.attendance a on a.member_id=m.id
      where m.auth_user_id=auth.uid() and m.approval_status='approved'
        and m.status='active' and a.meeting_id=target_meeting_id
        and a.attendance_type='attending'
    )
  ) then coalesce((
    select jsonb_agg(jsonb_build_object(
      'id',p.id,'meeting_id',p.meeting_id,'players',p.players,'created_at',p.created_at
    ) order by p.sort_order nulls last,p.created_at,p.id)
    from public.court_manual_plans p
    where p.meeting_id=target_meeting_id and p.status='pending'
  ),'[]'::jsonb) else '[]'::jsonb end;
$$;
revoke all on function public.get_court_manual_plans(uuid) from public;
grant execute on function public.get_court_manual_plans(uuid) to authenticated;
