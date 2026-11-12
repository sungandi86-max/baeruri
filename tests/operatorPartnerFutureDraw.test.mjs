import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { availableParticipantQueue, eligibleParticipantIds } from '../src/utils/participation.js';
import { planPreferredPartners } from '../src/utils/preferredPartners.js';
import { loadPure } from './helpers/loadPure.mjs';

const engine = await loadPure('src/utils/drawEngine.js');
const meetingId = 'meeting-operator-partner';
const ids = Array.from({ length: 8 }, (_, index) => `member-${index + 1}`);
const members = ids.map((id) => ({ id, name: id, level: 'C', gender: '여' }));
const request = (partnerId) => partnerId ? [{ meeting_id: meetingId, requester_id: ids[0], partner_id: partnerId }] : [];
const match = (id, status, teamA = [ids[0], ids[1]], teamB = [ids[2], ids[3]]) => ({
  id,
  meeting_id: meetingId,
  status,
  player1_member_id: teamA[0],
  player2_member_id: teamA[1],
  player3_member_id: teamB[0],
  player4_member_id: teamB[1],
});
const input = (activeQueue, partnerRequests = [], forbiddenPartnerPairs = []) => ({
  activeQueue,
  activeCourts: [{ name: '1코트', status: '대기' }],
  recentPairs: [],
  gameResults: [],
  partnerRequests,
  forbiddenPartnerPairs,
  selectedEventId: meetingId,
  members,
  guestDetails: {},
  queueJoinedAt: {},
  nowTick: 0,
  matchType: '여복',
  supportBeginner: false,
  levelScores: { C: 3 },
});
const nextFor = ({ rows, matches = [], participation, queue = ids }) => {
  const eligibleIds = eligibleParticipantIds(participation);
  const activeQueue = availableParticipantQueue(participation, queue, matches);
  const plan = planPreferredPartners({ requests: rows, matches, meetingId, eligibleIds, activeQueue });
  return { plan, next: engine.makeNext(input(activeQueue, plan.requests, plan.forbiddenPairs)) };
};
const activeParticipation = () => ids.map((member_id) => ({ member_id, checked_in: true, state: 'ACTIVE' }));
const hasTeam = (next, a, b) => [next.a, next.b].some((team) => team.includes(a) && team.includes(b));

test('operator create, change and cancel affect the next recommendation only', () => {
  // Given: immutable snapshots of one playing and one finished match.
  const snapshots = [match('playing-1', 'playing', [ids[4], ids[5]], [ids[6], ids[7]]), match('finished-1', 'finished')];
  const before = JSON.stringify(snapshots);
  const participation = activeParticipation();

  // When: the operator creates, changes, then cancels the request.
  const created = nextFor({ rows: request(ids[1]), matches: snapshots, participation });
  const changed = nextFor({ rows: request(ids[2]), matches: snapshots, participation });
  const cancelled = nextFor({ rows: request(null), matches: snapshots, participation });

  // Then: only the future recommendation changes and match snapshots remain byte-identical.
  assert.equal(created.next.requestedPair.a, ids[0]);
  assert.equal(created.next.requestedPair.b, ids[1]);
  assert.ok(hasTeam(created.next, ids[0], ids[1]));
  assert.equal(changed.next.requestedPair.a, ids[0]);
  assert.equal(changed.next.requestedPair.b, ids[2]);
  assert.ok(hasTeam(changed.next, ids[0], ids[2]));
  assert.equal(cancelled.next.requestedPair, undefined);
  assert.equal(JSON.stringify(snapshots), before);
});

test('three completed partner games keep the maximum and forbid a fourth', () => {
  // Given: the requested pair has already played together three times.
  const matches = [0, 1, 2].map((index) => match(`finished-${index}`, 'finished'));

  // When: the next recommendation is planned.
  const { plan, next } = nextFor({ rows: request(ids[1]), matches, participation: activeParticipation() });

  // Then: the request is capped and the pair is not recommended together.
  assert.equal(plan.statuses[0].reason, 'max_reached');
  assert.deepEqual(plan.forbiddenPairs, [[ids[0], ids[1]]]);
  assert.ok(!hasTeam(next, ids[0], ids[1]));
});

test('waiting, resting, finished-today and not-checked-in participants stay out of the next draw', () => {
  // Given: only four of eight participants are active and checked in.
  const participation = activeParticipation();
  participation[1].state = 'RESTING';
  participation[2].state = 'FINISHED_TODAY';
  participation[3].checked_in = false;
  const reserved = [match('waiting-1', 'waiting', [ids[4], ids[5]], [ids[6], ids[7]])];

  // When: eligibility and the active queue are derived through production utilities.
  const eligible = eligibleParticipantIds(participation);
  const queue = availableParticipantQueue(participation, ids, reserved);
  const plan = planPreferredPartners({ requests: request(ids[1]), matches: reserved, meetingId, eligibleIds: eligible, activeQueue: queue });

  // Then: every ineligible or reserved participant is excluded and the request is unavailable.
  assert.deepEqual(queue, [ids[0]]);
  assert.equal(plan.statuses[0].reason, 'unavailable');
  assert.deepEqual(plan.requests, []);
});

test('conflicting operator-visible requests resolve deterministically regardless of response order', () => {
  // Given: two requests compete for the same participant.
  const rows = [
    { meeting_id: meetingId, requester_id: ids[0], partner_id: ids[1] },
    { meeting_id: meetingId, requester_id: ids[2], partner_id: ids[1] },
  ];
  const participation = activeParticipation();

  // When: the server response order is reversed.
  const forward = nextFor({ rows, participation });
  const reverse = nextFor({ rows: rows.toReversed(), participation });

  // Then: planning and the selected future match are identical.
  assert.deepEqual(forward.plan, reverse.plan);
  assert.deepEqual(forward.next, reverse.next);
});

test('stale operator revisions are rejected before the request mutation', async () => {
  // Given: the additive operator RPC migration.
  const sql = await readFile(new URL('../supabase/migrations/20261106013216_manage_operator_meeting_partner_requests.sql', import.meta.url), 'utf8');

  // When/Then: the locked row version is compared and stale writes fail closed.
  assert.match(sql, /for update/i);
  assert.match(sql, /coalesce\(previous\.request_version,\s*0\) is distinct from expected_version/i);
  assert.match(sql, /raise exception 'PARTNER_VERSION_CONFLICT'/i);
  assert.ok(sql.indexOf("raise exception 'PARTNER_VERSION_CONFLICT'") < sql.indexOf('insert into public.meeting_partner_requests'));
});
