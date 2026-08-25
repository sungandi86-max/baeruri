create or replace function public.submit_guest_application(target_meeting_id uuid, application_note text default null)
returns public.guest_applications
language sql
security definer
set search_path = ''
as $$
  select public.submit_guest_waitlist_application(target_meeting_id, application_note);
$$;

revoke all on function public.submit_guest_application(uuid,text) from public;
grant execute on function public.submit_guest_application(uuid,text) to authenticated, service_role;

create or replace function public.set_guest_application_status(target_application_id uuid, target_status text)
returns public.guest_applications
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_application public.guest_applications;
  result_row public.guest_applications;
  actor_id uuid := public.current_member_id();
  normalized_status text;
begin
  if not public.is_baeruri_operator() then
    raise exception 'operator permission required';
  end if;

  normalized_status := case when target_status='approved' then 'selected' else target_status end;
  if normalized_status not in ('waiting','selected','rejected') then
    raise exception 'invalid guest application status';
  end if;

  select * into target_application
  from public.guest_applications
  where id=target_application_id
  for update;

  if target_application.id is null then raise exception 'guest application not found'; end if;

  if normalized_status='selected' then
    perform public.finalize_guest_selection(target_application.meeting_id, array[target_application.id]);
    select * into result_row from public.guest_applications where id=target_application.id;
    return result_row;
  end if;

  update public.guest_applications
  set status=normalized_status,
      decided_at=case when normalized_status='rejected' then now() else null end,
      selected_at=null,
      confirmed_at=null,
      attended_at=null,
      updated_at=now()
  where id=target_application.id
  returning * into result_row;

  delete from public.fee_payments
  where guest_application_id=target_application.id and payment_type='guest';

  if normalized_status='waiting' then
    perform public.create_member_notification(
      target_application.member_id,'guest_application_waiting','게스트 신청이 대기 상태로 변경되었어요',
      '게스트 대기 상태로 변경되었습니다. 선정 결과를 기다려주세요.',
      '게스트모집','guest_application',target_application.id,
      jsonb_build_object('meeting_id',target_application.meeting_id,'status','waiting'),
      'guest-application:'||target_application.id::text||':waiting',actor_id
    );
  else
    perform public.create_member_notification(
      target_application.member_id,'guest_not_selected','이번 정모 게스트 선정이 마감되었습니다',
      '이번 정모 게스트 선정이 마감되었습니다. 다음 정모에서 다시 신청해주세요.',
      '게스트모집','guest_application',target_application.id,
      jsonb_build_object('meeting_id',target_application.meeting_id,'status','rejected'),
      'guest-selection:'||target_application.id::text||':not-selected',actor_id
    );
  end if;

  return result_row;
end;
$$;

create or replace function public.get_meeting_attendance(target_meeting_ids uuid[])
returns table(id uuid, meeting_id uuid, member_id uuid, guest_id uuid, attendance_type text, absence_reason text, checked_in boolean, checked_in_at timestamptz, created_at timestamptz, updated_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_member uuid := public.current_member_id();
  operator_view boolean := public.is_baeruri_operator();
begin
  if not public.is_approved_member() then raise exception 'approved member required'; end if;

  return query
  select rows.id, rows.meeting_id, rows.member_id, rows.guest_id,
    rows.attendance_type, rows.absence_reason, rows.checked_in,
    rows.checked_in_at, rows.created_at, rows.updated_at
  from (
    select a.id,a.meeting_id,a.member_id,a.guest_id,a.attendance_type,
      case when operator_view or a.member_id=current_member then a.absence_reason else null end as absence_reason,
      a.checked_in,a.checked_in_at,a.created_at,a.updated_at
    from public.attendance a
    where a.meeting_id=any(target_meeting_ids)

    union all

    select ga.id,ga.meeting_id,ga.member_id,null::uuid,'attending'::text,null::text,
      false,null::timestamptz,ga.created_at,ga.updated_at
    from public.guest_applications ga
    join public.members m on m.id=ga.member_id
    where ga.meeting_id=any(target_meeting_ids)
      and (
        ga.status in ('approved','attended')
        or (ga.status='selected' and ga.confirmed_at is not null)
      )
      and m.approval_status='approved'
      and m.status='active'
      and m.member_type='guest'
      and not exists (
        select 1 from public.attendance a
        where a.meeting_id=ga.meeting_id and a.member_id=ga.member_id
      )
  ) rows
  order by rows.created_at;
end;
$$;

drop policy if exists fee_payments_select_own_or_operator on public.fee_payments;
create policy fee_payments_select_own_or_permission
on public.fee_payments for select to authenticated
using (
  member_id = public.current_member_id()
  or (payment_type='guest' and public.has_baeruri_permission('guest_payment_manage'))
  or (payment_type <> 'guest' and public.has_baeruri_permission('fee_manage'))
);
