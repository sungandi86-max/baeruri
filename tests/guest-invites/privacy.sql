\set ON_ERROR_STOP on
begin;
create schema qa;
create function qa.ok(p boolean,label text) returns void language plpgsql as $$begin if p is distinct from true then raise exception 'FAIL: %',label;end if;raise notice 'PASS: %',label;end$$;
create function qa.reject(statement text,state text,label text) returns void language plpgsql as $$begin
 begin execute statement;exception when others then if SQLSTATE=state then raise notice 'PASS: %',label;return;end if;raise exception 'FAIL: % unexpected state %',label,SQLSTATE;end;
 raise exception 'FAIL: % accepted',label;end$$;
grant usage on schema qa to authenticated;grant execute on all functions in schema qa to authenticated;
insert into auth.users(id) select ('30000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid from generate_series(1,7)i;
insert into auth.identities(user_id,provider) select id,'kakao' from auth.users;
insert into public.saturday_meetings(id,meeting_date,title,start_time,end_time,capacity,court_count,status) values
 ('10000000-0000-4000-8000-000000000001',(now() at time zone 'Asia/Seoul')::date,'합성 개인정보 정모','00:00','23:59:59',12,2,'open'),
 ('10000000-0000-4000-8000-000000000002',(now() at time zone 'Asia/Seoul')::date+1,'다른 합성 정모','00:00','23:59:59',12,2,'open');
insert into public.members(id,auth_user_id,name,level,gender,birth_date,birth_year,avatar_path,member_type,role,approval_status,status,attendance_manage)
select ('20000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,('30000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,
 '가상정회원'||i,'C','female','1990-01-01',1990,'synthetic/avatar',case when i in (4,7) then 'guest' else 'non_sponsor' end,
 case when i=1 then 'operator' else 'member' end,'approved','active',i=1 from unnest(array[1,2,3,4,7])i;
insert into public.members(id,name,level,gender,guest_age_group,guest_meeting_id,member_type,role,approval_status,status)
select ('20000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'가상초대게스트'||i,'D','female','30대','10000000-0000-4000-8000-000000000001','guest','member','approved','active' from generate_series(5,6)i;
insert into public.meeting_guest_invites(id,meeting_id,token_hash,expires_at,claimed_by,created_by)
select ('40000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'10000000-0000-4000-8000-000000000001',encode(extensions.digest(repeat(case when i=5 then 'a' else 'b' end,64),'sha256'),'hex'),now()+interval '1 day',('30000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'20000000-0000-4000-8000-000000000001' from generate_series(5,6)i;
insert into public.meeting_guest_admissions(auth_user_id,meeting_id,invite_id,member_id)
select ('30000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'10000000-0000-4000-8000-000000000001',('40000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,('20000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid from generate_series(5,6)i;
insert into public.guest_applications(meeting_id,member_id,status,confirmed_at)
select '10000000-0000-4000-8000-000000000001',('20000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,case when i in (6,7) then 'approved' else 'waiting' end,case when i in (6,7) then now() else null end from unnest(array[4,5,6,7])i;
insert into public.attendance(meeting_id,member_id,attendance_type,checked_in)
select '10000000-0000-4000-8000-000000000001',('20000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'attending',true from unnest(array[2,6,7])i;
insert into public.attendance(meeting_id,member_id,attendance_type,checked_in) values('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000003','attending',false);
set session authorization authenticator;set role authenticated;
set request.headers='{"x-client-info":"baeruri-web/meeting-v2-20261107"}';
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000001","role":"authenticated"}',false) is not null as ignored \gset
select qa.ok((select count(*)=4 from public.get_member_directory() where member_type='guest'),'operator can review all unconfirmed and confirmed guest identities');
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000002","role":"authenticated"}',false) is not null as ignored \gset
select qa.ok((select count(*)=0 from public.get_member_directory() where id in ('20000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000005')),'regular attendee cannot discover unconfirmed registered or invited guests');
select qa.ok((select count(*)=2 from public.get_member_directory() where member_type='guest'),'same meeting attendee sees only confirmed attending guests');
select qa.ok((select bool_and(birth_date is null and birth_year is null and gender is null and avatar_path is null) from public.get_member_directory() where member_type='guest'),'confirmed guest directory strips DOB gender and avatar');
select qa.ok((select bool_and(name is not null and level is not null) from public.get_member_directory() where member_type='guest'),'operational guest name and grade remain available');
select qa.ok((select count(*)=3 from public.get_member_directory() where member_type='non_sponsor'),'formal member directory remains available');
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000003","role":"authenticated"}',false) is not null as ignored \gset
select qa.ok((select count(*)=0 from public.get_member_directory() where member_type='guest'),'another meeting attendee cannot see guest identities');
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000007","role":"authenticated"}',false) is not null as ignored \gset
select qa.ok((select count(*)=1 from public.get_member_directory() where member_type='guest'),'registered guest sees own profile but no other guests');
select qa.ok((select birth_date='1990-01-01' from public.get_member_directory() where id=public.current_member_id()),'own existing guest profile preserved');
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000005","role":"authenticated"}',false) is not null as ignored \gset
select qa.reject('select * from public.get_member_directory()','P0001','external invite guest cannot call member directory');
select qa.ok((select count(*)=0 from public.members),'external direct member table remains empty');
reset role;reset session authorization;
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000001","role":"authenticated"}',false) is not null as ignored \gset
update public.guest_applications set status='approved',confirmed_at=now() where member_id='20000000-0000-4000-8000-000000000005';
insert into public.attendance(meeting_id,member_id,attendance_type,checked_in) values('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000005','attending',true);
insert into public.court_matches(meeting_id,match_number,court_number,player1_member_id,player2_member_id,player3_member_id,player4_member_id,status,started_at)
values('10000000-0000-4000-8000-000000000001',1,1,'20000000-0000-4000-8000-000000000005','20000000-0000-4000-8000-000000000006','20000000-0000-4000-8000-000000000007','20000000-0000-4000-8000-000000000002','playing',now());
set session authorization authenticator;set role authenticated;
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000005","role":"authenticated"}',false) is not null as ignored \gset
select public.get_meeting_guest_invite_status(repeat('a',64)) as private_status \gset
select qa.ok(:'private_status'::jsonb->>'name'='가상초대게스트5','own identity remains visible');
select qa.ok(:'private_status'::jsonb->'matches'->0->'players'->0->>'name'='가상초대게스트5','own court slot remains identifiable');
select qa.ok(:'private_status'::jsonb->'matches'->0->'players'->1->>'name'='게스트 참가자','other invited guest name is masked');
select qa.ok(:'private_status'::jsonb->'matches'->0->'players'->2->>'name'='게스트 참가자','other registered guest name is masked');
select qa.ok((:'private_status'::jsonb->'matches'->0->'players'->1->>'level') is null and (:'private_status'::jsonb->'matches'->0->'players'->2->>'level') is null,'other guest grade is not disclosed');
select qa.ok(:'private_status'::jsonb->'matches'->0->'players'->3->>'name'='가상정회원2','necessary regular member court display preserved');
select qa.ok(position('가상초대게스트6' in :'private_status')=0 and position('가상정회원7' in :'private_status')=0,'no other guest identity elsewhere in payload');
reset role;reset session authorization;
-- Exercise clock-based end without changing JWT or cancelling the meeting.
update public.saturday_meetings set meeting_date=(now() at time zone 'Asia/Seoul')::date-1 where id='10000000-0000-4000-8000-000000000001';
set session authorization authenticator;set role authenticated;
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000005","role":"authenticated"}',false) is not null as ignored \gset
select qa.reject($$select public.get_meeting_guest_invite_status(repeat('a',64))$$,'42501','meeting end denies guest with unchanged JWT');
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000002","role":"authenticated"}',false) is not null as ignored \gset
select qa.ok((select count(*)=0 from public.get_member_directory() where member_type='guest'),'meeting end hides all guest identities from regular attendee');
reset role;reset session authorization;
-- Keep the synthetic fixture live for targeted REST checks; production is never connected.
update public.saturday_meetings set meeting_date=(now() at time zone 'Asia/Seoul')::date where id='10000000-0000-4000-8000-000000000001';
select 'PRIVACY_SQL_PASS';

commit;
