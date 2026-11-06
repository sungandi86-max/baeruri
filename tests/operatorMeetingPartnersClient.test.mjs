import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const calls = [];
const MEETING_ID = '10000000-0000-4000-8000-000000000001';
const REQUESTER_ID = '20000000-0000-4000-8000-000000000001';
const PARTNER_ID = '20000000-0000-4000-8000-000000000002';
const OTHER_ID = '20000000-0000-4000-8000-000000000003';
let payload = {
  revision: 'b'.repeat(32),
  requests: [{
    meeting_id: '10000000-0000-4000-8000-000000000001',
    requester_id: '20000000-0000-4000-8000-000000000001',
    partner_id: null,
    request_version: 2,
    games: 0,
  }],
  participants: [{
    id: '20000000-0000-4000-8000-000000000001',
    name: '합성 회원',
    level: 'D',
    member_type: 'sponsor',
    attendance_type: 'waiting',
    application_status: 'waiting',
    guest_note: null,
  }, {
    id: '20000000-0000-4000-8000-000000000002',
    name: '합성 게스트',
    level: 'C',
    member_type: 'guest',
    attendance_type: 'attending',
    application_status: 'approved',
    guest_note: '원문 유지',
  }],
};
let rpcError = null;
globalThis.__operatorPartnerRpcMock = {
  rpc: async (name, args) => {
    calls.push({ name, args });
    return { data: payload, error: rpcError };
  },
};

const serviceSource = (await readFile(new URL('../src/services/meetingPartners.js', import.meta.url), 'utf8'))
  .replace("import { supabase } from '../lib/supabase';", 'const supabase=globalThis.__operatorPartnerRpcMock;');
const service = await import('data:text/javascript;base64,' + Buffer.from(serviceSource).toString('base64'));

test('existing member RPC contract remains byte-for-byte shaped', async () => {
  await service.saveMeetingPartnerRequest({ meetingId: 'meeting', partnerId: 'partner', version: 4 });
  assert.deepEqual(calls.at(-1), {
    name: 'set_meeting_partner_request',
    args: { target_meeting_id: 'meeting', target_partner_id: 'partner', expected_version: 4 },
  });
});

test('operator context uses separate RPC and preserves canonical guest note/status', async () => {
  const result = await service.fetchOperatorMeetingPartnerContext('meeting');
  assert.equal(calls.at(-1).name, 'get_operator_meeting_partner_context');
  assert.deepEqual(calls.at(-1).args, { target_meeting_id: 'meeting' });
  assert.equal(result.participants[1].guest_note, '원문 유지');
  assert.equal(result.participants[1].application_status, 'approved');
});

test('operator mutation sends explicit requester and CAS version, with null cancellation', async () => {
  payload = [{ meeting_id: MEETING_ID, requester_id: REQUESTER_ID, request_version: 3, partner_id: PARTNER_ID }];
  await service.saveOperatorMeetingPartnerRequest({
    meetingId: MEETING_ID, requesterId: REQUESTER_ID, partnerId: PARTNER_ID, version: 2,
  });
  assert.deepEqual(calls.at(-1), {
    name: 'manage_meeting_partner_request',
    args: {
      target_meeting_id: MEETING_ID,
      target_requester_id: REQUESTER_ID,
      target_partner_id: PARTNER_ID,
      expected_version: 2,
    },
  });
  payload = null;
  assert.equal(await service.saveOperatorMeetingPartnerRequest({
    meetingId: MEETING_ID, requesterId: REQUESTER_ID, partnerId: '', version: 0,
  }), null);
  assert.equal(calls.at(-1).args.target_partner_id, null);
});

test('operator mutation rejects misleading null, identity, partner and version responses', async () => {
  const request = { meetingId: MEETING_ID, requesterId: REQUESTER_ID, partnerId: PARTNER_ID, version: 2 };
  for (const misleading of [
    null,
    { meeting_id: MEETING_ID, requester_id: OTHER_ID, partner_id: PARTNER_ID, request_version: 3 },
    { meeting_id: MEETING_ID, requester_id: REQUESTER_ID, partner_id: OTHER_ID, request_version: 3 },
    { meeting_id: MEETING_ID, requester_id: REQUESTER_ID, partner_id: PARTNER_ID, request_version: 9 },
  ]) {
    payload = misleading;
    await assert.rejects(service.saveOperatorMeetingPartnerRequest(request), /PARTNER_RESPONSE_INVALID/);
  }
});

test('operator mutation accepts an unchanged version only for an exact same-partner no-op', async () => {
  payload = { meeting_id: MEETING_ID, requester_id: REQUESTER_ID, partner_id: PARTNER_ID, request_version: 2 };
  const noOp = await service.saveOperatorMeetingPartnerRequest({
    meetingId: MEETING_ID, requesterId: REQUESTER_ID, currentPartnerId: PARTNER_ID, partnerId: PARTNER_ID, version: 2,
  });
  assert.equal(noOp.request_version, 2);

  await assert.rejects(service.saveOperatorMeetingPartnerRequest({
    meetingId: MEETING_ID, requesterId: REQUESTER_ID, currentPartnerId: OTHER_ID, partnerId: PARTNER_ID, version: 2,
  }), /PARTNER_RESPONSE_INVALID/);

  payload = { meeting_id: MEETING_ID, requester_id: REQUESTER_ID, partner_id: null, request_version: 2 };
  await assert.rejects(service.saveOperatorMeetingPartnerRequest({
    meetingId: MEETING_ID, requesterId: REQUESTER_ID, currentPartnerId: PARTNER_ID, partnerId: null, version: 2,
  }), /PARTNER_RESPONSE_INVALID/);
});

test('operator subscription keeps meeting filters and watches canonical members on one channel', () => {
  const registrations = [];
  let channels = 0;
  let removals = 0;
  const channel = {
    on(_event, config) { registrations.push(config); return this; },
    subscribe() { return this; },
  };
  globalThis.__operatorPartnerRpcMock.channel = () => { channels += 1; return channel; };
  globalThis.__operatorPartnerRpcMock.removeChannel = (removed) => { assert.equal(removed, channel); removals += 1; };
  const cleanup = service.subscribeMeetingPartners(MEETING_ID, () => {});
  assert.equal(channels, 1);
  assert.deepEqual(registrations, [
    { event: '*', schema: 'public', table: 'meeting_partner_requests', filter: `meeting_id=eq.${MEETING_ID}` },
    { event: '*', schema: 'public', table: 'attendance', filter: `meeting_id=eq.${MEETING_ID}` },
    { event: '*', schema: 'public', table: 'court_matches', filter: `meeting_id=eq.${MEETING_ID}` },
    { event: '*', schema: 'public', table: 'members' },
  ]);
  cleanup();
  assert.equal(removals, 1);
});

test('operator context fails closed on malformed shape', async () => {
  payload = { revision: 'invalid', requests: [], participants: [] };
  await assert.rejects(service.fetchOperatorMeetingPartnerContext('meeting'), /PARTNER_CONTEXT_INVALID/);
  payload = { revision: 'a'.repeat(32), requests: [{}], participants: [] };
  await assert.rejects(service.fetchOperatorMeetingPartnerContext('meeting'), /PARTNER_CONTEXT_INVALID/);
  for (const invalid of [
    { request_version: 0, games: 0 },
    { request_version: 1.5, games: 0 },
    { request_version: 1, games: -1 },
    { request_version: 1, games: Number.POSITIVE_INFINITY },
  ]) {
    payload = { revision: 'a'.repeat(32), requests: [{
      meeting_id: '10000000-0000-4000-8000-000000000001',
      requester_id: '20000000-0000-4000-8000-000000000001',
      partner_id: null,
      ...invalid,
    }], participants: [] };
    await assert.rejects(service.fetchOperatorMeetingPartnerContext('meeting'), /PARTNER_CONTEXT_INVALID/);
  }
});

test('operator errors are structured and never leak raw server details', () => {
  assert.match(service.partnerErrorMessage({ message: 'PARTNER_REQUESTER_NOT_PARTICIPATING private-row' }), /참석 상태/);
  assert.match(service.partnerErrorMessage({ message: 'PARTNER_OPERATOR_REQUIRED private-row' }), /권한/);
  assert.ok(!service.partnerErrorMessage({ message: 'secret-private-path' }).includes('secret-private-path'));
});

const hookSource = (await readFile(new URL('../src/hooks/useOperatorMeetingPartners.js', import.meta.url), 'utf8'))
  .replace(/import \{[^;]+\} from 'react';/, "const useCallback=()=>{};const useEffect=()=>{};const useRef=()=>({current:null});const useState=()=>[null,()=>{}];")
  .replace("import * as partnerService from '../services/meetingPartners';", 'const partnerService=globalThis.__operatorPartnerService;');
globalThis.__operatorPartnerService = service;
const hookModule = await import('data:text/javascript;base64,' + Buffer.from(hookSource).toString('base64'));

test('save gate suppresses an immediate duplicate until the first operation settles', async () => {
  const gate = hookModule.createOperatorPartnerSaveGate();
  let resolve;
  let calls = 0;
  const first = gate.run(() => new Promise((done) => { calls += 1; resolve = done; }));
  const duplicate = await gate.run(async () => { calls += 1; });
  assert.deepEqual(duplicate, { accepted: false });
  assert.equal(calls, 1);
  resolve('saved');
  assert.deepEqual(await first, { accepted: true, value: 'saved' });
});

test('operation scope rejects an old A save after A to B to A and preserves the newer save', () => {
  const guard = hookModule.createOperatorPartnerOperationScope();
  const firstScopeA = guard.enterScope();
  const oldSaveA = guard.begin(firstScopeA);
  guard.enterScope();
  const secondScopeA = guard.enterScope();
  const newSaveA = guard.begin(secondScopeA);

  assert.equal(guard.isCurrent(oldSaveA), false);
  assert.equal(guard.finish(oldSaveA), false);
  assert.equal(guard.isCurrent(newSaveA), true);
  assert.equal(guard.finish(newSaveA), true);
});

test('meeting coordinator owns one subscription, cleans it on change/unmount, and drops stale fetch', async () => {
  const pending = new Map();
  const subscriptions = [];
  const cleanups = [];
  const contexts = [];
  const api = {
    fetchOperatorMeetingPartnerContext: (meetingId) => new Promise((resolve) => pending.set(meetingId, resolve)),
    subscribeMeetingPartners: (meetingId) => {
      subscriptions.push(meetingId);
      return () => cleanups.push(meetingId);
    },
  };
  const coordinator = hookModule.createOperatorMeetingPartnerCoordinator({
    api,
    onContext: (meetingId) => contexts.push(meetingId),
    onError: () => assert.fail('unexpected fetch error'),
  });
  const cleanupA = coordinator.activate('A', true);
  const cleanupB = coordinator.activate('B', true);
  assert.deepEqual(subscriptions, ['A', 'B']);
  assert.deepEqual(cleanups, ['A']);
  pending.get('A')({ revision: 'a'.repeat(32) });
  await Promise.resolve();
  assert.deepEqual(contexts, []);
  pending.get('B')({ revision: 'b'.repeat(32) });
  await Promise.resolve();
  assert.deepEqual(contexts, ['B']);
  cleanupA();
  assert.deepEqual(cleanups, ['A']);
  cleanupB();
  assert.deepEqual(cleanups, ['A', 'B']);
});

test('meeting coordinator keeps only the latest same-meeting refresh result', async () => {
  const pending = [];
  const contexts = [];
  const api = {
    fetchOperatorMeetingPartnerContext: () => new Promise((resolve) => pending.push(resolve)),
    subscribeMeetingPartners: () => () => {},
  };
  const coordinator = hookModule.createOperatorMeetingPartnerCoordinator({
    api,
    onContext: (_meetingId, context) => contexts.push(context.revision),
    onError: () => assert.fail('unexpected fetch error'),
  });
  const cleanup = coordinator.activate('A', true);
  const latest = coordinator.refresh();
  assert.equal(pending.length, 2);
  pending[1]({ revision: '2'.repeat(32) });
  assert.equal((await latest).revision, '2'.repeat(32));
  pending[0]({ revision: '1'.repeat(32) });
  await Promise.resolve();
  assert.deepEqual(contexts, ['2'.repeat(32)]);
  cleanup();
});

test('save executor freezes requester/version and rejects stale meeting scope', async () => {
  let resolve;
  const api = {
    saveOperatorMeetingPartnerRequest: ({ meetingId, requesterId, currentPartnerId, version }) => new Promise((done) => {
      assert.deepEqual({ meetingId, requesterId, currentPartnerId, version }, { meetingId: 'A', requesterId: 'R', currentPartnerId: 'OLD', version: 7 });
      resolve = () => done({ request_version: 8, partner_id: 'P' });
    }),
    partnerErrorMessage: () => '오류',
  };
  let current = true;
  const operation = hookModule.executeOperatorPartnerSave({
    api,
    snapshot: { meetingId: 'A', requesterId: 'R', currentPartnerId: 'OLD', version: 7 },
    partnerId: 'P',
    isCurrent: () => current,
    refresh: async () => ({ revision: 'c'.repeat(32) }),
  });
  current = false;
  resolve();
  assert.deepEqual(await operation, { ok: false, ignored: true, message: '' });
});

test('save executor cannot report or refresh an operation that is already stale', async () => {
  let refreshes = 0;
  let messages = 0;
  const staleSuccess = await hookModule.executeOperatorPartnerSave({
    api: {
      saveOperatorMeetingPartnerRequest: async () => ({ request_version: 2, partner_id: 'P' }),
      partnerErrorMessage: () => { messages += 1; return 'should not report'; },
    },
    snapshot: { meetingId: 'A', requesterId: 'R', currentPartnerId: 'OLD', version: 1 },
    partnerId: 'P',
    isCurrent: () => false,
    refresh: async () => { refreshes += 1; return { requests: [] }; },
  });
  assert.deepEqual(staleSuccess, { ok: false, ignored: true, message: '' });
  assert.equal(refreshes, 0);
  assert.equal(messages, 0);

  const staleFailure = await hookModule.executeOperatorPartnerSave({
    api: {
      saveOperatorMeetingPartnerRequest: async () => { throw new Error('server rejected'); },
      partnerErrorMessage: () => { messages += 1; return 'should not report'; },
    },
    snapshot: { meetingId: 'A', requesterId: 'R', currentPartnerId: 'OLD', version: 1 },
    partnerId: 'P',
    isCurrent: () => false,
    refresh: async () => { refreshes += 1; },
  });
  assert.deepEqual(staleFailure, { ok: false, ignored: true, message: '' });
  assert.equal(refreshes, 0);
  assert.equal(messages, 0);
});

test('save executor re-checks scope after refresh before reporting success', async () => {
  let current = true;
  const result = await hookModule.executeOperatorPartnerSave({
    api: {
      saveOperatorMeetingPartnerRequest: async () => ({ request_version: 2, partner_id: 'P' }),
      partnerErrorMessage: service.partnerErrorMessage,
    },
    snapshot: { meetingId: 'A', requesterId: 'R', currentPartnerId: 'OLD', version: 1 },
    partnerId: 'P',
    isCurrent: () => current,
    refresh: async () => {
      current = false;
      return { requests: [{ meeting_id: 'A', requester_id: 'R', partner_id: 'P', request_version: 2 }] };
    },
  });
  assert.deepEqual(result, { ok: false, ignored: true, message: '' });
});

test('save executor refreshes failure, never retries, and only reports confirmed success', async () => {
  let attempts = 0;
  let refreshes = 0;
  const api = {
    saveOperatorMeetingPartnerRequest: async () => { attempts += 1; throw { message: 'PARTNER_VERSION_CONFLICT' }; },
    partnerErrorMessage: service.partnerErrorMessage,
  };
  const failed = await hookModule.executeOperatorPartnerSave({
    api,
    snapshot: { meetingId: 'A', requesterId: 'R', version: 4 },
    partnerId: 'P',
    isCurrent: () => true,
    refresh: async () => { refreshes += 1; },
  });
  assert.equal(failed.ok, false);
  assert.match(failed.message, /최신 요청/);
  assert.equal(attempts, 1);
  assert.equal(refreshes, 1);
});

test('save executor distinguishes set, change, cancellation and empty cancellation', async () => {
  const run = async ({ partnerId, version, result }) => hookModule.executeOperatorPartnerSave({
    api: {
      saveOperatorMeetingPartnerRequest: async () => result,
      partnerErrorMessage: service.partnerErrorMessage,
    },
    snapshot: { meetingId: 'A', requesterId: 'R', version },
    partnerId,
    isCurrent: () => true,
    refresh: async () => ({ revision: 'd'.repeat(32), requests: result == null ? [] : [{
      meeting_id: 'A', requester_id: 'R', partner_id: partnerId, request_version: result.request_version,
    }] }),
  });
  assert.match((await run({ partnerId: 'P', version: 0, result: { request_version: 1 } })).message, /지정/);
  assert.match((await run({ partnerId: 'P2', version: 1, result: { request_version: 2 } })).message, /변경/);
  assert.match((await run({ partnerId: null, version: 2, result: { request_version: 3 } })).message, /취소/);
  assert.match((await run({ partnerId: null, version: 0, result: null })).message, /없습니다/);
});

test('save executor never reports success when refreshed context does not confirm the mutation', async () => {
  const result = await hookModule.executeOperatorPartnerSave({
    api: {
      saveOperatorMeetingPartnerRequest: async () => ({
        meeting_id: 'A', requester_id: 'R', partner_id: 'P', request_version: 2,
      }),
      partnerErrorMessage: service.partnerErrorMessage,
    },
    snapshot: { meetingId: 'A', requesterId: 'R', version: 1 },
    partnerId: 'P',
    isCurrent: () => true,
    refresh: async () => ({ requests: [{ meeting_id: 'A', requester_id: 'R', partner_id: 'wrong', request_version: 2 }] }),
  });
  assert.equal(result.ok, false);
  assert.doesNotMatch(result.message, /지정|변경|취소했습니다/);
  assert.match(result.message, /확인/);
});
