import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { loadPure } from './helpers/loadPure.mjs';
const { getGuestRecruitmentPhase: phase } = await loadPure('src/utils/guestRecruitmentPhase.js');
const { isActiveApplication } = await loadPure('src/utils/attendance.js');
const event = { id: 'synthetic', date: '2026-11-07', start: '15:00', end: '18:00', status: 'open' };
const before = new Date('2026-11-06T18:01:00+09:00');
for (const remaining of [0, -1]) test(`full capacity ${remaining} permits waiting, not confirmation`, () => {
  assert.deepEqual(phase(event, remaining, before), { label: '대기 신청 가능', detail: '정원 마감 · 참석 확정 전 대기', canApply: true, actionLabel: '대기 신청' });
});
test('available seats retain ordinary application', () => assert.equal(phase(event, 1, before).actionLabel, '게스트 신청'));
for (const status of ['cancelled', 'closed', 'finished']) test(`full capacity never reopens ${status}`, () => assert.equal(phase({ ...event, status }, 0, before).canApply, false));
for (const time of ['2026-11-07T15:00:00+09:00', '2026-11-08T00:00:00+09:00']) test(`full capacity does not bypass guest time guard ${time}`, () => assert.equal(phase(event, 0, new Date(time)).canApply, false));
test('duplicate protection distinguishes active applications from cancellation', () => {
  for (const vote of ['신청', '참석', '대기신청']) assert.equal(isActiveApplication(vote), true);
  for (const vote of ['불참', undefined]) assert.equal(isActiveApplication(vote), false);
});
test('SQL TEXT ONLY: original capacity and waiting upsert are retained, without court queue mutations', () => {
  const sql = readFileSync('supabase/migrations/20261104105000_remove_application_deadlines.sql', 'utf8');
  assert.match(sql, /occupied_seats >= meeting_capacity/);
  assert.match(sql, /final_attendance_type := 'waiting'/);
  assert.match(sql, /on conflict\(meeting_id, member_id\) do update/);
  assert.doesNotMatch(sql, /update public\.court_wait_queue|delete from public\.court_wait_queue/i);
});
test('UI SOURCE ONLY: legacy recruitment creation is retired in favor of shared invites', () => {
  const source = readFileSync('src/components/screens/GuestRecruitment.jsx', 'utf8');
  assert.equal((source.match(/\{actionLabel\}<\/button>/g) || []).length, 0);
  assert.match(source, /정모별 공유 초대 링크/);
  assert.doesNotMatch(source, /href="\/join"/);
  assert.doesNotMatch(source, /selectedMemberId|submitApplication/);
});
