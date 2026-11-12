\set ON_ERROR_STOP on

-- Runtime contract for the operator-only partner API. This fixture uses only
-- synthetic Gate C identities and runs inside the owned disposable database.
select set_config('request.jwt.claim.sub','30000000-0000-0000-0000-000000000001',false);

do $preflight$
begin
  if to_regprocedure('public.manage_meeting_partner_request(uuid,uuid,uuid,bigint)') is null
    or to_regprocedure('public.get_operator_meeting_partner_context(uuid)') is null
    or to_regclass('public.meeting_partner_request_audit') is null
  then raise exception 'OPERATOR_PARTNER_PREFLIGHT_FAILED'; end if;
  if has_table_privilege('authenticated','public.meeting_partner_request_audit','SELECT')
    or has_table_privilege('authenticated','public.meeting_partner_request_audit','INSERT')
    or has_table_privilege('authenticated','public.meeting_partner_request_audit','UPDATE')
    or has_table_privilege('authenticated','public.meeting_partner_request_audit','DELETE')
  then raise exception 'OPERATOR_PARTNER_AUDIT_ACL_FAILED'; end if;
end;
$preflight$;

delete from public.meeting_partner_requests where meeting_id='10000000-0000-0000-0000-000000000001';
delete from public.meeting_partner_request_audit where meeting_id='10000000-0000-0000-0000-000000000001';
update public.saturday_meetings
set meeting_date=(now() at time zone 'Asia/Seoul')::date,status='open'
where id='10000000-0000-0000-0000-000000000001';
update public.attendance set attendance_type='attending'
where meeting_id='10000000-0000-0000-0000-000000000001'
  and member_id in (
    '20000000-0000-0000-0000-000000000001',
    '20000000-0000-0000-0000-000000000002',
    '20000000-0000-0000-0000-000000000003',
    '20000000-0000-0000-0000-000000000004'
  );

do $happy$
declare row_value public.meeting_partner_requests; audit_count bigint; court_count bigint;
begin
  select count(*) into court_count from public.court_matches;
  row_value := public.manage_meeting_partner_request(
    '10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',
    '20000000-0000-0000-0000-000000000002',0);
  if row_value.request_version<>1 or row_value.partner_id<>'20000000-0000-0000-0000-000000000002' then
    raise exception 'OPERATOR_PARTNER_CREATE_FAILED';
  end if;
  row_value := public.manage_meeting_partner_request(
    '10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',
    '20000000-0000-0000-0000-000000000003',1);
  if row_value.request_version<>2 or row_value.partner_id<>'20000000-0000-0000-0000-000000000003' then
    raise exception 'OPERATOR_PARTNER_CHANGE_FAILED';
  end if;
  row_value := public.manage_meeting_partner_request(
    '10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',null,2);
  if row_value.request_version<>3 or row_value.partner_id is not null then
    raise exception 'OPERATOR_PARTNER_CANCEL_FAILED';
  end if;
  select count(*) into audit_count from public.meeting_partner_request_audit
  where meeting_id='10000000-0000-0000-0000-000000000001';
  if audit_count<>3 then raise exception 'OPERATOR_PARTNER_AUDIT_COUNT_FAILED'; end if;

  row_value := public.manage_meeting_partner_request(
    '10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',null,3);
  if row_value.request_version<>3 then raise exception 'OPERATOR_PARTNER_NOOP_VERSION_FAILED'; end if;
  if (select count(*) from public.meeting_partner_request_audit
      where meeting_id='10000000-0000-0000-0000-000000000001')<>audit_count then
    raise exception 'OPERATOR_PARTNER_NOOP_AUDIT_FAILED';
  end if;

  row_value := public.manage_meeting_partner_request(
    '10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000004',null,0);
  if row_value is not null or exists(
    select 1 from public.meeting_partner_requests
    where meeting_id='10000000-0000-0000-0000-000000000001'
      and requester_id='20000000-0000-0000-0000-000000000004') then
    raise exception 'OPERATOR_PARTNER_EMPTY_CANCEL_FAILED';
  end if;
  if (select count(*) from public.court_matches)<>court_count then
    raise exception 'OPERATOR_PARTNER_CHANGED_COURTS';
  end if;
end;
$happy$;

do $negative$
declare audit_count bigint;
begin
  select count(*) into audit_count from public.meeting_partner_request_audit;
  begin
    perform public.manage_meeting_partner_request(
      '10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',
      '20000000-0000-0000-0000-000000000002',2);
    raise exception 'STALE_VERSION_ACCEPTED';
  exception when others then
    if sqlerrm not like '%PARTNER_VERSION_CONFLICT%' then raise; end if;
  end;
  begin
    perform public.manage_meeting_partner_request(
      '10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002',
      '20000000-0000-0000-0000-000000000002',0);
    raise exception 'SELF_PAIR_ACCEPTED';
  exception when others then
    if sqlerrm not like '%PARTNER_SELF_REJECTED%' then raise; end if;
  end;
  if (select count(*) from public.meeting_partner_request_audit)<>audit_count then
    raise exception 'OPERATOR_PARTNER_FAILED_WRITE_AUDITED';
  end if;
end;
$negative$;

update public.attendance set attendance_type='waiting'
where meeting_id='10000000-0000-0000-0000-000000000001'
  and member_id in (
    '20000000-0000-0000-0000-000000000002',
    '20000000-0000-0000-0000-000000000004'
  );
select public.manage_meeting_partner_request(
  '10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000004',
  '20000000-0000-0000-0000-000000000002',0);

update public.attendance set attendance_type='cancelled'
where meeting_id='10000000-0000-0000-0000-000000000001'
  and member_id='20000000-0000-0000-0000-000000000003';
update public.attendance set attendance_type='absent'
where meeting_id='10000000-0000-0000-0000-000000000001'
  and member_id='20000000-0000-0000-0000-000000000005';
do $ineligible$
begin
  begin
    perform public.manage_meeting_partner_request(
      '10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000003',null,0);
    raise exception 'CANCELLED_REQUESTER_ACCEPTED';
  exception when others then
    if sqlerrm not like '%PARTNER_REQUESTER_NOT_PARTICIPATING%' then raise; end if;
  end;
  begin
    perform public.manage_meeting_partner_request(
      '10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',
      '20000000-0000-0000-0000-000000000003',3);
    raise exception 'CANCELLED_PARTNER_ACCEPTED';
  exception when others then
    if sqlerrm not like '%PARTNER_NOT_PARTICIPATING%' then raise; end if;
  end;
  begin
    perform public.manage_meeting_partner_request(
      '10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000005',null,0);
    raise exception 'ABSENT_REQUESTER_ACCEPTED';
  exception when others then
    if sqlerrm not like '%PARTNER_REQUESTER_NOT_PARTICIPATING%' then raise; end if;
  end;
  begin
    perform public.manage_meeting_partner_request(
      '10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',
      '20000000-0000-0000-0000-000000000099',3);
    raise exception 'INVALID_PARTNER_ACCEPTED';
  exception when others then
    if sqlerrm not like '%PARTNER_NOT_PARTICIPATING%' then raise; end if;
  end;
end;
$ineligible$;

insert into public.members(id,name,level,status,member_type,approval_status,role)
values
  ('20000000-0000-0000-0000-000000000021','합성 미확정 게스트','D','active','guest','approved','member'),
  ('20000000-0000-0000-0000-000000000022','합성 확정 게스트','D','active','guest','approved','member'),
  ('20000000-0000-0000-0000-000000000023','합성 승인 게스트','D','active','guest','approved','member'),
  ('20000000-0000-0000-0000-000000000024','합성 참석 게스트','D','active','guest','approved','member'),
  ('20000000-0000-0000-0000-000000000025','합성 무관 게스트','D','active','guest','approved','member')
on conflict(id) do update set status='active',member_type='guest',approval_status='approved';
insert into public.guest_applications(id,meeting_id,member_id,status,confirmed_at,note)
values
  ('40000000-0000-0000-0000-000000000021','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000021','selected',null,'합성 미확정 메모'),
  ('40000000-0000-0000-0000-000000000022','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000022','selected',now(),'합성 확정 메모'),
  ('40000000-0000-0000-0000-000000000023','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000023','approved',null,'합성 승인 메모'),
  ('40000000-0000-0000-0000-000000000024','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000024','attended',null,'합성 참석 메모')
on conflict(id) do update set status=excluded.status,confirmed_at=excluded.confirmed_at,note=excluded.note;

do $guests$
declare context_value jsonb;
begin
  begin
    perform public.manage_meeting_partner_request(
      '10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000004',
      '20000000-0000-0000-0000-000000000021',1);
    raise exception 'UNCONFIRMED_GUEST_ACCEPTED';
  exception when others then
    if sqlerrm not like '%PARTNER_NOT_PARTICIPATING%' then raise; end if;
  end;
  perform public.manage_meeting_partner_request(
    '10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000004',
    '20000000-0000-0000-0000-000000000022',1);
  perform public.manage_meeting_partner_request(
    '10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000022',
    '20000000-0000-0000-0000-000000000001',0);
  perform public.manage_meeting_partner_request(
    '10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000023',
    '20000000-0000-0000-0000-000000000024',0);
  begin
    perform public.manage_meeting_partner_request(
      '10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000004',
      '20000000-0000-0000-0000-000000000025',2);
    raise exception 'UNRELATED_GUEST_ACCEPTED';
  exception when others then
    if sqlerrm not like '%PARTNER_NOT_PARTICIPATING%' then raise; end if;
  end;
  context_value := public.get_operator_meeting_partner_context('10000000-0000-0000-0000-000000000001');
  if context_value::text not like '%합성 확정 메모%'
    or context_value::text like '%합성 미확정 메모%'
  then raise exception 'OPERATOR_GUEST_CONTEXT_FAILED'; end if;
end;
$guests$;

select set_config('request.jwt.claim.sub','30000000-0000-0000-0000-000000000002',false);
do $permission$
begin
  begin
    perform public.get_operator_meeting_partner_context('10000000-0000-0000-0000-000000000001');
    raise exception 'NON_OPERATOR_CONTEXT_ACCEPTED';
  exception when others then
    if sqlerrm not like '%PARTNER_OPERATOR_REQUIRED%' then raise; end if;
  end;
  begin
    perform public.manage_meeting_partner_request(
      '10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',null,3);
    raise exception 'NON_OPERATOR_WRITE_ACCEPTED';
  exception when others then
    if sqlerrm not like '%PARTNER_OPERATOR_REQUIRED%' then raise; end if;
  end;
end;
$permission$;

-- Audit history follows the existing partner/attendance child-row lifecycle and
-- must never prevent an authorized physical meeting or member deletion.
insert into public.meeting_partner_request_audit(
  id,meeting_id,requester_id,old_partner_id,new_partner_id,
  old_request_version,new_request_version,operator_member_id,action
) values (
  '50000000-0000-0000-0000-000000000025',
  '10000000-0000-0000-0000-000000000001',
  '20000000-0000-0000-0000-000000000025',null,
  '20000000-0000-0000-0000-000000000001',0,1,
  '20000000-0000-0000-0000-000000000001','set'
);
delete from public.members where id='20000000-0000-0000-0000-000000000025';
do $member_delete$
begin
  if not exists(
    select 1 from public.meeting_partner_request_audit
    where id='50000000-0000-0000-0000-000000000025'
      and requester_id='20000000-0000-0000-0000-000000000025'
      and operator_member_id='20000000-0000-0000-0000-000000000001'
  ) then
    raise exception 'OPERATOR_AUDIT_MEMBER_HISTORY_LOST';
  end if;
end;
$member_delete$;

insert into public.saturday_meetings(id,status,court_count)
values ('10000000-0000-0000-0000-000000000099','open',1);
insert into public.meeting_partner_request_audit(
  id,meeting_id,requester_id,old_partner_id,new_partner_id,
  old_request_version,new_request_version,operator_member_id,action
) values (
  '50000000-0000-0000-0000-000000000099',
  '10000000-0000-0000-0000-000000000099',
  '20000000-0000-0000-0000-000000000001',null,
  '20000000-0000-0000-0000-000000000002',0,1,
  '20000000-0000-0000-0000-000000000001','set'
);
delete from public.saturday_meetings where id='10000000-0000-0000-0000-000000000099';
do $meeting_delete$
begin
  if not exists(
    select 1 from public.meeting_partner_request_audit
    where id='50000000-0000-0000-0000-000000000099'
      and meeting_id='10000000-0000-0000-0000-000000000099'
      and requester_id='20000000-0000-0000-0000-000000000001'
      and operator_member_id='20000000-0000-0000-0000-000000000001'
  ) then
    raise exception 'OPERATOR_AUDIT_MEETING_HISTORY_LOST';
  end if;
end;
$meeting_delete$;

do $realtime_publication$
begin
  if (select count(*) from pg_catalog.pg_publication_tables
      where pubname='supabase_realtime' and schemaname='public'
        and tablename='members') <> 1
    or exists(select 1 from pg_catalog.pg_publication_tables
      where pubname='supabase_realtime' and schemaname='public'
        and tablename='guest_applications') then
    raise exception 'OPERATOR_PARTNER_REALTIME_PUBLICATION_FAILED';
  end if;
  if (select count(*) from pg_catalog.pg_publication_tables
      where pubname='supabase_realtime' and schemaname='public'
        and tablename in ('attendance','court_matches','meeting_partner_requests')) <> 3 then
    raise exception 'OPERATOR_PARTNER_EXISTING_PUBLICATION_CHANGED';
  end if;
end;
$realtime_publication$;

select json_build_object(
  'operatorPartnerRuntime','PASS',
  'auditRows',(select count(*) from public.meeting_partner_request_audit),
  'courtRowsUnchanged',true,
  'memberSelfRpc',to_regprocedure('public.set_meeting_partner_request(uuid,uuid,bigint)') is not null
);
