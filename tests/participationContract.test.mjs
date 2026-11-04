import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const sql = await read('supabase/migrations/20261104102000_add_member_participation.sql');
const approval = await read('supabase/migrations/20261104103000_approve_participation_return.sql');
test('SQL TEXT ONLY: owner identity cannot be supplied, no direct DML, own/operator RLS', () => {
  assert.match(sql, /actor uuid:=public.current_member_id\(\)/); assert.match(sql, /member_id=public.current_member_id\(\) or public.has_baeruri_permission/);
  assert.doesNotMatch(sql, /grant\s+(insert|update|delete|all)\b[^;]*to authenticated/i);
  assert.match(sql, /primary key \(meeting_id,member_id\)/);
  assert.match(sql, /coalesce\(p.state,'ACTIVE'\)/);
});
test('SQL TEXT ONLY: shared lock, version CAS, reservation rejection before write', () => {
  assert.match(sql, /for update/); assert.match(sql, /is distinct from expected_version/);
  assert.ok(sql.indexOf("raise exception 'PARTICIPATION_ASSIGNED'") < sql.indexOf('insert into public.meeting_participation'));
  assert.match(sql, /status in \('waiting','playing'\)/); assert.doesNotMatch(sql + approval, /delete from public.court_matches|update public.court_matches/i);
});
test('SQL TEXT ONLY: return tail insertion, onsite required, server match trigger and Seoul today', () => {
  assert.match(sql, /max\(q.queue_position\),0\)\+1/); assert.match(sql, /a.checked_in/); assert.match(sql, /PARTICIPATION_PLAYER_UNAVAILABLE/);
  assert.match(sql, /before insert or update on public.court_matches/); assert.match(sql, /Asia\/Seoul/);
  assert.match(sql, /previous.state='RESTING'/); assert.match(sql, /FINISHED_TODAY.*target_state='ACTIVE'/);
});
test('SQL TEXT ONLY: operator cannot arbitrarily set another member state; pending return required', () => {
  assert.match(approval, /has_baeruri_permission\('attendance_manage'\)/); assert.match(approval, /not previous.return_requested/);
  assert.match(approval, /previous.version is distinct from expected_version/); assert.match(approval, /PARTICIPATION_ASSIGNED/);
  assert.match(approval, /max\(q.queue_position\),0\)\+1/);
});
let payload = []; let error = null; const calls = []; let statusHandler;
globalThis.__participationMock = { rpc: async (name, args) => { calls.push({ name, args }); return { data: payload, error }; }, channel: () => { const c = { on: () => c, subscribe: (handler) => { statusHandler = handler; } }; return c; }, removeChannel: () => {} };
const source = (await read('src/services/participation.js')).replace("import { supabase } from '../lib/supabase';", 'const supabase=globalThis.__participationMock;');
const api = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
test('actual service mock: own state RPC sends no member identity and exact CAS', async () => {
  await api.saveParticipation({ meetingId: 'm', state: 'RESTING', version: 4 });
  assert.deepEqual(calls.at(-1), { name: 'set_my_meeting_participation', args: { target_meeting_id: 'm', target_state: 'RESTING', expected_version: 4 } });
});
test('actual service mock: approval precise target and failure propagation without raw error display', async () => {
  await api.approveParticipationReturn({ meetingId: 'm', memberId: 'synthetic', version: 7 }); assert.equal(calls.at(-1).args.expected_version, 7);
  error = { message: 'private-token-should-not-leak' }; await assert.rejects(api.saveParticipation({ meetingId: 'm', state: 'ACTIVE', version: 0 }));
  assert.ok(!api.participationError(error).includes('private-token')); error = null;
});
test('actual service mock: invalid context fails closed and realtime status callback', async () => {
  payload = [{ member_id: 'm', checked_in: true, state: 'UNKNOWN' }]; await assert.rejects(api.fetchParticipation('m'), /INVALID_CONTEXT/);
  const callback = () => {}; api.subscribeParticipation('m', callback, callback); assert.equal(statusHandler, callback);
});
for (const code of ['PARTICIPATION_ASSIGNED', 'PARTICIPATION_CHECKIN_REQUIRED', 'PARTICIPATION_VERSION_CONFLICT', 'PARTICIPATION_CLOSED']) test(`sanitized error ${code}`, () => assert.ok(!api.participationError({ message: code }).includes(code)));
