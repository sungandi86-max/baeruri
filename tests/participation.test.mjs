import assert from 'node:assert/strict';
import { test } from 'node:test';
import { availableParticipantQueue, eligibleParticipantIds, participationCounts, participationTransition } from '../src/utils/participation.js';
import { planPreferredPartners } from '../src/utils/preferredPartners.js';
import { loadPure } from './helpers/loadPure.mjs';
const ids = Array.from({ length: 20 }, (_, i) => `synthetic-${i}`);
const rows = () => ids.map((member_id) => ({ member_id, state: 'ACTIVE', checked_in: true, assigned: false, version: 0 }));
for (const [from, to] of [['ACTIVE', 'RESTING'], ['RESTING', 'ACTIVE'], ['ACTIVE', 'FINISHED_TODAY'], ['RESTING', 'FINISHED_TODAY']]) test(`UI transition ${from} -> ${to}`, () => assert.deepEqual(participationTransition({ state: from, checked_in: true }, to), { ok: true, state: to, returnRequested: false }));
test('finished return stays excluded pending approval', () => {
  const result = participationTransition({ state: 'FINISHED_TODAY', checked_in: true }, 'ACTIVE');
  assert.equal(result.state, 'FINISHED_TODAY'); assert.equal(result.returnRequested, true);
  assert.equal(participationTransition({ state: 'FINISHED_TODAY', checked_in: true }, 'RESTING').ok, false);
});
test('onsite check required; playing/reserved protection and invalid state', () => {
  assert.equal(participationTransition({ checked_in: false }, 'ACTIVE').code, 'PARTICIPATION_CHECKIN_REQUIRED');
  assert.equal(participationTransition({ checked_in: true, assigned: true }, 'RESTING').code, 'PARTICIPATION_ASSIGNED');
  assert.equal(participationTransition({ checked_in: true }, 'invalid').ok, false);
});
test('active onsite only, counts separate no-show and duplicate queue protected', () => {
  const list = rows(); list[1].state = 'RESTING'; list[2].state = 'FINISHED_TODAY'; list[3].checked_in = false;
  assert.equal(eligibleParticipantIds(list).length, 17);
  assert.deepEqual(participationCounts(list), { active: 17, resting: 1, finished: 1, notCheckedIn: 1 });
  const matches = [{ status: 'waiting', player1_member_id: ids[0] }, { status: 'playing', player1_member_id: ids[4] }];
  const queue = availableParticipantQueue(list, [...ids, ids[5]], matches);
  assert.equal(queue.length, 15); for (const id of ids.slice(0, 5)) assert.ok(!queue.includes(id));
  assert.equal(availableParticipantQueue([], ids, []).length, 0);
});
test('resting preferred partner preserves requester general eligibility and remaining quota on return', () => {
  const list = rows(); list[1].state = 'RESTING';
  const history = Array.from({ length: 2 }, (_, i) => ({ id: `history-${i}`, meeting_id: 'm', status: 'finished', player1_member_id: ids[0], player2_member_id: ids[1], player3_member_id: ids[2], player4_member_id: ids[3] }));
  const args = { meetingId: 'm', requests: [{ meeting_id: 'm', requester_id: ids[0], partner_id: ids[1] }], matches: history };
  let queue = availableParticipantQueue(list, ids, []);
  let plan = planPreferredPartners({ ...args, eligibleIds: eligibleParticipantIds(list), activeQueue: queue });
  assert.equal(plan.statuses[0].reason, 'unavailable'); assert.ok(queue.includes(ids[0])); assert.equal(plan.requests.length, 0);
  list[1].state = 'FINISHED_TODAY';
  assert.equal(planPreferredPartners({ ...args, eligibleIds: eligibleParticipantIds(list), activeQueue: queue }).requests.length, 0);
  list[1].state = 'ACTIVE'; queue = [...queue, ids[1]];
  plan = planPreferredPartners({ ...args, eligibleIds: eligibleParticipantIds(list), activeQueue: queue });
  assert.equal(plan.requests.length, 1); assert.equal(plan.statuses[0].games, 2); assert.equal(queue.at(-1), ids[1]);
  plan = planPreferredPartners({ ...args, matches: [...history, { ...history[0], id: 'third' }], eligibleIds: eligibleParticipantIds(list), activeQueue: queue });
  assert.equal(plan.requests.length, 0); assert.equal(plan.statuses[0].reason, 'max_reached');
});
const engine = await loadPure('src/utils/drawEngine.js');
for (const courts of [2, 3]) test(`actual engine 20 members/${courts} courts: 30 rounds with rest, finish, return`, () => {
  const list = rows(); let queue = [...ids]; let generated = 0;
  for (let round = 0; round < 30; round++) {
    if (round === 3) list[0].state = 'RESTING';
    if (round === 6) { list[0].state = 'ACTIVE'; queue = [...queue.filter((id) => id !== ids[0]), ids[0]]; }
    if (round === 10) list[1].state = 'FINISHED_TODAY';
    if (round === 15) list[2].checked_in = false;
    if (round === 20) { list[1].state = 'ACTIVE'; queue = [...queue.filter((id) => id !== ids[1]), ids[1]]; }
    let candidates = availableParticipantQueue(list, queue, []); const used = new Set();
    for (let court = 0; court < courts; court++) {
      const next = engine.makeNext({ activeQueue: candidates, activeCourts: [{ name: `${court + 1}코트`, status: '대기' }], recentPairs: [], gameResults: [], partnerRequests: [], selectedEventId: 'm', members: ids.map((id) => ({ id, gender: '여', level: 'C' })), guestDetails: {}, queueJoinedAt: {}, nowTick: 0, matchType: '여복', supportBeginner: false, levelScores: { C: 3 } });
      assert.ok(next); const players = [...next.a, ...next.b]; assert.equal(new Set(players).size, 4);
      for (const id of players) { assert.ok(!used.has(id)); assert.equal(list.find((r) => r.member_id === id).state, 'ACTIVE'); assert.ok(list.find((r) => r.member_id === id).checked_in); used.add(id); }
      candidates = candidates.filter((id) => !used.has(id)); generated++;
    }
    queue = [...queue.filter((id) => !used.has(id)), ...used];
  }
  assert.equal(generated, courts * 30);
});
