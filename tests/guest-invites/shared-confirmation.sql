\set ON_ERROR_STOP on
begin;
create schema qa_confirmation;
create function qa_confirmation.ok(p boolean,label text) returns void language plpgsql as $$
begin
 if p is distinct from true then raise exception 'FAIL: %',label; end if;
 raise notice 'PASS: %',label;
end $$;
create function qa_confirmation.reject(statement text,state text,label text) returns void language plpgsql as $$
begin
 begin execute statement;
 exception when others then
  if SQLSTATE=state then raise notice 'PASS: %',label; return; end if;
  raise exception 'FAIL: % unexpected state %',label,SQLSTATE;
 end;
 raise exception 'FAIL: % accepted',label;
end $$;
grant usage on schema qa_confirmation to authenticated;
grant execute on all functions in schema qa_confirmation to authenticated;

insert into auth.users(id)
select ('31000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid from generate_series(1,8)i;
insert into auth.identities(user_id,provider) select id,'kakao' from auth.users where id::text like '31000000-%';
insert into public.members(id,auth_user_id,name,member_type,role,approval_status,status,attendance_manage,guest_payment_manage)
values
 ('21000000-0000-4000-8000-000000000001','31000000-0000-4000-8000-000000000001','확인운영자','non_sponsor','operator','approved','active',true,true),
 ('21000000-0000-4000-8000-000000000002','31000000-0000-4000-8000-000000000002','일반회원','non_sponsor','member','approved','active',false,false),
 ('21000000-0000-4000-8000-000000000007','31000000-0000-4000-8000-000000000007','경기회원칠','non_sponsor','member','approved','active',false,false),
 ('21000000-0000-4000-8000-000000000008','31000000-0000-4000-8000-000000000008','경기회원팔','non_sponsor','member','approved','active',false,false);
insert into public.saturday_meetings(id,meeting_date,title,start_time,end_time,capacity,court_count,status)
values
 ('11000000-0000-4000-8000-000000000001',(now() at time zone 'Asia/Seoul')::date+2,'참가 확인 정모','15:00','18:00',6,2,'open'),
 ('11000000-0000-4000-8000-000000000002',(now() at time zone 'Asia/Seoul')::date+3,'정원 검사 정모','15:00','18:00',1,1,'open');

set session authorization authenticator;
set role authenticated;
set request.headers='{"x-client-info":"baeruri-web/meeting-v2-20261107"}';
select set_config('request.jwt.claims','{"sub":"31000000-0000-4000-8000-000000000001","role":"authenticated"}',false) is not null as ignored \gset
select public.create_meeting_guest_invite('11000000-0000-4000-8000-000000000001') as invite \gset
select (:'invite'::jsonb->>'token') as token \gset

select set_config('request.jwt.claims','{"sub":"31000000-0000-4000-8000-000000000003","role":"authenticated"}',false) is not null as ignored \gset
select public.submit_meeting_guest_invite(:'token','초대게스트삼','female','C','30대');
select public.submit_meeting_guest_invite(:'token','재시도변경금지','female','A','40대');
select set_config('request.jwt.claims','{"sub":"31000000-0000-4000-8000-000000000004","role":"authenticated"}',false) is not null as ignored \gset
select public.submit_meeting_guest_invite(:'token','초대게스트사','female','D','40대');
reset role; reset session authorization;

select qa_confirmation.ok((select count(*)=2 from public.meeting_guest_admissions where meeting_id='11000000-0000-4000-8000-000000000001'),'two identities share one link');
select qa_confirmation.ok((select count(*)=2 from public.guest_applications where meeting_id='11000000-0000-4000-8000-000000000001'),'retry creates no duplicate application');
select id as app_a,member_id as guest_a,request_version as version_a from public.guest_applications where meeting_id='11000000-0000-4000-8000-000000000001' order by created_at,id limit 1 \gset
select id as app_b,member_id as guest_b,request_version as version_b from public.guest_applications where meeting_id='11000000-0000-4000-8000-000000000001' order by created_at,id offset 1 limit 1 \gset

-- Legacy selection remains functional, but it may neither target nor
-- mass-reject shared-link requests from the same meeting.
insert into public.members(id,name,level,gender,guest_age_group,guest_meeting_id,member_type,role,approval_status,status)
values
 ('21000000-0000-4000-8000-000000000009','기존게스트구','D','female','30대','11000000-0000-4000-8000-000000000001','guest','member','approved','active'),
 ('21000000-0000-4000-8000-000000000010','기존게스트십','D','female','40대','11000000-0000-4000-8000-000000000001','guest','member','approved','active');
insert into public.guest_applications(id,meeting_id,member_id,status,application_source,request_version)
values
 ('41000000-0000-4000-8000-000000000009','11000000-0000-4000-8000-000000000001','21000000-0000-4000-8000-000000000009','waiting','legacy',1),
 ('41000000-0000-4000-8000-000000000010','11000000-0000-4000-8000-000000000001','21000000-0000-4000-8000-000000000010','waiting','legacy',1);
set session authorization authenticator; set role authenticated;
select set_config('request.jwt.claims','{"sub":"31000000-0000-4000-8000-000000000001","role":"authenticated"}',false) is not null as ignored \gset
select * from public.finalize_guest_selection('11000000-0000-4000-8000-000000000001',array['41000000-0000-4000-8000-000000000009'::uuid]);
select qa_confirmation.reject(format('select * from public.finalize_guest_selection(%L,array[%L::uuid])','11000000-0000-4000-8000-000000000001',:'app_a'),'42501','legacy selection cannot select shared application');
select qa_confirmation.reject(format('select public.set_guest_application_status(%L,''rejected'')',:'app_a'),'42501','legacy status RPC cannot alter shared application');
select qa_confirmation.reject(format('select public.set_guest_fee_paid(%L,true)',:'app_a'),'42501','legacy fee RPC cannot alter shared application');
reset role; reset session authorization;
select qa_confirmation.ok((select status='selected' from public.guest_applications where id='41000000-0000-4000-8000-000000000009'),'unrelated legacy selection remains functional');
select qa_confirmation.ok((select status='rejected' from public.guest_applications where id='41000000-0000-4000-8000-000000000010'),'unrelated legacy mass rejection remains functional');
select qa_confirmation.ok((select count(*)=2 from public.guest_applications where id in (:'app_a'::uuid,:'app_b'::uuid) and status='waiting' and request_version=1),'legacy selection leaves shared status and CAS version unchanged');
select qa_confirmation.ok(not exists(select 1 from public.fee_payments where guest_application_id in (:'app_a'::uuid,:'app_b'::uuid)),'legacy bypass attempts create no shared fee rows');
select qa_confirmation.ok(not exists(select 1 from public.meeting_guest_confirmation_audit where application_id in (:'app_a'::uuid,:'app_b'::uuid)),'legacy bypass attempts create no shared audit rows');
select md5(coalesce(string_agg(id::text||':'||paid::text||':'||coalesce(paid_at::text,''),'|' order by id),'')) as fee_hash_before from public.fee_payments \gset

set session authorization authenticator; set role authenticated;
select set_config('request.jwt.claims','{"sub":"31000000-0000-4000-8000-000000000002","role":"authenticated"}',false) is not null as ignored \gset
select qa_confirmation.reject(format('select public.decide_meeting_guest_invite_application(%L,''approve'',%s)',:'app_a',:'version_a'),'42501','ordinary member cannot approve');
select set_config('request.jwt.claims','{"sub":"31000000-0000-4000-8000-000000000001","role":"authenticated"}',false) is not null as ignored \gset
select qa_confirmation.reject(format('select public.decide_meeting_guest_invite_application(%L,''unknown'',%s)',:'app_a',:'version_a'),'22023','unknown decision is rejected');
select qa_confirmation.reject(format('select public.decide_meeting_guest_invite_application(%L,''approve'',null)',:'app_a'),'22023','null expected version is rejected');
select qa_confirmation.reject($$select public.decide_meeting_guest_invite_application('ffffffff-ffff-4fff-8fff-ffffffffffff','approve',0)$$,'P0002','missing application is rejected');
select public.decide_meeting_guest_invite_application(:'app_a','approve',:'version_a') is not null as ignored \gset
select qa_confirmation.reject(format('select public.decide_meeting_guest_invite_application(%L,''approve'',%s)',:'app_a',:'version_a'),'PT409','stale approval is rejected');
reset role; reset session authorization;

select qa_confirmation.ok((select status='approved' and confirmed_at is not null and application_source='shared_invite' and request_version=:'version_a'::bigint+1 from public.guest_applications where id=:'app_a'),'approval is versioned and confirmed');
select qa_confirmation.ok((select attendance_type='attending' and not checked_in from public.attendance where meeting_id='11000000-0000-4000-8000-000000000001' and member_id=:'guest_a'),'approval atomically creates unchecked attendance');
select qa_confirmation.ok((select action='approve' and confirmation_basis='somoim_preconfirmed' and actor_member_id='21000000-0000-4000-8000-000000000001' from public.meeting_guest_confirmation_audit where application_id=:'app_a' order by created_at desc limit 1),'external confirmation audit recorded');
select md5(coalesce(string_agg(id::text||':'||paid::text||':'||coalesce(paid_at::text,''),'|' order by id),'')) as fee_hash_after from public.fee_payments \gset
select qa_confirmation.ok(:'fee_hash_after'=:'fee_hash_before','approval does not create or mutate fee ledger');

-- Build an entirely eligible roster before asserting that a later revocation
-- cannot rewrite an already-playing match.  The second guest remains pending
-- so its rejection case below stays independent.
insert into public.attendance(meeting_id,member_id,attendance_type,checked_in)
values
 ('11000000-0000-4000-8000-000000000001','21000000-0000-4000-8000-000000000001','attending',true),
 ('11000000-0000-4000-8000-000000000001','21000000-0000-4000-8000-000000000007','attending',true),
 ('11000000-0000-4000-8000-000000000001','21000000-0000-4000-8000-000000000008','attending',true);
-- One-step confirmation intentionally creates unchecked attendance. Check the
-- approved guest in through the real operator RPC before creating a match.
set session authorization authenticator; set role authenticated;
select set_config('request.jwt.claims','{"sub":"31000000-0000-4000-8000-000000000001","role":"authenticated"}',false) is not null as ignored \gset
select public.manage_member_attendance('11000000-0000-4000-8000-000000000001',:'guest_a','attending',true);
reset role; reset session authorization;
select qa_confirmation.ok((
  select count(*)=4
  from unnest(array[
    :'guest_a'::uuid,
    '21000000-0000-4000-8000-000000000001'::uuid,
    '21000000-0000-4000-8000-000000000007'::uuid,
    '21000000-0000-4000-8000-000000000008'::uuid
  ]) player
  where public.participation_checked_in('11000000-0000-4000-8000-000000000001',player)
),'all active-match players satisfy checked-in participation eligibility');
insert into public.court_matches(id,meeting_id,match_number,court_number,player1_member_id,player2_member_id,player3_member_id,player4_member_id,status,started_at,mutation_version)
values('51000000-0000-4000-8000-000000000001','11000000-0000-4000-8000-000000000001',1,1,:'guest_a','21000000-0000-4000-8000-000000000001','21000000-0000-4000-8000-000000000007','21000000-0000-4000-8000-000000000008','playing',now(),0);
insert into public.court_matches(id,meeting_id,match_number,court_number,player1_member_id,player2_member_id,player3_member_id,player4_member_id,status,started_at,finished_at,result_code,mutation_version)
values('51000000-0000-4000-8000-000000000002','11000000-0000-4000-8000-000000000001',2,1,:'guest_a','21000000-0000-4000-8000-000000000001','21000000-0000-4000-8000-000000000007','21000000-0000-4000-8000-000000000008','finished',now()-interval '20 minutes',now()-interval '5 minutes','no_record',0);
select md5(row_to_json(c)::text) as match_hash_before from public.court_matches c where id='51000000-0000-4000-8000-000000000001' \gset
select md5(row_to_json(c)::text) as history_hash_before from public.court_matches c where id='51000000-0000-4000-8000-000000000002' \gset
select request_version as approved_version from public.guest_applications where id=:'app_a' \gset
set session authorization authenticator; set role authenticated;
select set_config('request.jwt.claims','{"sub":"31000000-0000-4000-8000-000000000001","role":"authenticated"}',false) is not null as ignored \gset
select qa_confirmation.reject(format('select public.decide_meeting_guest_invite_application(%L,''revoke'',%s)',:'app_a',:'approved_version'),'55000','active match blocks guest revocation');
select public.decide_meeting_guest_invite_application(:'app_b','reject',:'version_b') is not null as ignored \gset
reset role; reset session authorization;
select qa_confirmation.ok((select status='approved' and request_version=:'approved_version'::bigint from public.guest_applications where id=:'app_a'),'failed active-match revocation keeps application approved');
select qa_confirmation.ok((select attendance_type='attending' from public.attendance where meeting_id='11000000-0000-4000-8000-000000000001' and member_id=:'guest_a'),'failed active-match revocation keeps attendance eligible');
select qa_confirmation.ok(not exists(select 1 from public.meeting_guest_confirmation_audit where application_id=:'app_a' and action='revoke'),'failed active-match revocation leaves no audit row');
select md5(row_to_json(c)::text) as active_hash_after_failed_revoke from public.court_matches c where id='51000000-0000-4000-8000-000000000001' \gset
select qa_confirmation.ok(:'active_hash_after_failed_revoke'=:'match_hash_before','failed revocation never rewrites active match');
select md5(row_to_json(c)::text) as history_hash_after_failed_revoke from public.court_matches c where id='51000000-0000-4000-8000-000000000002' \gset
select qa_confirmation.ok(:'history_hash_after_failed_revoke'=:'history_hash_before','failed revocation never rewrites finished history');

-- End the active match as a separate fixture action, then retry revocation.
-- The successful decision may remove future eligibility but must preserve both
-- completed match records byte-for-byte.
update public.court_matches
set status='cancelled',finished_at=now(),mutation_version=mutation_version+1
where id='51000000-0000-4000-8000-000000000001';
select md5(row_to_json(c)::text) as ended_match_hash_before from public.court_matches c where id='51000000-0000-4000-8000-000000000001' \gset
set session authorization authenticator; set role authenticated;
select set_config('request.jwt.claims','{"sub":"31000000-0000-4000-8000-000000000001","role":"authenticated"}',false) is not null as ignored \gset
select public.decide_meeting_guest_invite_application(:'app_a','revoke',:'approved_version') is not null as ignored \gset
reset role; reset session authorization;
select qa_confirmation.ok((select attendance_type='cancelled' and not checked_in from public.attendance where meeting_id='11000000-0000-4000-8000-000000000001' and member_id=:'guest_a'),'revocation removes attendance eligibility');
select qa_confirmation.ok(not exists(select 1 from public.court_wait_queue where meeting_id='11000000-0000-4000-8000-000000000001' and member_id=:'guest_a'),'revocation removes queue eligibility');
select qa_confirmation.ok((select count(*)=1 from public.meeting_guest_confirmation_audit where application_id=:'app_a' and action='revoke'),'revocation audit recorded once');
select qa_confirmation.ok((select count(*)=1 from public.meeting_guest_confirmation_audit where application_id=:'app_b' and action='reject'),'rejection audit recorded once');
select md5(row_to_json(c)::text) as ended_match_hash_after from public.court_matches c where id='51000000-0000-4000-8000-000000000001' \gset
select qa_confirmation.ok(:'ended_match_hash_after'=:'ended_match_hash_before','successful revocation never rewrites ended match');
select md5(row_to_json(c)::text) as history_hash_after from public.court_matches c where id='51000000-0000-4000-8000-000000000002' \gset
select qa_confirmation.ok(:'history_hash_after'=:'history_hash_before','revocation never rewrites finished match history');
select qa_confirmation.ok((select status='rejected' and confirmed_at is null from public.guest_applications where id=:'app_b'),'rejection leaves no participation eligibility');

-- A scoped guest can cancel a still-pending request without gaining attendance.
set session authorization authenticator; set role authenticated;
select set_config('request.jwt.claims','{"sub":"31000000-0000-4000-8000-000000000005","role":"authenticated"}',false) is not null as ignored \gset
select public.submit_meeting_guest_invite(:'token','취소게스트오','female','D','20대');
select public.cancel_meeting_guest_invite_application(:'token');
reset role; reset session authorization;
select qa_confirmation.ok((select status='cancelled' and confirmed_at is null from public.guest_applications where member_id=(select member_id from public.meeting_guest_admissions where auth_user_id='31000000-0000-4000-8000-000000000005')),'guest cancellation stays non-participating');
select qa_confirmation.ok(not exists(select 1 from public.attendance where meeting_id='11000000-0000-4000-8000-000000000001' and member_id=(select member_id from public.meeting_guest_admissions where auth_user_id='31000000-0000-4000-8000-000000000005')),'guest cancellation creates no attendance');
select qa_confirmation.ok((select count(*)=1 from public.meeting_guest_confirmation_audit a join public.guest_applications g on g.id=a.application_id join public.meeting_guest_admissions m on m.member_id=g.member_id where m.auth_user_id='31000000-0000-4000-8000-000000000005' and a.action='cancel'),'guest cancellation audit recorded once');

-- Capacity is checked inside the one-step confirmation transaction.
insert into public.attendance(meeting_id,member_id,attendance_type,checked_in)
values('11000000-0000-4000-8000-000000000002','21000000-0000-4000-8000-000000000002','attending',false);
set session authorization authenticator; set role authenticated;
select set_config('request.jwt.claims','{"sub":"31000000-0000-4000-8000-000000000001","role":"authenticated"}',false) is not null as ignored \gset
select public.create_meeting_guest_invite('11000000-0000-4000-8000-000000000002') as full_invite \gset
select (:'full_invite'::jsonb->>'token') as full_token \gset
select set_config('request.jwt.claims','{"sub":"31000000-0000-4000-8000-000000000006","role":"authenticated"}',false) is not null as ignored \gset
select public.submit_meeting_guest_invite(:'full_token','정원게스트육','female','D','30대');
reset role; reset session authorization;
select id as full_app,request_version as full_version from public.guest_applications where meeting_id='11000000-0000-4000-8000-000000000002' \gset
set session authorization authenticator; set role authenticated;
select set_config('request.jwt.claims','{"sub":"31000000-0000-4000-8000-000000000001","role":"authenticated"}',false) is not null as ignored \gset
select qa_confirmation.reject(format('select public.decide_meeting_guest_invite_application(%L,''approve'',%s)',:'full_app',:'full_version'),'P0001','full meeting cannot be overbooked');
reset role; reset session authorization;
select qa_confirmation.ok(not exists(select 1 from public.attendance a join public.meeting_guest_admissions g on g.member_id=a.member_id where g.auth_user_id='31000000-0000-4000-8000-000000000006'),'failed capacity approval leaves no partial attendance');

select 'SHARED_CONFIRMATION_PASS';
rollback;
