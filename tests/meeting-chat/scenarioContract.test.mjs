import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const security = readFileSync(new URL('./security.sql', import.meta.url), 'utf8');
const retention = readFileSync(new URL('./retention.sql', import.meta.url), 'utf8');
const occurrences = (text, expression) => [...text.matchAll(expression)].length;

test('security scenario installs and uses a private deterministic server-clock seam', () => {
  assert.match(security, /create\s+or\s+replace\s+function\s+baeruri_chat_private\.current_time\s*\(\s*\)/i);
  assert.match(security, /current_setting\s*\(\s*'baeruri\.chat_test_now'\s*,\s*false\s*\)/i);
  for (const instant of [
    '2099-12-19 08:59:00+09',
    '2099-12-19 09:00:00+09',
    '2099-12-21 00:59:59+09',
    '2099-12-21 01:00:00+09',
  ]) assert.match(security, new RegExp(`set_config\\('baeruri\\.chat_test_now','${instant.replaceAll('+', '\\+')}'`));
  assert.doesNotMatch(security, /clock_timestamp\s*\(\)/i);
});

test('security scenario executes the access matrix rather than cataloguing labels', () => {
  assert.ok(occurrences(security, /set_config\('request\.jwt\.claims'/g) >= 13);
  assert.match(security, /get_meeting_chat_access\('11000000-0000-4000-8000-000000000001'\)->>'can_write'/);
  assert.ok(occurrences(security, /chat_qa\.reject\(\$\$select public\.list_meeting_chat_messages/g) >= 7);
  assert.match(security, /update public\.guest_applications set status='rejected'[^;]+member_id='21000000-0000-4000-8000-000000000005'/s);
  assert.match(security, /update public\.attendance set attendance_type='cancelled'[^;]+member_id='21000000-0000-4000-8000-000000000004'/s);
  assert.match(security, /update public\.saturday_meetings set status='cancelled'/);
  assert.match(security, /'21000000-0000-4000-8000-000000000008','31000000-0000-4000-8000-000000000009','대표운영진'[^;]+'representative_operator','approved','active',true\)/s);
  const attendanceSeed = security.match(/insert into public\.attendance\([\s\S]*?;/i)?.[0] ?? '';
  assert.ok(attendanceSeed);
  assert.doesNotMatch(attendanceSeed, /21000000-0000-4000-8000-000000000008/);
  assert.match(security, /"sub":"31000000-0000-4000-8000-000000000009"[^;]+get_meeting_chat_access\('11000000-0000-4000-8000-000000000001'\)->>'can_write'/s);
  assert.match(security, /'11000000-0000-4000-8000-000000000004','2099-12-22','영시간 정모','12:00','12:00'/);
  const equalClock = security.indexOf("set_config('baeruri.chat_test_now','2099-12-22 12:00:00+09'");
  const equalAccess = security.indexOf("get_meeting_chat_access('11000000-0000-4000-8000-000000000004')->>'can_write')::boolean=false", equalClock);
  assert.ok(equalClock > 0 && equalAccess > equalClock);
});

test('security scenario executes malformed, direct-access, idempotency and rate assertions', () => {
  assert.match(security, /send_meeting_chat_message\([^;]+repeat\('가',1001\)/s);
  assert.match(security, /chat_qa\.reject\(\$\$select \* from public\.meeting_chat_messages\$\$,'42501'/);
  for (const verb of ['insert into', 'update', 'delete from']) {
    assert.match(security, new RegExp(`chat_qa\\.reject\\(\\$\\$${verb} public\\.meeting_chat_messages`, 'i'));
  }
  assert.equal(occurrences(security, /'51000000-0000-4000-8000-000000000004','message'/g), 3);
  assert.match(security, /select count\(\*\)=1 from public\.meeting_chat_messages where client_message_id='51000000-0000-4000-8000-000000000004'/);
  assert.match(security, /chat_qa\.reject\([^;]+'51000000-0000-4000-8000-000000000009'[^;]+,'PT429'/s);
  assert.match(
    security,
    /"sub":"31000000-0000-4000-8000-000000000004"[^;]+mark_meeting_chat_read\('11000000-0000-4000-8000-000000000001','2099-12-19 09:00:00\+09'\)/s,
    'monotonic read-cursor fixture must write and assert the same guest identity',
  );
  assert.match(security, /last_read_at='2099-12-19 09:00:00\+09'::timestamptz/);
});

test('malformed UUID, kind, pagination, null id and idempotency conflicts execute with exact errors', () => {
  const requiredRejects = [
    [/list_meeting_chat_messages\('malformed-uuid',null,null,50\)\$\$,'22P02'/, 'malformed meeting UUID'],
    [/list_meeting_chat_messages\([^;]+,null,null,0\)\$\$,'22023'/, 'zero limit'],
    [/list_meeting_chat_messages\([^;]+,null,null,51\)\$\$,'22023'/, 'oversized limit'],
    [/list_meeting_chat_messages\([^;]+,'2099-12-19 08:00:00\+09','malformed-cursor',50\)\$\$,'22P02'/, 'malformed cursor UUID'],
    [/list_meeting_chat_messages\([^;]+,null,'51000000-0000-4000-8000-000000000099',50\)\$\$,'22023'/, 'partial cursor'],
    [/send_meeting_chat_message\([^;]+,'본문',null,'message'\)\$\$,'22023'/, 'null client message id'],
    [/send_meeting_chat_message\([^;]+,'51000000-0000-4000-8000-000000000014','invalid_kind'\)\$\$,'22023'/, 'invalid kind'],
    [/send_meeting_chat_message\([^;]+,'다른 본문','51000000-0000-4000-8000-000000000004','message'\)\$\$,'PT409'/, 'same UUID different body'],
    [/send_meeting_chat_message\([^;]+,'운영 본문','51000000-0000-4000-8000-000000000013','announcement'\)\$\$,'PT409'/, 'same UUID different kind'],
  ];
  for (const [expression, name] of requiredRejects) assert.match(security, expression, name);
  assert.match(security, /from generate_series\(1,9\)i/);
  assert.match(security, /insert into auth\.identities\(user_id,provider\) select id,'kakao' from auth\.users/);
  assert.match(security, /'21000000-0000-4000-8000-000000000007','31000000-0000-4000-8000-000000000008','새운영진'[^;]+'operator','approved','active',true\)/s);
  const actor = security.indexOf('"sub":"31000000-0000-4000-8000-000000000008"');
  const eligibility = security.indexOf("get_meeting_chat_access('11000000-0000-4000-8000-000000000001')->>'can_write'", actor);
  const accepted = security.indexOf("'운영 본문','51000000-0000-4000-8000-000000000013','message'", eligibility);
  const conflict = security.indexOf("'운영 본문','51000000-0000-4000-8000-000000000013','announcement'", accepted);
  assert.ok(actor > 0 && eligibility > actor && accepted > eligibility && conflict > accepted);
});

test('announcement authorization is evaluated before actor rate-limit state exists', () => {
  const authorization = security.indexOf("'51000000-0000-4000-8000-000000000010','announcement'");
  const firstAcceptedSend = security.indexOf("'51000000-0000-4000-8000-000000000004','message'");
  assert.ok(authorization > 0 && firstAcceptedSend > authorization);
  assert.match(security.slice(authorization - 250, authorization + 250), /chat_qa\.reject\([\s\S]*'42501'/);
});

test('retention scenario uses exact fixed cutoffs and hashes complete business rows', () => {
  assert.match(retention, /grant usage on schema chat_retention_qa to authenticated/i);
  assert.match(retention, /grant execute on all functions in schema chat_retention_qa to authenticated/i);
  assert.match(retention, /set_config\('baeruri\.chat_test_now','2099-12-20 17:59:59\+09'/);
  assert.match(retention, /set_config\('baeruri\.chat_test_now','2099-12-20 18:00:00\+09'/);
  assert.doesNotMatch(retention, /clock_timestamp\s*\(\)/i);
  assert.match(retention, /select public\.purge_expired_meeting_chats\(\)/);
  for (const table of ['auth.users', 'public.members', 'public.saturday_meetings', 'public.attendance', 'public.guest_applications', 'public.fee_payments', 'public.court_matches']) {
    const escaped = table.replace('.', '\\.');
    assert.equal(occurrences(retention, new RegExp(`jsonb_agg\\(to_jsonb\\(t\\) order by t\\.id\\)[^;]+from ${escaped} t`, 'g')), 2, `${table} must be fully hashed before and after purge`);
  }
  assert.match(retention, /not exists\(select 1 from public\.meeting_chat_messages[^;]+\)/);
  assert.match(retention, /not exists\(select 1 from public\.meeting_chat_read_states[^;]+\)/);
});

test('meeting-chat fixtures use collision-resistant unique active meeting dates', () => {
  assert.doesNotMatch(security, /2026-11-(?:14|15|16)/);
  assert.doesNotMatch(retention, /2026-11-(?:14|15|16)/);
  const activeSecurityDates = [...security.matchAll(/'11000000-[^']+','(2099-\d{2}-\d{2})'[^\n]+,'(?:open|scheduled)'\)/g)]
    .map((match) => match[1]);
  assert.equal(activeSecurityDates.length, 3);
  assert.equal(new Set(activeSecurityDates).size, activeSecurityDates.length);
});
