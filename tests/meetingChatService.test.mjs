import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const calls = [];
let result = null;
let rpcError = null;
let channelName = '';
let channelOptions = null;
let statusHandler = null;
let removedChannel = null;
const registrations = [];
const channel = {
  on(type, filter, handler) { registrations.push({ type, filter, handler }); return this; },
  subscribe(handler) { statusHandler = handler; return this; },
};
globalThis.__meetingChatSupabase = {
  rpc: async (name, args) => { calls.push({ name, args }); return { data: result, error: rpcError }; },
  channel: (name, options) => { channelName = name; channelOptions = options; return channel; },
  removeChannel: async (candidate) => { removedChannel = candidate; },
};

const source = (await readFile(new URL('../src/services/meetingChat.js', import.meta.url), 'utf8'))
  .replace('import { supabase } from "../lib/supabase";', 'const supabase=globalThis.__meetingChatSupabase;');
const service = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);

test('RPC adapter uses only authorized chat functions and stable cursor arguments', async () => {
  result = [];
  await service.fetchMeetingChatMessages({ meetingId: 'meeting', before: { createdAt: '2026-11-11T00:00:00Z', id: 'cursor' }, limit: 25 });
  assert.deepEqual(calls.at(-1), {
    name: 'list_meeting_chat_messages',
    args: { p_meeting_id: 'meeting', p_before_created_at: '2026-11-11T00:00:00Z', p_before_id: 'cursor', p_limit: 25 },
  });
  assert.doesNotMatch(source, /\.from\s*\(\s*['"]meeting_chat_/);
});

test('send preserves one caller-generated idempotency key and maps the RPC arguments', async () => {
  result = { id: 'message', created_at: '2026-11-11T00:00:00Z', message_kind: 'message' };
  await service.sendMeetingChatMessage({ meetingId: 'meeting', body: ' 안녕하세요 ', clientMessageId: 'client-id', messageKind: 'message' });
  assert.deepEqual(calls.at(-1), {
    name: 'send_meeting_chat_message',
    args: { p_meeting_id: 'meeting', p_body: ' 안녕하세요 ', p_client_message_id: 'client-id', p_message_kind: 'message' },
  });
});

test('private broadcast subscription listens once and removes the exact channel', async () => {
  registrations.length = 0;
  const events = [];
  const statuses = [];
  const subscription = service.subscribeMeetingChat({ meetingId: 'meeting', onInvalidation: (event) => events.push(event), onStatus: (status) => statuses.push(status) });
  assert.equal(channelName, 'meeting:meeting:chat');
  assert.deepEqual(channelOptions, { config: { private: true } });
  assert.deepEqual(registrations.map(({ type, filter }) => ({ type, filter })), [
    { type: 'broadcast', filter: { event: 'meeting_chat_changed' } },
  ]);
  registrations[0].handler({ payload: { meeting_id: 'meeting', event: 'access_changed' } });
  statusHandler('SUBSCRIBED');
  assert.equal(events.length, 1);
  assert.deepEqual(statuses, ['SUBSCRIBED']);
  await subscription.stop();
  assert.equal(removedChannel, channel);
});

test('permission and expiry errors are mapped without exposing server details', () => {
  assert.equal(service.isMeetingChatAccessLoss({ code: '42501' }), true);
  assert.equal(service.isMeetingChatAccessLoss({ code: '55000', message: 'MEETING_CHAT_READ_ONLY' }), false);
  assert.match(service.getMeetingChatErrorMessage({ code: '42501', message: 'private row detail' }), /권한|참석/);
  assert.match(service.getMeetingChatErrorMessage({ code: 'PT429' }), /잠시/);
  assert.doesNotMatch(service.getMeetingChatErrorMessage({ message: 'secret database detail' }), /secret/);
  assert.equal(service.isMeetingChatRetryable({ code: '42501' }), false);
  assert.equal(service.isMeetingChatRetryable({ code: '55000' }), false);
  assert.equal(service.isMeetingChatRetryable(new TypeError('network unavailable')), true);
});

test('RPC errors are propagated for the state machine to revoke cached content', async () => {
  rpcError = { code: '42501', message: 'MEETING_CHAT_ACCESS_DENIED' };
  await assert.rejects(service.fetchMeetingChatAccess('meeting'), (error) => error.code === '42501');
  rpcError = null;
});

test('pagination failure remains an error and is mapped without leaking server detail', async () => {
  rpcError = { code: '57014', message: 'private pagination failure' };
  await assert.rejects(
    service.fetchMeetingChatMessages({ meetingId: 'meeting', before: { createdAt: '2026-11-11T00:00:00Z', id: 'cursor' } }),
    (error) => error.code === '57014',
  );
  assert.doesNotMatch(service.getMeetingChatErrorMessage(rpcError), /private|pagination/);
  rpcError = null;
});

test('operator delete failure remains an error and uses the user-readable mapping', async () => {
  rpcError = { code: '42501', message: 'private operator policy' };
  await assert.rejects(service.deleteMeetingChatMessage({ meetingId: 'meeting', messageId: 'message' }), (error) => error.code === '42501');
  assert.match(service.getMeetingChatErrorMessage(rpcError), /권한|참석/);
  assert.deepEqual(calls.at(-1), {
    name: 'delete_meeting_chat_message',
    args: { p_meeting_id: 'meeting', p_message_id: 'message' },
  });
  rpcError = null;
});
