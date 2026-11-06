import test from 'node:test';
import assert from 'node:assert/strict';
import { partitionOperatorMeetings, resolveOperatorMeetingId } from '../src/utils/operatorMeetingSelection.js';

const now = new Date('2026-11-06T04:30:00.000Z'); // 13:30 KST
const events = [
  { id: 'future', date: '2026-11-07', start: '10:00', end: '13:00' },
  { id: 'past', date: '2026-11-01', start: '10:00', end: '13:00' },
  { id: 'later', date: '2026-11-06', start: '15:00', end: '18:00' },
  { id: 'current', date: '2026-11-06', start: '12:00', end: '14:00' },
  { id: 'cancelled', date: '2026-11-06', status: 'cancelled' },
  { id: 'inactive', date: '2026-11-06', active: false },
];

test('stable KST priority ignores source ordering and unavailable meetings', () => {
  assert.equal(resolveOperatorMeetingId(events, '', now), 'current');
  assert.equal(resolveOperatorMeetingId(events.filter((event) => event.id !== 'current'), '', now), 'later');
  assert.equal(resolveOperatorMeetingId(events.filter((event) => !['current', 'later'].includes(event.id)), '', now), 'future');
});

test('an explicit selectable past meeting is retained', () => {
  assert.equal(resolveOperatorMeetingId(events, 'past', now), 'past');
  assert.equal(resolveOperatorMeetingId(events, 'cancelled', now), 'current');
});

test('partitions today/upcoming and past for the operator selector', () => {
  const groups = partitionOperatorMeetings(events, now);
  assert.deepEqual(groups.currentToday.map(({ id }) => id), ['current']);
  assert.deepEqual(groups.remainingToday.map(({ id }) => id), ['later']);
  assert.deepEqual(groups.upcoming.map(({ id }) => id), ['future']);
  assert.deepEqual(groups.past.map(({ id }) => id), ['past']);
});
