drop function if exists public.get_guest_applications(uuid);

create function public.get_guest_applications(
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
  selected_at timestamptz,
  confirmed_at timestamptz,
  attended_at timestamptz,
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
    ga.selected_at,
    ga.confirmed_at,
    ga.attended_at,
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

create or replace function public.ensure_monthly_fee_payment(target_member_id uuid, target_year integer, target_month integer)
returns public.fee_payments
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor_id uuid;
  fee_type text;
  fee_amount integer;
  result_row public.fee_payments;
begin
  if not public.has_baeruri_permission('fee_manage') then raise exception 'fee management permission required'; end if;
  actor_id := public.current_member_id();
  select r.payment_type,r.amount into fee_type,fee_amount from public.resolve_monthly_fee(target_member_id,target_year,target_month) r;
  insert into public.fee_payments(member_id,payment_type,payment_year,payment_month,amount,paid,paid_at,confirmed_by_member_id,note,updated_at)
  values(target_member_id,fee_type,target_year,target_month,fee_amount,false,null,null,'월회비',now())
  on conflict (member_id,payment_year,payment_month,payment_type)
  where member_id is not null and payment_type in ('sponsor_monthly','non_sponsor_monthly')
  do update set amount=excluded.amount, updated_at=now()
  returning * into result_row;
  return result_row;
end;
$function$;

create or replace function public.set_monthly_fee_paid(target_member_id uuid, target_year integer, target_month integer, target_paid boolean)
returns public.fee_payments
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor_id uuid;
  result_row public.fee_payments;
begin
  if not public.has_baeruri_permission('fee_manage') then raise exception 'fee management permission required'; end if;
  actor_id := public.current_member_id();
  result_row := public.ensure_monthly_fee_payment(target_member_id,target_year,target_month);
  update public.fee_payments
  set paid=target_paid,
      paid_at=case when target_paid then coalesce(paid_at,now()) else null end,
      confirmed_by_member_id=case when target_paid then actor_id else null end,
      updated_at=now()
  where id=result_row.id returning * into result_row;

  if target_paid then
    perform public.create_member_notification(
      target_member_id,'membership_fee_confirmed','이번 달 회비 입금이 확인되었어요',
      target_year::text||'년 '||target_month::text||'월 회비 입금 확인이 완료되었어요.',
      '회비관리','fee_payment',result_row.id,
      jsonb_build_object('year',target_year,'month',target_month,'amount',result_row.amount),
      'membership-fee:'||target_member_id::text||':'||target_year::text||'-'||lpad(target_month::text,2,'0')||':confirmed',actor_id
    );
  end if;
  return result_row;
end;
$function$;

create or replace function public.send_monthly_fee_notification(target_member_id uuid, target_year integer, target_month integer, notification_kind text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor_id uuid;
  payment_row public.fee_payments;
  created_id uuid;
  ntype text;
  ntitle text;
  nmessage text;
begin
  if not public.has_baeruri_permission('fee_manage') then raise exception 'fee management permission required'; end if;
  if notification_kind not in ('due','overdue') then raise exception 'invalid notification kind'; end if;
  actor_id := public.current_member_id();
  payment_row := public.ensure_monthly_fee_payment(target_member_id,target_year,target_month);
  ntype := case when notification_kind='due' then 'membership_fee_due' else 'membership_fee_overdue' end;
  ntitle := case when notification_kind='due' then '이번 달 회비 납부 안내' else '이번 달 회비가 아직 확인되지 않았어요' end;
  nmessage := target_year::text||'년 '||target_month::text||'월 회비 '||to_char(payment_row.amount,'FM999,999,999')||'원을 확인해주세요.';
  created_id := public.create_member_notification(
    target_member_id,ntype,ntitle,nmessage,'회비관리','fee_payment',payment_row.id,
    jsonb_build_object('year',target_year,'month',target_month,'amount',payment_row.amount),
    'membership-fee:'||target_member_id::text||':'||target_year::text||'-'||lpad(target_month::text,2,'0')||':'||notification_kind,actor_id
  );
  return created_id;
end;
$function$;

drop policy if exists fee_settings_operator_insert on public.fee_settings;
drop policy if exists fee_settings_operator_update on public.fee_settings;
drop policy if exists fee_settings_operator_delete on public.fee_settings;

create policy fee_settings_operator_insert
on public.fee_settings for insert to authenticated
with check ((select public.has_baeruri_permission('fee_manage')));

create policy fee_settings_operator_update
on public.fee_settings for update to authenticated
using ((select public.has_baeruri_permission('fee_manage')))
with check ((select public.has_baeruri_permission('fee_manage')));

create policy fee_settings_operator_delete
on public.fee_settings for delete to authenticated
using ((select public.has_baeruri_permission('fee_manage')));

revoke execute on function public.ensure_monthly_fee_payment(uuid, integer, integer) from public;
revoke execute on function public.ensure_monthly_fee_payment(uuid, integer, integer) from anon;
grant execute on function public.ensure_monthly_fee_payment(uuid, integer, integer) to authenticated, service_role;

revoke execute on function public.set_monthly_fee_paid(uuid, integer, integer, boolean) from public;
revoke execute on function public.set_monthly_fee_paid(uuid, integer, integer, boolean) from anon;
grant execute on function public.set_monthly_fee_paid(uuid, integer, integer, boolean) to authenticated, service_role;

revoke execute on function public.send_monthly_fee_notification(uuid, integer, integer, text) from public;
revoke execute on function public.send_monthly_fee_notification(uuid, integer, integer, text) from anon;
grant execute on function public.send_monthly_fee_notification(uuid, integer, integer, text) to authenticated, service_role;

revoke execute on function public.set_guest_fee_paid(uuid, boolean) from public;
revoke execute on function public.set_guest_fee_paid(uuid, boolean) from anon;
grant execute on function public.set_guest_fee_paid(uuid, boolean) to authenticated, service_role;
