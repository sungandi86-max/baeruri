import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const source = await readFile(new URL('../src/hooks/useMeetingChat.js', import.meta.url), 'utf8');
const hook = await import('../src/utils/meetingChatState.js');

test('message merge deduplicates by id and keeps stable chronological order', () => {
  const merged = hook.mergeMeetingChatMessages(
    [{ id: 'b', created_at: '2026-11-11T00:00:02Z' }],
    [{ id: 'a', created_at: '2026-11-11T00:00:01Z' }, { id: 'b', created_at: '2026-11-11T00:00:02Z', body: 'latest' }],
  );
  assert.deepEqual(merged.map(({ id }) => id), ['a', 'b']);
  assert.equal(merged[1].body, 'latest');
});

test('pagination reports another page only when the server fills the requested page', () => {
  assert.equal(hook.hasMoreMeetingChatMessages(Array.from({ length: 50 })), true);
  assert.equal(hook.hasMoreMeetingChatMessages(Array.from({ length: 49 })), false);
  assert.equal(hook.hasMoreMeetingChatMessages([], 50), false);
});

test('coordinator owns one scope, removes old channel, and drops stale responses', async () => {
  const pending = new Map();
  const stops = [];
  const snapshots = [];
  const api = {
    fetchMeetingChatAccess: (meetingId) => new Promise((resolve) => pending.set(`access:${meetingId}`, resolve)),
    fetchMeetingChatMessages: ({ meetingId }) => new Promise((resolve) => pending.set(`messages:${meetingId}`, resolve)),
    fetchMeetingChatUnreadCount: async () => 0,
    subscribeMeetingChat: ({ meetingId }) => ({ stop: async () => stops.push(meetingId) }),
    isMeetingChatAccessLoss: () => false,
    getMeetingChatErrorMessage: () => '오류',
  };
  const coordinator = hook.createMeetingChatCoordinator({ api, onSnapshot: (snapshot) => snapshots.push(snapshot), onStatus: () => {} });
  const refreshA = coordinator.activate({ meetingId: 'A', authUserId: 'user', enabled: true });
  pending.get('access:A')({ can_read: true, can_write: true });
  await Promise.resolve();
  const refreshB = coordinator.activate({ meetingId: 'B', authUserId: 'user', enabled: true });
  pending.get('access:B')({ can_read: true, can_write: true });
  await Promise.resolve();
  pending.get('messages:A')([{ id: 'old', created_at: '1' }]);
  pending.get('messages:B')([{ id: 'new', created_at: '2' }]);
  await Promise.all([refreshA, refreshB]);
  assert.deepEqual(stops, ['A']);
  assert.deepEqual(snapshots.at(-1).messages.map(({ id }) => id), ['new']);
  await coordinator.stop();
  assert.deepEqual(stops, ['A', 'B']);
});

test('SUBSCRIBED and opaque invalidations refetch to recover reconnect gaps', async () => {
  let status;
  let invalidation;
  let loads = 0;
  const api = {
    fetchMeetingChatAccess: async () => ({ can_read: true, can_write: true }),
    fetchMeetingChatMessages: async () => { loads += 1; return []; },
    fetchMeetingChatUnreadCount: async () => 0,
    subscribeMeetingChat: ({ onInvalidation, onStatus }) => { invalidation = onInvalidation; status = onStatus; return { stop: async () => {} }; },
    isMeetingChatAccessLoss: () => false,
    getMeetingChatErrorMessage: () => '오류',
  };
  const coordinator = hook.createMeetingChatCoordinator({ api, onSnapshot: () => {}, onStatus: () => {} });
  await coordinator.activate({ meetingId: 'M', authUserId: 'U', enabled: true });
  status('SUBSCRIBED');
  await coordinator.whenIdle();
  invalidation({ payload: { meeting_id: 'M', event: 'access_changed' } });
  await coordinator.whenIdle();
  assert.equal(loads, 3);
  await coordinator.stop();
});

test('late status from a removed channel cannot corrupt the new meeting state', async () => {
  const statuses = [];
  const handlers = new Map();
  const api = {
    fetchMeetingChatAccess: async () => ({ can_read: true, can_write: true }),
    fetchMeetingChatMessages: async () => [],
    fetchMeetingChatUnreadCount: async () => 0,
    subscribeMeetingChat: ({ meetingId, onStatus }) => { handlers.set(meetingId, onStatus); return { stop: async () => {} }; },
    isMeetingChatAccessLoss: () => false,
    getMeetingChatErrorMessage: () => '오류',
  };
  const coordinator = hook.createMeetingChatCoordinator({ api, onSnapshot: () => {}, onStatus: (status) => statuses.push(status) });
  await coordinator.activate({ meetingId: 'A', authUserId: 'U', enabled: true });
  await coordinator.activate({ meetingId: 'B', authUserId: 'U', enabled: true });
  handlers.get('A')('CHANNEL_ERROR');
  handlers.get('B')('SUBSCRIBED');
  await coordinator.whenIdle();
  assert.deepEqual(statuses, ['connected']);
  await coordinator.stop();
});

test('permission loss clears cached messages and stops the subscription', async () => {
  let denied = false;
  let stopped = 0;
  const snapshots = [];
  const api = {
    fetchMeetingChatAccess: async () => {
      if (denied) throw { code: '42501' };
      return { can_read: true, can_write: true };
    },
    fetchMeetingChatMessages: async () => [{ id: 'secret', created_at: '1' }],
    fetchMeetingChatUnreadCount: async () => 0,
    subscribeMeetingChat: () => ({ stop: async () => { stopped += 1; } }),
    isMeetingChatAccessLoss: (error) => error?.code === '42501',
    getMeetingChatErrorMessage: () => '참석 권한이 없습니다.',
  };
  const coordinator = hook.createMeetingChatCoordinator({ api, onSnapshot: (snapshot) => snapshots.push(snapshot), onStatus: () => {} });
  await coordinator.activate({ meetingId: 'M', authUserId: 'U', enabled: true });
  denied = true;
  await coordinator.refresh();
  assert.deepEqual(snapshots.at(-1).messages, []);
  assert.equal(snapshots.at(-1).access.can_read, false);
  assert.equal(stopped, 1);
});

test('central operation error handling revokes 42501 and refreshes 55000 into read-only access', async () => {
  let stopped = 0;
  let access = { can_read: true, can_write: true };
  const snapshots = [];
  const api = {
    fetchMeetingChatAccess: async () => access,
    fetchMeetingChatMessages: async () => [{ id: 'kept', meeting_id: 'M', created_at: '1' }],
    fetchMeetingChatUnreadCount: async () => 2,
    subscribeMeetingChat: () => ({ stop: async () => { stopped += 1; } }),
    isMeetingChatAccessLoss: (error) => error?.code === '42501',
    getMeetingChatErrorMessage: (error) => error?.code === '42501' ? '권한 없음' : '읽기 전용',
  };
  const coordinator = hook.createMeetingChatCoordinator({ api, onSnapshot: (snapshot) => snapshots.push(snapshot), onStatus: () => {} });
  await coordinator.activate({ meetingId: 'M', authUserId: 'U', enabled: true });
  await coordinator.handleOperationError({ code: '42501' });
  assert.equal(stopped, 1);
  assert.deepEqual(snapshots.at(-1), {
    access: { can_read: false, can_write: false, actor_kind: 'none', reason: 'unavailable' },
    messages: [], unread: 0, hasMore: false, error: '권한 없음', loading: false,
  });

  access = { can_read: true, can_write: false };
  await coordinator.activate({ meetingId: 'M', authUserId: 'U', enabled: true });
  await coordinator.handleOperationError({ code: '55000' });
  assert.equal(snapshots.at(-1).access.can_write, false);
  assert.deepEqual(snapshots.at(-1).messages.map(({ id }) => id), ['kept']);
  await coordinator.stop();
});

test('denied access preserves the server reason while clearing content and stopping realtime', async () => {
  let stopped = 0;
  const snapshots = [];
  const denied = { can_read: false, can_write: false, actor_kind: 'guest', reason: 'guest_window_not_open' };
  const api = {
    fetchMeetingChatAccess: async () => denied,
    fetchMeetingChatMessages: async () => { throw new Error('must not load'); },
    fetchMeetingChatUnreadCount: async () => 9,
    subscribeMeetingChat: () => ({ stop: async () => { stopped += 1; } }),
    isMeetingChatAccessLoss: () => false,
    getMeetingChatErrorMessage: () => '아직 입장할 수 없어요.',
  };
  const coordinator = hook.createMeetingChatCoordinator({ api, onSnapshot: (snapshot) => snapshots.push(snapshot), onStatus: () => {} });
  await coordinator.activate({ meetingId: 'M', authUserId: 'G', enabled: true });
  assert.equal(stopped, 1); assert.deepEqual(snapshots.at(-1).access, denied);
  assert.equal(snapshots.at(-1).access.reason, 'guest_window_not_open'); assert.deepEqual(snapshots.at(-1).messages, []);
  assert.equal(snapshots.at(-1).hasMore, false);
});

test('operation revoke invalidates an in-flight refresh before it can repopulate cleared messages', async () => {
  let releaseMessages;
  const snapshots = [];
  const api = {
    fetchMeetingChatAccess: async () => ({ can_read: true, can_write: true }),
    fetchMeetingChatMessages: () => new Promise((resolve) => { releaseMessages = resolve; }),
    fetchMeetingChatUnreadCount: async () => 1,
    subscribeMeetingChat: () => ({ stop: async () => {} }),
    isMeetingChatAccessLoss: (error) => error?.code === '42501',
    getMeetingChatErrorMessage: () => '권한 없음',
  };
  const coordinator = hook.createMeetingChatCoordinator({ api, onSnapshot: (snapshot) => snapshots.push(snapshot), onStatus: () => {} });
  const refresh = coordinator.activate({ meetingId: 'M', authUserId: 'U', enabled: true });
  await Promise.resolve(); await coordinator.handleOperationError({ code: '42501' });
  releaseMessages([{ id: 'must-not-return', meeting_id: 'M', created_at: '1' }]);
  await refresh;
  assert.deepEqual(snapshots.at(-1).messages, []); assert.equal(snapshots.at(-1).access.can_read, false);
});

test('send action reuses its UUID only for retry and never adds a rejected optimistic row', async () => {
  let attempts = 0;
  const ids = [];
  const action = hook.createMeetingChatSendAction({
    createId: () => 'fixed-client-id',
    send: async (request) => { attempts += 1; ids.push(request.clientMessageId); if (attempts === 1) throw new Error('transport'); return { id: 'server-row' }; },
  });
  const failed = await action.run({ meetingId: 'M', body: 'hello', messageKind: 'message' });
  assert.equal(failed.ok, false);
  const retried = await action.retry();
  assert.equal(retried.ok, true);
  assert.deepEqual(ids, ['fixed-client-id', 'fixed-client-id']);
  assert.equal(action.pending(), null);
});

test('send action suppresses a duplicate click without replacing its idempotency key', async () => {
  let resolve;
  let ids = 0;
  const action = hook.createMeetingChatSendAction({
    createId: () => `id-${++ids}`,
    send: () => new Promise((done) => { resolve = done; }),
  });
  const first = action.run({ meetingId: 'M', body: 'hello', messageKind: 'message' });
  const duplicate = await action.run({ meetingId: 'M', body: 'hello', messageKind: 'message' });
  assert.equal(duplicate.ok, false);
  assert.equal(action.pending().clientMessageId, 'id-1');
  resolve({ id: 'server-row' });
  assert.equal((await first).ok, true);
  assert.equal(ids, 1);
});

test('non-transport failure clears retry state while transport failure remains retryable', async () => {
  let error = { code: '42501' };
  const action = hook.createMeetingChatSendAction({
    createId: () => 'id',
    canRetry: (candidate) => candidate instanceof TypeError,
    send: async () => { throw error; },
  });
  await action.run({ meetingId: 'M', body: 'hello', messageKind: 'message' });
  assert.equal(action.pending(), null);
  error = new TypeError('network');
  await action.run({ meetingId: 'M', body: 'hello', messageKind: 'message' });
  assert.equal(action.pending().clientMessageId, 'id');
  action.clear();
  assert.equal(action.pending(), null);
});

test('operation scope rejects a send response after account or meeting switch', () => {
  const scope = hook.createMeetingChatOperationScope();
  const firstMeeting = scope.enter();
  assert.equal(scope.isCurrent(firstMeeting), true);
  const nextMeeting = scope.enter();
  assert.equal(scope.isCurrent(firstMeeting), false);
  assert.equal(scope.isCurrent(nextMeeting), true);
});

test('hook resets pending and busy state on activation and bypasses finishSend for duplicate busy clicks', () => {
  const reset = source.indexOf('setState(initialState())');
  const activation = source.indexOf('sendAction.current = createMeetingChatSendAction', reset);
  assert.ok(reset >= 0 && reset < activation);
  const duplicateGuard = source.indexOf('if (sendAction.current.busy())');
  const finish = source.indexOf('return finishSend(sendAction.current.run', duplicateGuard);
  assert.ok(duplicateGuard >= 0 && finish > duplicateGuard);
});

test('hook routes every RPC operation failure through the centralized handler', () => {
  assert.equal((source.match(/handleOperationError\(error\)/g) || []).length, 4);
  assert.match(source, /if \(handling\.accessLost\) sendAction\.current\.clear\(\)/);
  assert.match(source, /result\.error\?\.code === "55000"/);
  assert.match(source, /else setState\(\(current\) => \(\{ \.\.\.current, error: handling\.message \}\)\)/);
  assert.match(source, /if \(!operationScope\.current\.isCurrent\(scopeVersion\)\) return false/);
});

test('hook exposes and honors hasMore so an empty page cannot be requested repeatedly', () => {
  assert.match(source, /if \(!state\.hasMore \|\| loadingOlder\.current\) return \[\]/);
  assert.match(source, /loadingOlder\.current = true/);
  assert.match(source, /loadingOlder\.current = false/);
  assert.match(source, /hasMore: hasMoreMeetingChatMessages\(older\)/);
  assert.match(source, /limit: MEETING_CHAT_PAGE_SIZE/);
});
