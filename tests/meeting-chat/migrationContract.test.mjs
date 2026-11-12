import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';

const migrationDir = new URL('../../supabase/migrations/', import.meta.url);
const files = readdirSync(migrationDir).filter((name) => name.endsWith('.sql')).sort();
const candidateFiles = files.filter((name) => name > '20261111121000_share_meeting_guest_invite.sql');
const sources = candidateFiles.map((name) => ({ name, sql: readFileSync(new URL(`../../supabase/migrations/${name}`, import.meta.url), 'utf8') }));
const chatSource = sources.find(({ sql }) => /meeting_chat_messages/i.test(sql));

function requireChatMigration() {
  assert.ok(chatSource, 'RED: additive meeting-chat migration after 20261111121000 is required');
  return chatSource.sql;
}

function functionBody(sql, name) {
  const match = sql.match(new RegExp(`create(?:\\s+or\\s+replace)?\\s+function\\s+public\\.${name}\\b[\\s\\S]*?\\$function\\$;|create(?:\\s+or\\s+replace)?\\s+function\\s+public\\.${name}\\b[\\s\\S]*?\\$\\$;`, 'i'));
  assert.ok(match, `missing function ${name}`);
  return match[0];
}

function schemaFunctionBody(sql, schema, name) {
  const match = sql.match(new RegExp(`create(?:\\s+or\\s+replace)?\\s+function\\s+${schema}\\.${name}\\b[\\s\\S]*?\\$function\\$;|create(?:\\s+or\\s+replace)?\\s+function\\s+${schema}\\.${name}\\b[\\s\\S]*?\\$\\$;`, 'i'));
  assert.ok(match, `missing function ${schema}.${name}`);
  return match[0];
}

test('chat migration is additive, RPC-only, and installs table defenses', () => {
  const sql = requireChatMigration();
  assert.match(sql, /create\s+table\s+(?:if\s+not\s+exists\s+)?public\.meeting_chat_messages/i);
  assert.match(sql, /create\s+table\s+(?:if\s+not\s+exists\s+)?public\.meeting_chat_read_states/i);
  assert.match(sql, /alter\s+table\s+public\.meeting_chat_messages\s+enable\s+row\s+level\s+security/i);
  assert.match(sql, /alter\s+table\s+public\.meeting_chat_read_states\s+enable\s+row\s+level\s+security/i);
  assert.match(sql, /revoke\s+all\s+on\s+(?:table\s+)?public\.meeting_chat_messages[^;]*authenticated/i);
  assert.match(sql, /revoke\s+all\s+on\s+(?:table\s+)?public\.meeting_chat_read_states[^;]*authenticated/i);
  assert.match(sql, /execute\s+function\s+public\.guard_client_table_write\(\)/i);
  assert.doesNotMatch(sql, /alter\s+table\s+public\.(members|attendance|fee_payments|court_matches)\s+disable\s+row\s+level\s+security/i);
  assert.doesNotMatch(sql, /drop\s+(?:table|function)[^;]*(members|attendance|fee_payments|court_matches)/i);
});
test('server access helper owns Seoul six-hour and retention boundaries', () => {
  const sql = requireChatMigration();
  assert.match(sql, /Asia\/Seoul/i);
  assert.match(sql, /create(?:\s+or\s+replace)?\s+function\s+baeruri_chat_private\.current_time\s*\(\s*\)/i, 'server time must have one private seam');
  assert.ok((sql.match(/baeruri_chat_private\.current_time\s*\(\s*\)/gi) ?? []).length >= 2, 'authorization must consume the private server clock');
  assert.doesNotMatch(sql, /create(?:\s+or\s+replace)?\s+function\s+public\.[^(]+\([^)]*(?:timestamp|timestamptz)[^)]*\)/i, 'clients must not supply authorization time');
  assert.match(sql, /interval\s+'6\s+hours'/i);
  assert.match(sql, /interval\s+'24\s+hours'/i);
  assert.match(sql, /end_time\s*<\s*start_time[\s\S]{0,180}interval\s+'1\s+day'/i, 'only strictly earlier end times are overnight');
  assert.doesNotMatch(sql, /end_time\s*<=\s*start_time[\s\S]{0,180}interval\s+'1\s+day'/i, 'equal start/end keeps existing zero-length semantics');
  assert.match(sql, /clock_timestamp\s*\(\)/i);
  assert.match(sql, /status\s*(?:=|in)\s*\(?[^;]*(?:cancelled|canceled)/i);
  assert.match(sql, /guest_applications[\s\S]{0,800}(?:approved|attended)/i);
  assert.match(sql, /attendance_type[\s\S]{0,200}attending/i);
  assert.match(sql, /meeting_guest_admissions/i);
  assert.match(sql, /role\s+in\s*\(\s*'operator'\s*,\s*'representative_operator'\s*\)|role\s*=\s*'operator'[\s\S]{0,160}role\s*=\s*'representative_operator'/i, 'both operator roles must access chat without attendance');
  assert.doesNotMatch(sql, /checked_in\s*=\s*true[\s\S]{0,200}interval\s+'6\s+hours'/i);
});

test('message and read contracts enforce identity, size, ordering, idempotency and throttling', () => {
  const sql = requireChatMigration();
  assert.match(sql, /check\s*\([^)]*(?:char_length|length)[^)]*<=\s*1000/i);
  assert.match(sql, /btrim\s*\(body\)|btrim\s*\(p_body\)/i);
  assert.match(sql, /unique\s*\(\s*meeting_id\s*,\s*sender_auth_user_id\s*,\s*client_message_id\s*\)/i);
  assert.match(sql, /client_message_id\s+uuid\s+not\s+null/i);
  assert.match(sql, /message_kind[\s\S]{0,180}check\s*\([^)]*(?:message|announcement)[^)]*\)/i);
  assert.match(sql, /create\s+index[^;]*meeting_id[^;]*created_at[^;]*id/i);
  assert.match(sql, /greatest\s*\([^;]*last_read_at/i);
  const send = functionBody(sql, 'send_meeting_chat_message');
  assert.match(send, /auth\.uid\s*\(\)/i);
  assert.match(send, /10\s+seconds|interval\s+'10\s+seconds'/i);
  assert.match(send, /count\s*\(\s*\*\s*\)[\s\S]{0,300}(?:>=|>)\s*5/i);
  assert.match(send, /PT409/i, 'same idempotency UUID with different payload must conflict');
  const serializeAt = send.search(/pg_advisory_xact_lock|for\s+(?:no\s+key\s+)?update/i);
  const meetingLockAt = send.search(/select[\s\S]{0,240}from\s+public\.saturday_meetings[\s\S]{0,180}where[\s\S]{0,120}(?:id|m\.id)\s*=\s*p_meeting_id[\s\S]{0,120}for\s+(?:no\s+key\s+)?update/i);
  const clockAt = send.search(/now_at\s*:=\s*baeruri_chat_private\.current_time/i);
  const accessAt = send.search(/access\s*:=\s*baeruri_chat_private\.access_for/i);
  const existingAt = send.search(/select\s+\*\s+into\s+existing/i);
  const throttleAt = send.search(/select\s+count\s*\(\s*\*\s*\)/i);
  const eligibilityAt = send.search(/select\s+m\.\*\s+into\s+sender/i);
  const insertAt = send.search(/insert\s+into\s+public\.meeting_chat_messages/i);
  assert.ok(serializeAt >= 0 && serializeAt < meetingLockAt && meetingLockAt < clockAt && clockAt < accessAt && accessAt < existingAt && existingAt < throttleAt && throttleAt < eligibilityAt && eligibilityAt < insertAt, 'sender lock then canonical meeting row lock must precede clock, authorization, idempotency, throttle, eligibility and insert');
  assert.doesNotMatch(send, /p_sender|sender_auth_user_id\s*:=\s*p_/i);
  const list = functionBody(sql, 'list_meeting_chat_messages');
  assert.match(list, /p_limit[\s\S]{0,180}(?:<\s*1|<=\s*0)[\s\S]{0,180}(?:>\s*50|>=\s*51)/i);
  assert.match(list, /p_before_created_at[\s\S]{0,240}p_before_id|p_before_id[\s\S]{0,240}p_before_created_at/i);
});

test('all public chat operations exist with explicit least privilege', () => {
  const sql = requireChatMigration();
  for (const name of [
    'get_meeting_chat_access',
    'list_meeting_chat_rooms',
    'list_meeting_chat_messages',
    'send_meeting_chat_message',
    'mark_meeting_chat_read',
    'get_meeting_chat_unread_count',
    'delete_meeting_chat_message',
    'purge_expired_meeting_chats',
  ]) functionBody(sql, name);
  assert.match(sql, /revoke\s+all\s+on\s+function\s+public\.purge_expired_meeting_chats\([^;]*from\s+public\s*,?\s*anon\s*,?\s*authenticated/i);
  assert.doesNotMatch(sql, /grant\s+execute\s+on\s+function\s+public\.purge_expired_meeting_chats\([^;]*authenticated/i);
});

test('Realtime is private invalidation only and purge is scheduled without changing the publication', () => {
  const sql = requireChatMigration();
  assert.match(sql, /realtime\.messages/i);
  assert.match(sql, /private/i);
  assert.match(sql, /broadcast|realtime\.send/i);
  assert.match(sql, /cron\.schedule/i);
  assert.match(sql, /\*\/15|15\s+minutes/i);
  assert.doesNotMatch(sql, /alter\s+publication\s+supabase_realtime[^;]*meeting_chat_messages/i);
  const wrapper = functionBody(sql, 'can_receive_meeting_chat_realtime');
  assert.match(wrapper, /returns\s+boolean/i);
  assert.match(wrapper, /security\s+definer/i);
  assert.match(wrapper, /baeruri_chat_private\.(?:topic_meeting_id|access_for)/i);
  assert.match(sql, /create\s+policy\s+meeting_chat_realtime_receive[\s\S]{0,700}public\.can_receive_meeting_chat_realtime\s*\(\s*realtime\.topic\s*\(\s*\)\s*\)/i);
  assert.match(sql, /grant\s+execute\s+on\s+function\s+public\.can_receive_meeting_chat_realtime\s*\(\s*text\s*\)\s+to\s+authenticated/i);
  assert.match(sql, /revoke\s+all\s+on\s+all\s+functions\s+in\s+schema\s+baeruri_chat_private\s+from\s+public\s*,\s*anon\s*,\s*authenticated/i);
  assert.doesNotMatch(sql, /grant\s+(?:usage|execute)[^;]*baeruri_chat_private[^;]*authenticated/i);
  const eligibilityBroadcast = schemaFunctionBody(sql, 'baeruri_chat_private', 'broadcast_eligibility_change');
  assert.match(eligibilityBroadcast, /realtime\.send\s*\(/i);
  assert.match(eligibilityBroadcast, /jsonb_build_object\s*\(\s*'meeting_id'\s*,[^,]+,\s*'event'\s*,/i);
  assert.doesNotMatch(eligibilityBroadcast, /\bbody\b|sender|display_name|auth_user_id|member_id|invite|token|email|phone/i);
  for (const [table, triggerPattern] of [
    ['guest_applications', /after\s+insert\s+or\s+update\s+or\s+delete\s+on\s+public\.guest_applications/i],
    ['meeting_guest_admissions', /after\s+insert\s+or\s+update\s+or\s+delete\s+on\s+public\.meeting_guest_admissions/i],
    ['attendance', /after\s+insert\s+or\s+update\s+or\s+delete\s+on\s+public\.attendance/i],
    ['saturday_meetings', /after\s+update\s+of\s+(?=[^;]*\bstatus\b)(?=[^;]*\bmeeting_date\b)(?=[^;]*\bstart_time\b)(?=[^;]*\bend_time\b)[^;]+on\s+public\.saturday_meetings/i],
  ]) {
    assert.match(sql, triggerPattern, `${table} eligibility changes must invalidate cached chat access`);
  }
  assert.ok((sql.match(/execute\s+function\s+baeruri_chat_private\.broadcast_eligibility_change\s*\(\s*\)/gi) ?? []).length >= 4);
  const broadcastFragments = sql.match(/(?:broadcast|realtime\.send)[\s\S]{0,700}/ig) || [];
  assert.ok(broadcastFragments.length > 0);
  for (const fragment of broadcastFragments) {
    assert.doesNotMatch(fragment, /\bbody\b|sender_display_name|sender_auth_user_id|invite.*token/i);
  }
});
