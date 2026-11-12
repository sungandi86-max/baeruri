\set ON_ERROR_STOP on
-- Synthetic identities only; intended for locally isolated PG17 initialized with
-- tests/guest-invites/run.py --schema-only.
create schema qa_guest_partner;
create function qa_guest_partner.ok(p boolean,label text) returns void language plpgsql as $$
begin
 if p is distinct from true then raise exception 'FAIL %',label; end if;
 raise notice 'PASS %',label;
end $$;
create function qa_guest_partner.reject(stmt text, label text) returns void language plpgsql as $$
declare passed boolean := false;
begin
 begin execute stmt; exception when others then passed := true; end;
 if not passed then raise exception 'FAIL unexpectedly permitted: %',label; end if;
 raise notice 'PASS %',label;
end $$;
grant usage on schema qa_guest_partner to authenticated,anon;
grant execute on all functions in schema qa_guest_partner to authenticated,anon;
-- One operator, two regular members, two invite guests, one unrelated user
insert into auth.users(id)
select ('50000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid from generate_series(1,6) i;
insert into auth.identities(user_id,provider)
select id,'kakao' from auth.users where id::text like '50000000-%';
insert into public.members(id,auth_user_id,name,member_type,role,approval_status,status,attendance_manage)
values
('60000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','운영자','non_sponsor','operator','approved','active',true),
('60000000-0000-4000-8000-000000000002','50000000-0000-4000-8000-000000000002','요청회원','non_sponsor','member','approved','active',false),
('60000000-0000-4000-8000-000000000003','50000000-0000-4000-8000-000000000003','다른회원','non_sponsor','member','approved','active',false);
insert into public.saturday_meetings(id,meeting_date,title,start_time,end_time,capacity,court_count,status) values
('70000000-0000-4000-8000-000000000001',(now() at time zone 'Asia/Seoul')::date+2,'파트너 QA','15:00','18:00',20,2,'open'),
('70000000-0000-4000-8000-000000000002',(now() at time zone 'Asia/Seoul')::date+3,'다른 QA 정모','15:00','18:00',20,2,'open');
insert into public.attendance(meeting_id,member_id,attendance_type) values
('70000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002','attending'),
('70000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000003','waiting');
set session authorization authenticator;
set role authenticated;
set request.headers='{"x-client-info":"baeruri-web/meeting-v2-20261107"}';
select set_config('request.jwt.claims','{"sub":"50000000-0000-4000-8000-000000000002","role":"authenticated"}',false) is not null as ignored \gset
select qa_guest_partner.ok(jsonb_array_length(public.get_meeting_guest_partner_intents('70000000-0000-4000-8000-000000000001'))=0,'no pending intents initially');
select public.set_meeting_guest_partner_intent('70000000-0000-4000-8000-000000000001','  김게스트  ',0) as pending \gset
select qa_guest_partner.ok((:'pending'::jsonb->>'guest_name')='김게스트','member can save name before guest exists');
select qa_guest_partner.ok((select count(*) from public.meeting_partner_requests where meeting_id='70000000-0000-4000-8000-000000000001' and requester_id='60000000-0000-4000-8000-000000000002')=0,'unresolved name creates no matchmaking pair');
select qa_guest_partner.reject($$select public.set_meeting_guest_partner_intent('70000000-0000-4000-8000-000000000001','새이름',0)$$,'stale member version rejected');
select set_config('request.jwt.claims','{"sub":"50000000-0000-4000-8000-000000000003","role":"authenticated"}',false) is not null as ignored \gset
select qa_guest_partner.ok(jsonb_array_length(public.get_meeting_guest_partner_intents('70000000-0000-4000-8000-000000000001'))=0,'other member cannot list private partner name');
select qa_guest_partner.reject($$select public.resolve_meeting_guest_partner_intent('70000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002','60000000-0000-4000-8000-000000000003',1,0)$$,'ordinary member cannot resolve');
select set_config('request.jwt.claims','{"sub":"50000000-0000-4000-8000-000000000001","role":"authenticated"}',false) is not null as ignored \gset
select qa_guest_partner.ok(jsonb_array_length(public.get_meeting_guest_partner_intents('70000000-0000-4000-8000-000000000001'))=1,'operator can inspect pending');
select qa_guest_partner.reject($$select public.resolve_meeting_guest_partner_intent('70000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002','60000000-0000-4000-8000-000000000003',1,0)$$,'operator cannot link a regular member as guest');
select public.create_meeting_guest_invite('70000000-0000-4000-8000-000000000001') as inv \gset
select (:'inv'::jsonb->>'token') as token \gset
select set_config('request.jwt.claims','{"sub":"50000000-0000-4000-8000-000000000004","role":"authenticated"}',false) is not null as ignored \gset
select public.submit_meeting_guest_invite(:'token','김게스트','female','C','30대');
reset role; reset session authorization;
select member_id as guest_id from public.meeting_guest_admissions where auth_user_id='50000000-0000-4000-8000-000000000004' \gset
select id as app_id,request_version as app_version from public.guest_applications where member_id=:'guest_id'::uuid \gset
set session authorization authenticator;set role authenticated;
select set_config('request.jwt.claims','{"sub":"50000000-0000-4000-8000-000000000001","role":"authenticated"}',false) is not null as ignored \gset
select qa_guest_partner.reject(format('select public.resolve_meeting_guest_partner_intent(''70000000-0000-4000-8000-000000000001'',''60000000-0000-4000-8000-000000000002'',%L,1,0)',:'guest_id'),'unapproved invited guest cannot be linked');
select public.decide_meeting_guest_invite_application(:'app_id'::uuid,'approve',:'app_version'::bigint) is not null as ignored \gset
reset role;reset session authorization;
select qa_guest_partner.ok((select attendance_type='attending' from public.attendance where meeting_id='70000000-0000-4000-8000-000000000001' and member_id=:'guest_id'::uuid),'approved guest is attending');
set session authorization authenticator;set role authenticated;
select set_config('request.jwt.claims','{"sub":"50000000-0000-4000-8000-000000000001","role":"authenticated"}',false) is not null as ignored \gset
select public.resolve_meeting_guest_partner_intent('70000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002',:'guest_id'::uuid,1,0) as resolved \gset
select qa_guest_partner.ok((:'resolved'::jsonb->>'partner_id')=:'guest_id','operator explicitly links intended guest member ID');
select qa_guest_partner.ok(jsonb_array_length(public.get_meeting_guest_partner_intents('70000000-0000-4000-8000-000000000001'))=0,'successful resolution clears pending name');
reset role;reset session authorization;
select qa_guest_partner.ok((select count(*)=1 from public.meeting_guest_partner_intent_audit where action='linked'),'operator link audited');
set session authorization authenticator;set role authenticated;
select set_config('request.jwt.claims','{"sub":"50000000-0000-4000-8000-000000000001","role":"authenticated"}',false) is not null as ignored \gset
select qa_guest_partner.reject(format('select public.resolve_meeting_guest_partner_intent(''70000000-0000-4000-8000-000000000001'',''60000000-0000-4000-8000-000000000002'',%L,1,0)',:'guest_id'),'duplicate link cannot reuse intent');
-- Guest withdrawal disables only future preference; historical audit stays.
reset role;reset session authorization;
update public.attendance set attendance_type='cancelled'
where meeting_id='70000000-0000-4000-8000-000000000001' and member_id=:'guest_id'::uuid;
select qa_guest_partner.ok((select partner_id is null from public.meeting_partner_requests where meeting_id='70000000-0000-4000-8000-000000000001' and requester_id='60000000-0000-4000-8000-000000000002'),'guest cancel clears linked preference');
select qa_guest_partner.ok((select count(*)=1 from public.meeting_guest_partner_intent_audit where action='linked'),'guest cancel preserves audit');
