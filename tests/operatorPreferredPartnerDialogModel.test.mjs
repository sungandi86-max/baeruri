import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildOperatorPartnerCandidates,
  getOperatorPartnerAction,
  participantTypeLabel,
} from '../src/components/ui/operatorPreferredPartnerDialogModel.js';

const participants = [
  { id: '11111111-1111-4111-8111-111111111111', name: '김하늘', level: 'A', member_type: 'non_sponsor', attendance_type: 'attending' },
  { id: '22222222-2222-4222-8222-222222222222', name: '김하늘', level: 'B', member_type: 'guest', attendance_type: 'attending', application_status: 'approved' },
  { id: '33333333-3333-4333-8333-333333333333', name: '박바다', level: 'C', member_type: 'sponsor', attendance_type: 'waiting' },
  { id: '44444444-4444-4444-8444-444444444444', name: '이초록', level: 'D', member_type: 'guest', attendance_type: 'cancelled', application_status: 'cancelled' },
];

test('eligible candidates exclude requester and cancelled participants', () => {
  const result = buildOperatorPartnerCandidates(participants, participants[0], '');
  assert.deepEqual(result.map((item) => item.id), [participants[1].id, participants[2].id]);
});

test('search matches name, level, and member type', () => {
  assert.deepEqual(buildOperatorPartnerCandidates(participants, participants[2], '게스트').map((item) => item.id), [participants[1].id]);
  assert.deepEqual(buildOperatorPartnerCandidates(participants, participants[2], 'a').map((item) => item.id), [participants[0].id]);
});

test('same-name candidates receive opaque short disambiguators, never full ids', () => {
  const result = buildOperatorPartnerCandidates(participants, participants[2], '김하늘');
  assert.equal(result.length, 2);
  assert.match(result[0].disambiguator, /^참가자 [A-Z0-9]{4}$/);
  assert.notEqual(result[0].disambiguator, result[1].disambiguator);
  assert.ok(!result[0].disambiguator.includes(result[0].id));
});

test('action is explicit set, change, unchanged, or cancel', () => {
  assert.equal(getOperatorPartnerAction(null, participants[0].id), 'set');
  assert.equal(getOperatorPartnerAction(participants[0].id, participants[1].id), 'change');
  assert.equal(getOperatorPartnerAction(participants[0].id, participants[0].id), 'unchanged');
  assert.equal(getOperatorPartnerAction(participants[0].id, null), 'cancel');
  assert.equal(getOperatorPartnerAction(null, null), 'none');
});

test('participant type labels preserve member and guest distinction', () => {
  assert.equal(participantTypeLabel(participants[0]), '정식 회원');
  assert.equal(participantTypeLabel(participants[2]), '스폰 회원');
  assert.equal(participantTypeLabel(participants[1]), '게스트');
});
