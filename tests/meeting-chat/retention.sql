\set ON_ERROR_STOP on
begin;

create schema chat_retention_qa;
create function chat_retention_qa.ok(condition boolean, label text) returns void language plpgsql as $$
begin
  if condition is distinct from true then raise exception 'FAIL: %', label; end if;
  raise notice 'PASS: %', label;
end $$;
grant usage on schema chat_retention_qa to authenticated;
grant execute on all functions in schema chat_retention_qa to authenticated;
create or replace function baeruri_chat_private.current_time()
returns timestamptz language sql stable security definer set search_path='' as $$
  select current_setting('baeruri.chat_test_now', false)::timestamptz
$$;
select set_config('baeruri.chat_test_now','2099-12-20 17:59:59+09',false);

-- This scenario is deliberately superuser-seeded: it distinguishes API visibility
-- from physical purge and proves non-chat business tables are untouched.
insert into auth.users(id) values('32000000-0000-4000-8000-000000000001');
insert into auth.identities(user_id,provider) values('32000000-0000-4000-8000-000000000001','kakao');
insert into public.members(id,auth_user_id,name,level,gender,birth_year,avatar_path,member_type,role,approval_status,status)
values('22000000-0000-4000-8000-000000000001','32000000-0000-4000-8000-000000000001','보관회원','C','female',1990,'synthetic/retention','non_sponsor','member','approved','active');

insert into public.saturday_meetings(id,meeting_date,title,start_time,end_time,capacity,court_count,status)
values
 ('12000000-0000-4000-8000-000000000001','2099-12-19','만료 경계','15:00','18:00',12,2,'finished'),
 ('12000000-0000-4000-8000-000000000003','2099-12-21','미래 정모','10:00','13:00',12,2,'open');
insert into public.attendance(meeting_id,member_id,attendance_type,checked_in)
select id,'22000000-0000-4000-8000-000000000001','attending',false from public.saturday_meetings where id in
 ('12000000-0000-4000-8000-000000000001','12000000-0000-4000-8000-000000000003');

insert into public.meeting_chat_messages(id,meeting_id,sender_auth_user_id,sender_member_id,sender_display_name,message_kind,body,client_message_id,created_at)
values
 ('52000000-0000-4000-8000-000000000001','12000000-0000-4000-8000-000000000001','32000000-0000-4000-8000-000000000001','22000000-0000-4000-8000-000000000001','보관회원','message','만료 직전','53000000-0000-4000-8000-000000000001',now()-interval '1 day'),
 ('52000000-0000-4000-8000-000000000003','12000000-0000-4000-8000-000000000003','32000000-0000-4000-8000-000000000001','22000000-0000-4000-8000-000000000001','보관회원','message','미래','53000000-0000-4000-8000-000000000003',now());
insert into public.meeting_chat_read_states(meeting_id,auth_user_id,last_read_at)
select meeting_id,'32000000-0000-4000-8000-000000000001',now() from public.meeting_chat_messages;

create temporary table chat_retention_qa_before as
select
 (select md5(coalesce(jsonb_agg(to_jsonb(t) order by t.id)::text,'[]')) from auth.users t) users_hash,
 (select md5(coalesce(jsonb_agg(to_jsonb(t) order by t.id)::text,'[]')) from public.members t) members_hash,
 (select md5(coalesce(jsonb_agg(to_jsonb(t) order by t.id)::text,'[]')) from public.saturday_meetings t) meetings_hash,
 (select md5(coalesce(jsonb_agg(to_jsonb(t) order by t.id)::text,'[]')) from public.attendance t) attendance_hash,
 (select md5(coalesce(jsonb_agg(to_jsonb(t) order by t.id)::text,'[]')) from public.guest_applications t) applications_hash,
 (select md5(coalesce(jsonb_agg(to_jsonb(t) order by t.id)::text,'[]')) from public.fee_payments t) payments_hash,
 (select md5(coalesce(jsonb_agg(to_jsonb(t) order by t.id)::text,'[]')) from public.court_matches t) matches_hash;

set session authorization authenticator; set role authenticated;
set request.headers='{"x-client-info":"baeruri-web/meeting-v2-20261107"}';
select set_config('request.jwt.claims','{"sub":"32000000-0000-4000-8000-000000000001","role":"authenticated"}',false) is not null as ignored \gset
select chat_retention_qa.ok(jsonb_array_length(public.list_meeting_chat_messages('12000000-0000-4000-8000-000000000001',null,null,50))=1,'read allowed before exact 24h cutoff');
select chat_retention_qa.ok((public.get_meeting_chat_access('12000000-0000-4000-8000-000000000001')->>'can_write')::boolean=false,'write denied immediately after meeting end');
reset role; reset session authorization;

select set_config('baeruri.chat_test_now','2099-12-20 18:00:00+09',false);
set session authorization authenticator; set role authenticated;
set request.headers='{"x-client-info":"baeruri-web/meeting-v2-20261107"}';
select set_config('request.jwt.claims','{"sub":"32000000-0000-4000-8000-000000000001","role":"authenticated"}',false) is not null as ignored \gset
select chat_retention_qa.ok((public.get_meeting_chat_access('12000000-0000-4000-8000-000000000001')->>'can_read')::boolean=false,'read denied at exact 24h cutoff even before purge');
reset role; reset session authorization;

select public.purge_expired_meeting_chats();
select chat_retention_qa.ok(not exists(select 1 from public.meeting_chat_messages where meeting_id='12000000-0000-4000-8000-000000000001'),'expired messages purged');
select chat_retention_qa.ok(not exists(select 1 from public.meeting_chat_read_states where meeting_id='12000000-0000-4000-8000-000000000001'),'expired read state purged');
select chat_retention_qa.ok((select count(*)=1 from public.meeting_chat_messages),'unexpired messages retained');
select chat_retention_qa.ok((select count(*)=1 from public.meeting_chat_read_states),'unexpired read states retained');
select chat_retention_qa.ok(exists(
 select 1 from chat_retention_qa_before b where
  b.users_hash=(select md5(coalesce(jsonb_agg(to_jsonb(t) order by t.id)::text,'[]')) from auth.users t) and
  b.members_hash=(select md5(coalesce(jsonb_agg(to_jsonb(t) order by t.id)::text,'[]')) from public.members t) and
  b.meetings_hash=(select md5(coalesce(jsonb_agg(to_jsonb(t) order by t.id)::text,'[]')) from public.saturday_meetings t) and
  b.attendance_hash=(select md5(coalesce(jsonb_agg(to_jsonb(t) order by t.id)::text,'[]')) from public.attendance t) and
  b.applications_hash=(select md5(coalesce(jsonb_agg(to_jsonb(t) order by t.id)::text,'[]')) from public.guest_applications t) and
  b.payments_hash=(select md5(coalesce(jsonb_agg(to_jsonb(t) order by t.id)::text,'[]')) from public.fee_payments t) and
  b.matches_hash=(select md5(coalesce(jsonb_agg(to_jsonb(t) order by t.id)::text,'[]')) from public.court_matches t)
),'purge leaves all business data unchanged');

rollback;
