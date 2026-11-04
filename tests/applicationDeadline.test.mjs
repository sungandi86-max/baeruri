import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { loadPure } from './helpers/loadPure.mjs';
const { getGuestRecruitmentPhase: phase } = await loadPure('src/utils/guestRecruitmentPhase.js');
const { getAvailableMeetings, getSeoulDate } = await loadPure('src/utils/meetingAvailability.js');
const meeting = { id: 'synthetic-meeting', date: '2026-11-07', start: '15:00', end: '18:00', status: 'open' };
for (const timestamp of ['2026-11-04T12:00:00+09:00', '2026-11-05T13:00:01+09:00', '2026-11-06T18:00:01+09:00', '2026-11-07T14:59:59+09:00']) {
  test(`guest before start is not blocked by weekly deadline at ${timestamp}`, () => assert.equal(phase(meeting, 4, new Date(timestamp)).canApply, true));
  test(`member date filter remains available at ${timestamp}`, () => assert.equal(getAvailableMeetings([meeting], getSeoulDate(new Date(timestamp))).length, 1));
}
for (const status of ['cancelled', 'closed', 'finished', 'unknown']) test(`guest blocks ${status} meetings`, () => assert.equal(phase({ ...meeting, status }, 4, new Date('2026-11-06T10:00:00+09:00')).canApply, false));
test('guest keeps start boundary in Seoul even on a host in another timezone', () => {
  assert.equal(phase(meeting, 4, new Date('2026-11-07T06:00:00Z')).canApply, false);
  assert.equal(phase(meeting, 4, new Date('2026-11-07T05:59:59Z')).canApply, true);
});
test('past meeting cannot reopen at Seoul midnight', () => assert.equal(phase(meeting, 4, new Date('2026-11-07T15:00:00Z')).canApply, false));
test('missing or invalid schedule fails closed', () => {
  assert.equal(phase(null, 4).canApply, false);
  assert.equal(phase({ ...meeting, date: '2026-02-30' }, 4, new Date('2026-02-20')).canApply, false);
});
test('full seats permit waiting applications before start', () => {
  const result = phase(meeting, 0, new Date('2026-11-06T10:00:00+09:00'));
  assert.equal(result.canApply, true);
  assert.equal(result.actionLabel, '대기 신청');
});
test('missing server start time cannot fall back to stale client time', () => {
  assert.equal(phase({ ...meeting, start: '' }, 4, new Date('2026-11-07T12:00:00+09:00')).canApply, false);
  const component = readFileSync(new URL('../src/components/screens/guest/SupabaseGuestRecruitment.jsx', import.meta.url), 'utf8');
  assert.ok(component.includes("start: guestData.meeting.start_time?.slice(0, 5) || ''"));
});

test('SQL TEXT ONLY: new migration removes guest cutoff and guards status/date without changing queue writes', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261104105000_remove_application_deadlines.sql', import.meta.url), 'utf8');
  const applicationRpc = sql.split('-- Source: 20260824120610_')[0];
  assert.doesNotMatch(applicationRpc, /time '13:00'|time '18:00'|guest waitlist closed|guest recruitment closed/);
  assert.match(sql, /seoul_now >= target_meeting.meeting_date \+ coalesce\(target_meeting.start_time, time '00:00'\)/);
  assert.match(sql, /target_meeting.status not in \('scheduled', 'open'\)/);
  assert.match(sql, /target_attendance_type = 'attending'/);
  assert.match(sql, /meeting_date >= \(now\(\) at time zone 'Asia\/Seoul'\)::date/);
  assert.match(sql, /final_attendance_type := 'waiting'/);
  assert.match(sql, /on conflict\(meeting_id, member_id\) do update/);
  assert.doesNotMatch(sql, /\bgrant\b|\brevoke\b|alter policy|disable row level security/i);
});

test('SQL TEXT ONLY: capacity, guest waiting upsert and notification behavior retain original bodies', () => {
  const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const sql = read('supabase/migrations/20261104105000_remove_application_deadlines.sql');
  const functionBody = (source, name) => {
    const found = [...source.matchAll(/create(?: or replace)? function public\.(\w+)\([\s\S]*?as (\$[a-zA-Z_]*\$)[\s\S]*?\2\s*;/gi)].find((match) => match[1] === name);
    assert.ok(found, name);
    return found[0];
  };
  const originalMember = functionBody(read('supabase/migrations/20260822054010_sync_guest_participants_and_capacity.sql'), 'submit_member_attendance');
  const member = functionBody(sql, 'submit_member_attendance');
  assert.equal(member.slice(member.indexOf('final_attendance_type := target_attendance_type;')), originalMember.slice(originalMember.indexOf('final_attendance_type := target_attendance_type;')));
  assert.ok(!member.includes('start_time'));
  const originalGuest = functionBody(read('supabase/migrations/20260825101913_add_member_permissions_and_guest_waitlist_automation.sql'), 'submit_guest_waitlist_application');
  const guest = functionBody(sql, 'submit_guest_waitlist_application');
  assert.equal(guest.slice(guest.indexOf('insert into public.guest_applications(')), originalGuest.slice(originalGuest.indexOf('insert into public.guest_applications(')));
  assert.match(guest, /for update;/);
  assert.equal((sql.match(/security definer/g) || []).length, 3);
  assert.equal((sql.match(/set search_path = ''/g) || []).length, 3);
});
