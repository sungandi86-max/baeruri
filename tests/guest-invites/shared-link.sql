\set ON_ERROR_STOP on
-- Runs only against network-isolated synthetic PostgreSQL 17 fixture.
create schema if not exists qa_shared;
create function qa_shared.ok(p boolean, label text) returns void language plpgsql as $$
begin
 if p is distinct from true then raise exception 'FAIL: %',label; end if;
 raise notice 'PASS: %',label;
end $$;
create function qa_shared.reject(statement text,state text,label text) returns void language plpgsql as $$
begin
 begin execute statement;
 exception when others then
  if SQLSTATE=state then raise notice 'PASS: %',label; return; end if;
  raise exception 'FAIL % unexpected state %',label,SQLSTATE;
 end;
 raise exception 'FAIL % accepted',label;
end $$;
grant usage on schema qa_shared to anon,authenticated;
grant execute on all functions in schema qa_shared to anon,authenticated;
insert into auth.users(id)
select ('30000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid from generate_series(1,7) i;
insert into auth.identities(user_id,provider)
select id,'kakao' from auth.users;
insert into public.members(id,auth_user_id,name,member_type,role,approval_status,status,attendance_manage,guest_payment_manage)
values
('20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','운영자','non_sponsor','operator','approved','active',true,true),
('20000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002','대표운영자','non_sponsor','representative_operator','approved','active',false,false),
('20000000-0000-4000-8000-000000000003','30000000-0000-4000-8000-000000000003','일반회원','non_sponsor','member','approved','active',false,false);
insert into public.saturday_meetings(id,meeting_date,title,start_time,end_time,capacity,court_count,status)
values
('10000000-0000-4000-8000-000000000001',(now() at time zone 'Asia/Seoul')::date+2,'공유 링크 정모','15:00','18:00',20,2,'open'),
('10000000-0000-4000-8000-000000000002',(now() at time zone 'Asia/Seoul')::date+3,'다른 정모','15:00','18:00',20,2,'open');
set session authorization authenticator;
set role authenticated;
set request.headers='{"x-client-info":"baeruri-web/meeting-v2-20261107"}';
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000001","role":"authenticated"}',false) is not null as ignored \gset
select public.create_meeting_guest_invite('10000000-0000-4000-8000-000000000001') as result \gset
select (:'result'::jsonb->>'token') as token,(:'result'::jsonb->>'id') as invite_id \gset
select public.create_meeting_guest_invite('10000000-0000-4000-8000-000000000001') as second \gset
select qa_shared.ok(:'token'=(:'second'::jsonb->>'token'),'same operator issuing twice gets same link');
select qa_shared.ok(:'invite_id'=(:'second'::jsonb->>'id'),'same operator does not create another invite');
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000002","role":"authenticated"}',false) is not null as ignored \gset
select qa_shared.ok((public.list_meeting_guest_invites('10000000-0000-4000-8000-000000000001')->0->>'token')=:'token','representative operator sees identical shared link');
select qa_shared.ok(jsonb_array_length(public.list_meeting_guest_invites('10000000-0000-4000-8000-000000000001'))=1,'one active link for meeting');
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000003","role":"authenticated"}',false) is not null as ignored \gset
select qa_shared.reject($$select public.create_meeting_guest_invite('10000000-0000-4000-8000-000000000001')$$,'42501','ordinary member cannot issue link');
reset role; set role anon;
select qa_shared.ok(public.preview_meeting_guest_invite(:'token')->>'title'='공유 링크 정모','anonymous preview allowed');
reset role; set role authenticated;
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000004","role":"authenticated"}',false) is not null as ignored \gset
select public.submit_meeting_guest_invite(:'token','게스트사','female','C','30대');
select public.submit_meeting_guest_invite(:'token','바꾸면실패','female','A','40대');
select qa_shared.ok(public.get_meeting_guest_invite_status(:'token')->>'name'='게스트사','guest A retry idempotent');
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000005","role":"authenticated"}',false) is not null as ignored \gset
select qa_shared.ok(public.get_meeting_guest_invite_status(:'token') is null,'guest B cannot see guest A application');
select public.submit_meeting_guest_invite(:'token','게스트오','male','D','40대');
select qa_shared.ok(public.get_meeting_guest_invite_status(:'token')->>'name'='게스트오','guest B applies using same link');
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000006","role":"authenticated"}',false) is not null as ignored \gset
select public.submit_meeting_guest_invite(:'token','게스트육','female','D','20대');
select qa_shared.ok(public.get_meeting_guest_invite_status(:'token')->>'name'='게스트육','guest C applies using same link');
reset role; reset session authorization;
select qa_shared.ok((select count(*)=3 from public.meeting_guest_admissions where meeting_id='10000000-0000-4000-8000-000000000001'),'three admissions share one invite');
select qa_shared.ok((select count(distinct auth_user_id)=3 from public.meeting_guest_admissions where invite_id=:'invite_id'::uuid),'each Kakao account remains separate');
select qa_shared.ok((select count(*)=3 from public.guest_applications where meeting_id='10000000-0000-4000-8000-000000000001'),'three independent applications');
select qa_shared.ok((select count(*)=1 from public.meeting_guest_invites where meeting_id='10000000-0000-4000-8000-000000000001' and revoked_at is null),'unique active link maintained');
set session authorization authenticator; set role authenticated;
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000002","role":"authenticated"}',false) is not null as ignored \gset
select public.create_meeting_guest_invite('10000000-0000-4000-8000-000000000001',:'invite_id'::uuid) as replacement \gset
select (:'replacement'::jsonb->>'token') as new_token,(:'replacement'::jsonb->>'id') as new_invite_id \gset
select qa_shared.ok(:'new_token'<>:'token','reissue rotates shared token');
select qa_shared.reject(format('select public.preview_meeting_guest_invite(%L)',:'token'),'42501','old link revoked');
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000004","role":"authenticated"}',false) is not null as ignored \gset
select qa_shared.ok(public.get_meeting_guest_invite_status(:'new_token')->>'name'='게스트사','guest A admission survives rotation');
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000005","role":"authenticated"}',false) is not null as ignored \gset
select qa_shared.ok(public.get_meeting_guest_invite_status(:'new_token')->>'name'='게스트오','guest B admission survives rotation');
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000006","role":"authenticated"}',false) is not null as ignored \gset
select qa_shared.ok(public.get_meeting_guest_invite_status(:'new_token')->>'name'='게스트육','guest C admission survives rotation');
reset role;reset session authorization;
select qa_shared.ok((select count(*)=3 from public.meeting_guest_admissions where invite_id=:'new_invite_id'::uuid),'all admission IDs safely reassociated');
select qa_shared.ok((select revoked_by='20000000-0000-4000-8000-000000000002' and revoked_at is not null from public.meeting_guest_invites where id=:'invite_id'::uuid),'reissue audit records representative operator');
set session authorization authenticator;set role authenticated;
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000001","role":"authenticated"}',false) is not null as ignored \gset
select public.revoke_meeting_guest_invite(:'new_invite_id'::uuid);
select qa_shared.reject(format('select public.preview_meeting_guest_invite(%L)',:'new_token'),'42501','revoked new link inaccessible');
reset role;reset session authorization;
select qa_shared.ok((select count(*)=3 from public.meeting_guest_admissions),'revoke does not destroy existing applications');
