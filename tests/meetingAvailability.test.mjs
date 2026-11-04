import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatMeetingOption, getAvailableMeetings, getSeoulDate, resolveMeetingId } from '../src/utils/meetingAvailability.js';
const today = '2026-11-04';
const event = (id, date = today, status = 'open', rest = {}) => ({ id, date, status, ...rest });
for (const status of ['closed', 'finished', 'cancelled', 'unknown']) {
  test(`excludes ${status}`, () => assert.deepEqual(getAvailableMeetings([event('a', today, status)], today), []));
}
test('past excluded, today and future sorted; original history preserved', () => {
  const events = [event('future','2026-11-07'), event('past','2026-08-01'), event('today')];
  assert.deepEqual(getAvailableMeetings(events, today).map(e => e.id), ['today','future']);
  assert.equal(events.length, 3); assert.equal(events[0].id, 'future');
});
test('Seoul day changes at 15:00 UTC', () => {
  assert.equal(getSeoulDate(new Date('2026-11-03T14:59:59Z')), '2026-11-03');
  assert.equal(getSeoulDate(new Date('2026-11-03T15:00:00Z')), today);
});
test('today remains eligible until explicitly closed, no invented time cutoff', () => {
  assert.equal(getAvailableMeetings([event('a',today,'scheduled',{start:'09:00',end:'10:00'})],today).length,1);
});
test('full meeting retained for existing waitlist', () => assert.equal(getAvailableMeetings([event('a',today,'open',{capacity:0})],today).length,1));
test('legacy status and same-day start ordering', () => assert.deepEqual(getAvailableMeetings([{id:'late',date:today,start:'12:00'},event('early',today,null,{start:'09:00'})],today).map(e=>e.id),['early','late']));
test('invalid calendar dates and missing IDs fail closed', () => assert.deepEqual(getAvailableMeetings([event('',today),event('x','2026-11-31'),event('y','bad')],today),[]));
test('nearest default, valid selection retained and invalid selection replaced', () => {
  const events=getAvailableMeetings([event('b','2026-11-07'),event('a')],today);
  assert.equal(resolveMeetingId(events,null),'a'); assert.equal(resolveMeetingId(events,'b'),'b');
  assert.equal(resolveMeetingId(events,'closed'),'a'); assert.equal(resolveMeetingId([],'a'),'');
});
test('selection falls back after closure, cancellation and removal', () => {
  for(const status of ['closed','cancelled']) assert.equal(resolveMeetingId(getAvailableMeetings([event('a',today,status),event('b','2026-11-07')],today),'a'),'b');
  assert.equal(resolveMeetingId([event('b')],'a'),'b');
});

test('option shows actual calendar date and Korean weekday before title', () => {
  assert.equal(formatMeetingOption(event('a','2026-11-07','open',{title:'정기 정모'})), '2026-11-07 (토) · 정기 정모');
  assert.equal(formatMeetingOption(event('a','2026-11-04')), '2026-11-04 (수)');
});