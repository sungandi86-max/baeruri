\set ON_ERROR_STOP on
begin;

create schema chat_qa;
create function chat_qa.ok(condition boolean, label text) returns void language plpgsql as $$
begin
  if condition is distinct from true then raise exception 'FAIL: %', label; end if;
  raise notice 'PASS: %', label;
end $$;
create function chat_qa.reject(statement text, expected_state text, label text) returns void language plpgsql as $$
begin
  begin execute statement;
  exception when others then
    if sqlstate = expected_state then raise notice 'PASS: %', label; return; end if;
    raise exception 'FAIL: % expected %, got %', label, expected_state, sqlstate;
  end;
  raise exception 'FAIL: % accepted', label;
end $$;
grant usage on schema chat_qa to authenticated;
grant execute on all functions in schema chat_qa to authenticated;

-- Isolated harness seam: production code owns the server clock through this
-- private helper. No public/client RPC accepts a timestamp override.
create or replace function baeruri_chat_private.current_time()
returns timestamptz language sql stable security definer set search_path='' as $$
  select current_setting('baeruri.chat_test_now', false)::timestamptz
$$;
select set_config('baeruri.chat_test_now','2099-12-19 08:59:00+09',false);

insert into auth.users(id) select ('31000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid from generate_series(1,9)i;
insert into auth.identities(user_id,provider) select id,'kakao' from auth.users;

insert into public.saturday_meetings(id,meeting_date,title,start_time,end_time,capacity,court_count,status)
values
 ('11000000-0000-4000-8000-000000000001','2099-12-19','채팅 경계 정모','15:00','18:00',12,2,'open'),
 ('11000000-0000-4000-8000-000000000002','2099-12-20','다른 정모','23:00','01:00',12,2,'open'),
 ('11000000-0000-4000-8000-000000000004','2099-12-22','영시간 정모','12:00','12:00',12,2,'open');

insert into public.members(id,auth_user_id,name,level,gender,birth_year,avatar_path,member_type,role,approval_status,status,attendance_manage)
values
 ('21000000-0000-4000-8000-000000000001','31000000-0000-4000-8000-000000000001','채팅운영진','C','female',1990,'synthetic/operator','non_sponsor','operator','approved','active',true),
 ('21000000-0000-4000-8000-000000000002','31000000-0000-4000-8000-000000000002','참석회원','C','female',1990,'synthetic/member','non_sponsor','member','approved','active',false),
 ('21000000-0000-4000-8000-000000000003','31000000-0000-4000-8000-000000000003','미참석회원','C','female',1990,'synthetic/nonattendee','non_sponsor','member','approved','active',false),
 ('21000000-0000-4000-8000-000000000007','31000000-0000-4000-8000-000000000008','새운영진','C','female',1990,'synthetic/fresh-operator','non_sponsor','operator','approved','active',true),
 ('21000000-0000-4000-8000-000000000008','31000000-0000-4000-8000-000000000009','대표운영진','C','female',1990,'synthetic/representative-operator','non_sponsor','representative_operator','approved','active',true);

insert into public.members(id,name,level,gender,guest_age_group,guest_meeting_id,member_type,role,approval_status,status)
values
 ('21000000-0000-4000-8000-000000000004','승인게스트','D','female','30대','11000000-0000-4000-8000-000000000001','guest','member','approved','active'),
 ('21000000-0000-4000-8000-000000000005','대기게스트','D','female','30대','11000000-0000-4000-8000-000000000001','guest','member','approved','active'),
 ('21000000-0000-4000-8000-000000000006','타정모게스트','D','female','30대','11000000-0000-4000-8000-000000000002','guest','member','approved','active');

insert into public.meeting_guest_invites(id,meeting_id,token_hash,expires_at,created_by)
values
 ('41000000-0000-4000-8000-000000000001','11000000-0000-4000-8000-000000000001',repeat('a',64),now()+interval '1 day','21000000-0000-4000-8000-000000000001'),
 ('41000000-0000-4000-8000-000000000002','11000000-0000-4000-8000-000000000002',repeat('b',64),now()+interval '3 days','21000000-0000-4000-8000-000000000001');
insert into public.meeting_guest_admissions(auth_user_id,meeting_id,invite_id,member_id)
values
 ('31000000-0000-4000-8000-000000000004','11000000-0000-4000-8000-000000000001','41000000-0000-4000-8000-000000000001','21000000-0000-4000-8000-000000000004'),
 ('31000000-0000-4000-8000-000000000005','11000000-0000-4000-8000-000000000001','41000000-0000-4000-8000-000000000001','21000000-0000-4000-8000-000000000005'),
 ('31000000-0000-4000-8000-000000000006','11000000-0000-4000-8000-000000000002','41000000-0000-4000-8000-000000000002','21000000-0000-4000-8000-000000000006');
insert into public.guest_applications(meeting_id,member_id,status,confirmed_at)
values
 ('11000000-0000-4000-8000-000000000001','21000000-0000-4000-8000-000000000004','approved',now()),
 ('11000000-0000-4000-8000-000000000001','21000000-0000-4000-8000-000000000005','waiting',null),
 ('11000000-0000-4000-8000-000000000002','21000000-0000-4000-8000-000000000006','approved',now());
insert into public.attendance(meeting_id,member_id,attendance_type,checked_in)
values
 ('11000000-0000-4000-8000-000000000001','21000000-0000-4000-8000-000000000002','attending',false),
 ('11000000-0000-4000-8000-000000000001','21000000-0000-4000-8000-000000000004','attending',false),
 ('11000000-0000-4000-8000-000000000002','21000000-0000-4000-8000-000000000006','attending',false);

set session authorization authenticator; set role authenticated;
set request.headers='{"x-client-info":"baeruri-web/meeting-v2-20261107"}';

-- Operator and formal attendee are not subject to the invited-guest six-hour gate.
select set_config('request.jwt.claims','{"sub":"31000000-0000-4000-8000-000000000001","role":"authenticated"}',false) is not null as ignored \gset
select chat_qa.ok((public.get_meeting_chat_access('11000000-0000-4000-8000-000000000001')->>'can_write')::boolean,'operator access before guest gate');
select set_config('request.jwt.claims','{"sub":"31000000-0000-4000-8000-000000000009","role":"authenticated"}',false) is not null as ignored \gset
select chat_qa.ok((public.get_meeting_chat_access('11000000-0000-4000-8000-000000000001')->>'can_write')::boolean,'representative operator access without attendance');
select set_config('request.jwt.claims','{"sub":"31000000-0000-4000-8000-000000000002","role":"authenticated"}',false) is not null as ignored \gset
select chat_qa.ok((public.get_meeting_chat_access('11000000-0000-4000-8000-000000000001')->>'can_write')::boolean,'formal attendee access before guest gate');
select set_config('request.jwt.claims','{"sub":"31000000-0000-4000-8000-000000000003","role":"authenticated"}',false) is not null as ignored \gset
select chat_qa.reject($$select public.list_meeting_chat_messages('11000000-0000-4000-8000-000000000001',null,null,50)$$,'42501','non-attendee denied');

-- Exactly 6h01 before: approved guest denied.
select set_config('request.jwt.claims','{"sub":"31000000-0000-4000-8000-000000000004","role":"authenticated"}',false) is not null as ignored \gset
select chat_qa.reject($$select public.list_meeting_chat_messages('11000000-0000-4000-8000-000000000001',null,null,50)$$,'42501','guest denied at start minus 6h01');

reset role; reset session authorization;
select set_config('baeruri.chat_test_now','2099-12-19 09:00:00+09',false);
set session authorization authenticator; set role authenticated;
set request.headers='{"x-client-info":"baeruri-web/meeting-v2-20261107"}';
select set_config('request.jwt.claims','{"sub":"31000000-0000-4000-8000-000000000004","role":"authenticated"}',false) is not null as ignored \gset
select chat_qa.ok((public.get_meeting_chat_access('11000000-0000-4000-8000-000000000001')->>'can_write')::boolean,'guest allowed exactly at start minus 6h');

-- Waiting, another-meeting and token-only identities stay denied.
select set_config('request.jwt.claims','{"sub":"31000000-0000-4000-8000-000000000005","role":"authenticated"}',false) is not null as ignored \gset
select chat_qa.reject($$select public.list_meeting_chat_messages('11000000-0000-4000-8000-000000000001',null,null,50)$$,'42501','waiting guest denied');
reset role; reset session authorization;
update public.guest_applications set status='rejected' where member_id='21000000-0000-4000-8000-000000000005';
set session authorization authenticator; set role authenticated;
set request.headers='{"x-client-info":"baeruri-web/meeting-v2-20261107"}';
select set_config('request.jwt.claims','{"sub":"31000000-0000-4000-8000-000000000005","role":"authenticated"}',false) is not null as ignored \gset
select chat_qa.reject($$select public.list_meeting_chat_messages('11000000-0000-4000-8000-000000000001',null,null,50)$$,'42501','rejected guest denied');
select set_config('request.jwt.claims','{"sub":"31000000-0000-4000-8000-000000000006","role":"authenticated"}',false) is not null as ignored \gset
select chat_qa.reject($$select public.list_meeting_chat_messages('11000000-0000-4000-8000-000000000001',null,null,50)$$,'42501','other-meeting guest denied');
select set_config('request.jwt.claims','{"sub":"31000000-0000-4000-8000-000000000007","role":"authenticated"}',false) is not null as ignored \gset
select chat_qa.reject($$select public.list_meeting_chat_messages('11000000-0000-4000-8000-000000000001',null,null,50)$$,'42501','link-only identity denied');

-- Author is server-derived; malformed content and direct tables fail closed.
select set_config('request.jwt.claims','{"sub":"31000000-0000-4000-8000-000000000004","role":"authenticated"}',false) is not null as ignored \gset
select chat_qa.reject($$select public.send_meeting_chat_message('11000000-0000-4000-8000-000000000001','   ','51000000-0000-4000-8000-000000000001','message')$$,'22023','blank body denied');
select chat_qa.reject($$select public.send_meeting_chat_message('11000000-0000-4000-8000-000000000001',repeat('가',1001),'51000000-0000-4000-8000-000000000002','message')$$,'22023','1001-character body denied');
select chat_qa.reject($$select public.send_meeting_chat_message('11000000-0000-4000-8000-000000000001','본문',null,'message')$$,'22023','null client message id denied');
select chat_qa.reject($$select public.send_meeting_chat_message('11000000-0000-4000-8000-000000000001','본문','51000000-0000-4000-8000-000000000014','invalid_kind')$$,'22023','invalid message kind denied');
select chat_qa.reject($$select public.list_meeting_chat_messages('malformed-uuid',null,null,50)$$,'22P02','malformed meeting uuid denied');
select chat_qa.reject($$select public.list_meeting_chat_messages('11000000-0000-4000-8000-000000000001',null,null,0)$$,'22023','zero page limit denied');
select chat_qa.reject($$select public.list_meeting_chat_messages('11000000-0000-4000-8000-000000000001',null,null,51)$$,'22023','oversized page limit denied');
select chat_qa.reject($$select public.list_meeting_chat_messages('11000000-0000-4000-8000-000000000001','2099-12-19 08:00:00+09','malformed-cursor',50)$$,'22P02','malformed cursor uuid denied');
select chat_qa.reject($$select public.list_meeting_chat_messages('11000000-0000-4000-8000-000000000001',null,'51000000-0000-4000-8000-000000000099',50)$$,'22023','partial cursor denied');
select chat_qa.reject($$select * from public.meeting_chat_messages$$,'42501','direct message table read denied');
select chat_qa.reject($$insert into public.meeting_chat_messages(meeting_id,sender_auth_user_id,sender_display_name,body,client_message_id) values('11000000-0000-4000-8000-000000000001','31000000-0000-4000-8000-000000000001','위조','위조','51000000-0000-4000-8000-000000000003')$$,'42501','forged direct insert denied');
select chat_qa.reject($$update public.meeting_chat_messages set body='변조'$$,'42501','direct message table update denied');
select chat_qa.reject($$delete from public.meeting_chat_messages$$,'42501','direct message table delete denied');

-- A server-derived end boundary permits end-epsilon and denies the exact end.
reset role; reset session authorization;
select set_config('baeruri.chat_test_now','2099-12-21 00:59:59+09',false);
set session authorization authenticator; set role authenticated;
set request.headers='{"x-client-info":"baeruri-web/meeting-v2-20261107"}';
select set_config('request.jwt.claims','{"sub":"31000000-0000-4000-8000-000000000001","role":"authenticated"}',false) is not null as ignored \gset
select public.send_meeting_chat_message('11000000-0000-4000-8000-000000000002','종료 직전','51000000-0000-4000-8000-000000000011','message');
reset role; reset session authorization;
select set_config('baeruri.chat_test_now','2099-12-21 01:00:00+09',false);
set session authorization authenticator; set role authenticated;
set request.headers='{"x-client-info":"baeruri-web/meeting-v2-20261107"}';
select set_config('request.jwt.claims','{"sub":"31000000-0000-4000-8000-000000000001","role":"authenticated"}',false) is not null as ignored \gset
select chat_qa.reject($$select public.send_meeting_chat_message('11000000-0000-4000-8000-000000000002','종료 정각','51000000-0000-4000-8000-000000000012','message')$$,'55000','send denied at exact meeting end');

-- Equal start/end follows the existing guest meeting_end zero-length semantics.
reset role; reset session authorization;
select set_config('baeruri.chat_test_now','2099-12-22 12:00:00+09',false);
set session authorization authenticator; set role authenticated;
set request.headers='{"x-client-info":"baeruri-web/meeting-v2-20261107"}';
select set_config('request.jwt.claims','{"sub":"31000000-0000-4000-8000-000000000001","role":"authenticated"}',false) is not null as ignored \gset
select chat_qa.ok((public.get_meeting_chat_access('11000000-0000-4000-8000-000000000004')->>'can_write')::boolean=false,'equal start and end is zero-length');

-- Idempotent retry returns one row; sixth distinct send in 10 seconds is throttled.
reset role; reset session authorization;
select set_config('baeruri.chat_test_now','2099-12-19 09:00:00+09',false);
set session authorization authenticator; set role authenticated;
set request.headers='{"x-client-info":"baeruri-web/meeting-v2-20261107"}';
select set_config('request.jwt.claims','{"sub":"31000000-0000-4000-8000-000000000004","role":"authenticated"}',false) is not null as ignored \gset
-- Authorization is checked before any rate-limit state exists for this actor.
select chat_qa.reject($$select public.send_meeting_chat_message('11000000-0000-4000-8000-000000000001','공지 위조','51000000-0000-4000-8000-000000000010','announcement')$$,'42501','guest announcement denied');
select public.send_meeting_chat_message('11000000-0000-4000-8000-000000000001','재시도','51000000-0000-4000-8000-000000000004','message') as first_send \gset
select public.send_meeting_chat_message('11000000-0000-4000-8000-000000000001','재시도','51000000-0000-4000-8000-000000000004','message') as retry_send \gset
select chat_qa.ok(:'first_send'::jsonb->>'id'=:'retry_send'::jsonb->>'id','idempotent retry returns existing message');
select chat_qa.reject($$select public.send_meeting_chat_message('11000000-0000-4000-8000-000000000001','다른 본문','51000000-0000-4000-8000-000000000004','message')$$,'PT409','idempotency uuid body mismatch denied');
select public.send_meeting_chat_message('11000000-0000-4000-8000-000000000001','두 번째','51000000-0000-4000-8000-000000000005','message');
select public.send_meeting_chat_message('11000000-0000-4000-8000-000000000001','세 번째','51000000-0000-4000-8000-000000000006','message');
select public.send_meeting_chat_message('11000000-0000-4000-8000-000000000001','네 번째','51000000-0000-4000-8000-000000000007','message');
select public.send_meeting_chat_message('11000000-0000-4000-8000-000000000001','다섯 번째','51000000-0000-4000-8000-000000000008','message');
select chat_qa.reject($$select public.send_meeting_chat_message('11000000-0000-4000-8000-000000000001','여섯 번째','51000000-0000-4000-8000-000000000009','message')$$,'PT429','sixth distinct send in ten seconds denied');

-- A fresh operator isolates same-UUID kind mismatch from announcement and rate checks.
select set_config('request.jwt.claims','{"sub":"31000000-0000-4000-8000-000000000008","role":"authenticated"}',false) is not null as ignored \gset
select chat_qa.ok((public.get_meeting_chat_access('11000000-0000-4000-8000-000000000001')->>'can_write')::boolean,'fresh active approved operator is eligible');
select public.send_meeting_chat_message('11000000-0000-4000-8000-000000000001','운영 본문','51000000-0000-4000-8000-000000000013','message');
select chat_qa.reject($$select public.send_meeting_chat_message('11000000-0000-4000-8000-000000000001','운영 본문','51000000-0000-4000-8000-000000000013','announcement')$$,'PT409','idempotency uuid kind mismatch denied');

-- Read cursors are monotonic even when an older client races a newer one.
select set_config('request.jwt.claims','{"sub":"31000000-0000-4000-8000-000000000004","role":"authenticated"}',false) is not null as ignored \gset
select public.mark_meeting_chat_read('11000000-0000-4000-8000-000000000001','2099-12-19 09:00:00+09');
select public.mark_meeting_chat_read('11000000-0000-4000-8000-000000000001','2099-12-19 08:00:00+09');
reset role; reset session authorization;
select chat_qa.ok((select count(*)=1 from public.meeting_chat_messages where client_message_id='51000000-0000-4000-8000-000000000004'),'idempotent retry stores one row');
select chat_qa.ok((select last_read_at='2099-12-19 09:00:00+09'::timestamptz from public.meeting_chat_read_states where meeting_id='11000000-0000-4000-8000-000000000001' and auth_user_id='31000000-0000-4000-8000-000000000004'),'read cursor never moves backward');

-- Cancellation is fail-closed even while the same JWT and attendance rows exist.
update public.saturday_meetings set status='cancelled' where id='11000000-0000-4000-8000-000000000001';
set session authorization authenticator; set role authenticated;
set request.headers='{"x-client-info":"baeruri-web/meeting-v2-20261107"}';
select set_config('request.jwt.claims','{"sub":"31000000-0000-4000-8000-000000000004","role":"authenticated"}',false) is not null as ignored \gset
select chat_qa.reject($$select public.list_meeting_chat_messages('11000000-0000-4000-8000-000000000001',null,null,50)$$,'42501','cancelled meeting denied');

-- Revocation with unchanged JWT immediately denies and callers cannot retain stale data.
reset role; reset session authorization;
update public.saturday_meetings set status='open' where id='11000000-0000-4000-8000-000000000001';
update public.guest_applications set status='rejected',confirmed_at=null where member_id='21000000-0000-4000-8000-000000000004';
update public.attendance set attendance_type='cancelled',checked_in=false where member_id='21000000-0000-4000-8000-000000000004' and meeting_id='11000000-0000-4000-8000-000000000001';
set session authorization authenticator; set role authenticated;
set request.headers='{"x-client-info":"baeruri-web/meeting-v2-20261107"}';
select set_config('request.jwt.claims','{"sub":"31000000-0000-4000-8000-000000000004","role":"authenticated"}',false) is not null as ignored \gset
select chat_qa.reject($$select public.list_meeting_chat_messages('11000000-0000-4000-8000-000000000001',null,null,50)$$,'42501','revoked guest denied with unchanged JWT');

reset role; reset session authorization;
rollback;
