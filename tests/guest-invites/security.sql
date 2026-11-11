\set ON_ERROR_STOP on
create schema qa;
create function qa.ok(p boolean,label text) returns void language plpgsql as $$begin if p is distinct from true then raise exception 'FAIL: %',label;end if;raise notice 'PASS: %',label;end$$;
create function qa.reject(statement text,state text,label text) returns void language plpgsql as $$begin
 begin execute statement;exception when others then if SQLSTATE=state then raise notice 'PASS: %',label;return;end if;raise exception 'FAIL: % unexpected state %',label,SQLSTATE;end;
 raise exception 'FAIL: % accepted',label;end$$;
create function qa.empty(statement text,label text) returns void language plpgsql as $$declare n bigint;begin
 begin execute statement into n;exception when insufficient_privilege then raise notice 'PASS: %',label;return;end;
 perform qa.ok(n=0,label);end$$;
grant usage on schema qa to anon,authenticated;
grant execute on all functions in schema qa to anon,authenticated;
insert into auth.users(id) select ('30000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid from generate_series(1,10)i;
insert into auth.identities(user_id,provider) select id,'kakao' from auth.users where id<>'30000000-0000-4000-8000-000000000010';
insert into public.members(id,auth_user_id,name,member_type,role,approval_status,status,attendance_manage,guest_payment_manage)
select ('20000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,('30000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'합성회원'||i,'non_sponsor',case when i=1 then 'operator' when i=5 then 'representative_operator' else 'member' end,'approved','active',i=1,i=1 from generate_series(1,5)i;
insert into public.saturday_meetings(id,meeting_date,title,start_time,end_time,capacity,court_count,status) values
('10000000-0000-4000-8000-000000000001',(now() at time zone 'Asia/Seoul')::date+1,'합성 초대 정모','15:00','18:00',4,2,'open'),
('10000000-0000-4000-8000-000000000002',(now() at time zone 'Asia/Seoul')::date+2,'다른 합성 정모','15:00','18:00',4,2,'open');
set session authorization authenticator;
set role authenticated;
set request.headers='{"x-client-info":"baeruri-web/meeting-v2-20261107"}';
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000001","role":"authenticated"}',false) is not null as ignored \gset
select public.create_meeting_guest_invite('10000000-0000-4000-8000-000000000001') as invite \gset
select (:'invite'::jsonb->>'token') as token,(:'invite'::jsonb->>'id') as invite_id \gset
select public.create_meeting_guest_invite('10000000-0000-4000-8000-000000000002') as other \gset
select (:'other'::jsonb->>'token') as other_token \gset
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000005","role":"authenticated"}',false) is not null as ignored \gset
select public.create_meeting_guest_invite('10000000-0000-4000-8000-000000000001') as representative_invite \gset
select qa.ok(jsonb_array_length(public.list_meeting_guest_invites('10000000-0000-4000-8000-000000000001'))>=2,'representative operator has the same invite management access without a separate flag');
select public.revoke_meeting_guest_invite((:'representative_invite'::jsonb->>'id')::uuid);
select qa.ok((select revoked_at is not null and revoked_by='20000000-0000-4000-8000-000000000005' from public.meeting_guest_invites where id=(:'representative_invite'::jsonb->>'id')::uuid),'invite revocation records actor and timestamp without copying profile data');
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000002","role":"authenticated"}',false) is not null as ignored \gset
select qa.reject($$select public.create_meeting_guest_invite('10000000-0000-4000-8000-000000000001')$$,'42501','ordinary member cannot manage guest invites');
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000001","role":"authenticated"}',false) is not null as ignored \gset
reset role;set role anon;
select qa.ok(public.preview_meeting_guest_invite(:'token')->>'title'='합성 초대 정모','anonymous minimal preview');
select qa.ok((select count(*) from public.saturday_meetings)=0,'anonymous full meeting listing blocked');
select qa.reject($$select public.submit_meeting_guest_invite('bad','합성게스트','female','D','30대')$$,'42501','anonymous submit blocked');
select qa.reject($$select public.preview_meeting_guest_invite('bad')$$,'42501','invalid token blocked');
reset role;set role authenticated;
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000010","role":"authenticated"}',false) is not null as ignored \gset
select qa.reject(format('select public.submit_meeting_guest_invite(%L,''합성게스트'',''female'',''D'',''30대'')',:'token'),'42501','non Kakao identity blocked');
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000006","role":"authenticated","user_metadata":{"role":"operator","attendance_manage":true}}',false) is not null as ignored \gset
select qa.reject($$select public.create_meeting_guest_invite('10000000-0000-4000-8000-000000000001')$$,'42501','forged metadata operator blocked');
select qa.reject(format('select public.submit_meeting_guest_invite(%L,null,null,null,null)',:'token'),'22023','invalid profile atomic rejection');
select public.submit_meeting_guest_invite(:'token','합성게스트','female','D','30대');
select public.submit_meeting_guest_invite(:'token','변경되면안됨','male','A','40대');
select qa.ok(public.get_meeting_guest_invite_status(:'token')->>'name'='합성게스트','idempotent retry profile unchanged');
select qa.ok(public.get_meeting_guest_invite_status(:'other_token') is null,'other token grants no admission automatically');
select qa.ok(public.is_meeting_invite_guest(),'scoped identity persists independently of JWT metadata');
select qa.ok(not public.is_approved_member() and public.current_member_id() is null and not public.has_baeruri_permission('attendance_manage'),'projection confers no membership');
select qa.empty('select count(*) from public.members','member directory direct access blocked');
select qa.empty('select count(*) from public.saturday_meetings','all meeting listing blocked');
select qa.empty('select count(*) from public.attendance','attendance directory blocked');
select qa.empty('select count(*) from public.court_matches','court table blocked');
select qa.empty('select count(*) from public.fee_payments','fees table blocked');
select qa.reject('select * from public.meeting_guest_invites','42501','invite hashes inaccessible');
select qa.reject('select * from public.meeting_guest_admissions','42501','admission identities inaccessible');
select qa.reject('select * from public.get_member_directory()','P0001','member directory RPC blocked');
select qa.reject($$select * from public.get_guest_applications('10000000-0000-4000-8000-000000000002')$$,'P0001','other meeting applications RPC blocked');
select qa.reject($$select public.normalize_court_wait_queue('10000000-0000-4000-8000-000000000002')$$,'42501','internal queue RPC inaccessible');
select qa.reject($$select public.resolve_guest_fee('10000000-0000-4000-8000-000000000002')$$,'42501','internal fee RPC inaccessible');
select qa.reject($$select public.manage_member_attendance('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','attending',true)$$,'P0001','admin attendance RPC blocked');
select qa.reject($$insert into public.members(auth_user_id,name) values ('30000000-0000-4000-8000-000000000006','자기승격')$$,'42501','direct member insertion blocked');
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000007","role":"authenticated"}',false) is not null as ignored \gset
select qa.reject(format('select public.get_meeting_guest_invite_status(%L)',:'token'),'42501','another authenticated user cannot use consumed token');
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000002","role":"authenticated"}',false) is not null as ignored \gset
select qa.reject(format('select public.submit_meeting_guest_invite(%L,''회원'',''female'',''D'',''30대'')',:'other_token'),'42501','approved member must retain original app flow');
reset role; reset session authorization;
select qa.ok((select count(*)=1 from public.meeting_guest_admissions),'exactly one admission');
select member_id as guest_member from public.meeting_guest_admissions where auth_user_id='30000000-0000-4000-8000-000000000006' \gset
select id as application_id from public.guest_applications where member_id=:'guest_member' \gset
select qa.ok((select auth_user_id is null and guest_meeting_id='10000000-0000-4000-8000-000000000001' and birth_year is null from public.members where id=:'guest_member'),'FK projection has no Auth link or fabricated DOB');
select qa.reject(format('insert into public.attendance(meeting_id,member_id) values (''10000000-0000-4000-8000-000000000002'',%L)',:'guest_member'),'23514','projection cannot attend other meeting');
-- Capacity includes formal members and selected-but-unpaid guests via existing RPCs.
insert into public.attendance(meeting_id,member_id,attendance_type) select '10000000-0000-4000-8000-000000000001',id,'attending' from public.members where auth_user_id in (select id from auth.users limit 5) limit 4;
set session authorization authenticator;set role authenticated;
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000001","role":"authenticated"}',false) is not null as ignored \gset
select qa.reject(format('select public.finalize_guest_selection(''10000000-0000-4000-8000-000000000001'',array[%L::uuid])',:'application_id'),'P0001','capacity cannot overbook');
reset role;reset session authorization;
update public.attendance set attendance_type='cancelled' where member_id='20000000-0000-4000-8000-000000000004';
set session authorization authenticator;set role authenticated;
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000001","role":"authenticated"}',false) is not null as ignored \gset
select public.finalize_guest_selection('10000000-0000-4000-8000-000000000001',array[:'application_id'::uuid]) is not null as ignored \gset
select qa.reject(format('select public.manage_member_attendance(''10000000-0000-4000-8000-000000000001'',%L,''attending'',true)',:'guest_member'),'P0001','unpaid guest cannot check in');
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000005","role":"authenticated"}',false) is not null as ignored \gset
select qa.ok((public.submit_member_attendance('10000000-0000-4000-8000-000000000001','attending',null)).attendance_type='waiting','selected unpaid guest reserves capacity against formal applicant');
select qa.ok((select count(*) from public.get_member_directory() where id=:'guest_member')=0,'ordinary directory excludes scoped guest profile');
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000001","role":"authenticated"}',false) is not null as ignored \gset
select public.set_guest_fee_paid(:'application_id',true) is not null as ignored \gset
select public.manage_member_attendance('10000000-0000-4000-8000-000000000001',:'guest_member','attending',true) is not null as ignored \gset
reset role;reset session authorization;
select qa.ok((select confirmed_at is not null from public.guest_applications where id=:'application_id'),'existing payment confirmation persisted');
-- Move synthetic meeting to today solely to exercise existing on-site court engine.
update public.saturday_meetings set meeting_date=(now() at time zone 'Asia/Seoul')::date,start_time='00:00',end_time='23:59:59' where id='10000000-0000-4000-8000-000000000001';
set session authorization authenticator;set role authenticated;
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000001","role":"authenticated"}',false) is not null as ignored \gset
select count(public.manage_member_attendance('10000000-0000-4000-8000-000000000001',('20000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'attending',true)) as ignored from generate_series(1,3)i \gset
select (public.mutate_court_match('create','10000000-0000-4000-8000-000000000001',null,null,null,1,array[:'guest_member'::uuid,'20000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000003']::uuid[],null)).id as match_id \gset
select qa.ok((select status='playing' from public.court_matches where id=:'match_id'),'existing create starts a playing court atomically');
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000006","role":"authenticated"}',false) is not null as ignored \gset
select qa.ok(jsonb_array_length(public.get_meeting_guest_invite_status(:'token')->'matches')=1,'own active court returned through restricted RPC');
select qa.ok(not (public.get_meeting_guest_invite_status(:'token')::text like '%auth_user_id%'),'court payload excludes auth identifiers');
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000001","role":"authenticated"}',false) is not null as ignored \gset
select public.mutate_court_match('finish','10000000-0000-4000-8000-000000000001',:'match_id',0,null,null,null,'team_a') is not null as ignored \gset
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000006","role":"authenticated"}',false) is not null as ignored \gset
select qa.ok(jsonb_array_length(public.get_meeting_guest_invite_status(:'token')->'matches')=0,'past court history not exposed');
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000001","role":"authenticated"}',false) is not null as ignored \gset
select (public.manage_court_manual_plan('create','10000000-0000-4000-8000-000000000001',array[:'guest_member'::uuid,'20000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000003']::uuid[])).id as plan_id \gset
select public.manage_court_manual_plan('start','10000000-0000-4000-8000-000000000001',null,:'plan_id',1) is not null as ignored \gset
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000006","role":"authenticated"}',false) is not null as ignored \gset
select qa.ok(jsonb_array_length(public.get_meeting_guest_invite_status(:'token')->'matches')=1,'existing manual plan start includes confirmed guest');
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000001","role":"authenticated"}',false) is not null as ignored \gset
select public.revoke_meeting_guest_invite(:'invite_id');
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000006","role":"authenticated"}',false) is not null as ignored \gset
select qa.reject(format('select public.get_meeting_guest_invite_status(%L)',:'token'),'42501','revoked access denied with unchanged JWT');
select qa.ok(public.is_meeting_invite_guest(),'revocation never turns guest into signup member');
reset role;reset session authorization;
select qa.ok((select count(*)=1 from public.guest_applications where member_id=:'guest_member'),'records retained after revoke');
select qa.ok((select role='member' and member_type='non_sponsor' from public.members where id='20000000-0000-4000-8000-000000000002'),'formal member role and type preserved');
set session authorization authenticator;set role authenticated;
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000001","role":"authenticated"}',false) is not null as ignored \gset
select public.create_meeting_guest_invite('10000000-0000-4000-8000-000000000001',:'invite_id') as renewed \gset
select (:'renewed'::jsonb->>'token') as renewed_token \gset
select qa.reject(format('select public.create_meeting_guest_invite(''10000000-0000-4000-8000-000000000001'',%L)',:'invite_id'),'P0001','stale reissue cannot create a disconnected token');
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000006","role":"authenticated"}',false) is not null as ignored \gset
select qa.ok(public.get_meeting_guest_invite_status(:'renewed_token')->>'name'='합성게스트','reissue restores only the original guest admission');
reset role;reset session authorization;
update public.meeting_guest_invites set expires_at=now()-interval '1 second' where id=(:'renewed'::jsonb->>'id')::uuid;
set session authorization authenticator;set role authenticated;
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000006","role":"authenticated"}',false) is not null as ignored \gset
select qa.reject(format('select public.get_meeting_guest_invite_status(%L)',:'renewed_token'),'42501','expired access denied with unchanged JWT');
reset role;reset session authorization;
set session authorization authenticator;set role authenticated;
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000001","role":"authenticated"}',false) is not null as ignored \gset
select public.create_meeting_guest_invite('10000000-0000-4000-8000-000000000002') as cancel_invite \gset
select (:'cancel_invite'::jsonb->>'token') as cancel_token \gset
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000009","role":"authenticated"}',false) is not null as ignored \gset
select public.submit_meeting_guest_invite(:'cancel_token','합성취소게스트','female','D','40대');
select public.cancel_meeting_guest_invite_application(:'cancel_token');
select qa.ok(public.get_meeting_guest_invite_status(:'cancel_token')->>'status'='cancelled','pending cancellation retains application without a fee');
reset role;reset session authorization;
update public.saturday_meetings set status='cancelled'  where id='10000000-0000-4000-8000-000000000002';
set session authorization authenticator;set role anon;
select qa.reject(format('select public.preview_meeting_guest_invite(%L)',:'other_token'),'42501','cancelled meeting invalidates invitation');
reset role;reset session authorization;
select 'SECURITY_AND_LIFECYCLE_PASS';
