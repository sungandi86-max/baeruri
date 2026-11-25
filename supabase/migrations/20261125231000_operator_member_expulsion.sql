-- Preserve member, attendance, game and payment history when an operator removes a member.
-- Only an active member manager may perform this operation.
create or replace function public.expel_approved_member(target_member_id uuid)
returns public.members
language plpgsql security definer set search_path to ''
as $function$
declare
  actor public.members;
  target public.members;
  remaining_operators integer;
  result public.members;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('baeruri.operator-role-management', 0)
  );
  select * into actor from public.members
    where auth_user_id=(select auth.uid()) and approval_status='approved'
      and status='active' for update;
  if actor.id is null or not public.has_baeruri_permission('member_manage') then
    raise exception 'member management permission required' using errcode='42501';
  end if;
  if target_member_id=actor.id then
    raise exception 'cannot expel yourself' using errcode='42501';
  end if;
  select * into target from public.members
    where id=target_member_id and approval_status='approved' and status='active'
      and member_type in ('sponsor','non_sponsor') for update;
  if target.id is null then
    raise exception 'active formal member required' using errcode='22023';
  end if;
  if target.role='representative_operator' then
    raise exception 'transfer club leader before expulsion' using errcode='42501';
  end if;
  if target.role='operator' then
    select count(*) into remaining_operators from public.members
      where id<>target.id and approval_status='approved' and status='active'
        and role in ('operator','representative_operator');
    if remaining_operators<1 then
      raise exception 'at least one active operator is required' using errcode='42501';
    end if;
  end if;
  -- An active game must be completed or cancelled before a participant is removed.
  if exists (
    select 1 from public.court_matches c
    where c.status='playing' and target.id in
      (c.player1_member_id,c.player2_member_id,c.player3_member_id,c.player4_member_id)
  ) then
    raise exception 'active game must finish before expulsion' using errcode='55000';
  end if;
  update public.members set status='withdrawn', role='member',
    member_manage=false,attendance_manage=false,fee_manage=false,guest_payment_manage=false,
    withdrawn_at=now(),updated_at=now()
    where id=target.id returning * into result;
  return result;
end;
$function$;
revoke all on function public.expel_approved_member(uuid) from public,anon;
grant execute on function public.expel_approved_member(uuid) to authenticated;
