import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

const migrationDirectory = new URL('../supabase/migrations/', import.meta.url);

function loadMigration() {
  const matches = readdirSync(migrationDirectory)
    .filter((name) => name.endsWith('_align_guest_reserved_capacity.sql'));
  assert.equal(matches.length, 1, 'expected one additive guest reserved-capacity migration');
  return readFileSync(new URL(matches[0], migrationDirectory), 'utf8').replace(/\r\n/g, '\n');
}

function reservedStatuses(sql) {
  const match = sql.match(/ga\.status\s+in\s*\(([^)]+)\)/i);
  assert.ok(match, 'guest reserved statuses must be explicit');
  return new Set([...match[1].matchAll(/'([^']+)'/g)].map((entry) => entry[1]));
}

test('Given guest lifecycle states, when member capacity is calculated, then only selected approved and attended reserve seats', () => {
  const statuses = reservedStatuses(loadMigration());
  assert.deepEqual([...statuses].sort(), ['approved', 'attended', 'selected']);

  const fixtures = ['waiting', 'selected', 'approved', 'attended', 'cancelled', 'rejected'];
  assert.equal(fixtures.filter((status) => statuses.has(status)).length, 3);
});

test('Given capacity boundaries, when a member applies, then guest reservations move the member to waiting at capacity', () => {
  const statuses = reservedStatuses(loadMigration());
  const decide = ({ capacity, formalAttending, guests }) =>
    formalAttending + guests.filter((status) => statuses.has(status)).length >= capacity
      ? 'waiting'
      : 'attending';

  assert.equal(decide({ capacity: 4, formalAttending: 2, guests: ['selected'] }), 'attending');
  assert.equal(decide({ capacity: 4, formalAttending: 2, guests: ['selected', 'approved'] }), 'waiting');
  assert.equal(decide({ capacity: 4, formalAttending: 2, guests: ['selected', 'approved', 'attended'] }), 'waiting');
  assert.equal(decide({ capacity: 4, formalAttending: 2, guests: ['cancelled', 'rejected'] }), 'attending');
});

test('Given concurrent member and guest decisions, when capacity is read, then the meeting row lock precedes every seat query and write', () => {
  const sql = loadMigration();
  const lock = sql.indexOf('for update;');
  const formalCount = sql.indexOf('from public.attendance a');
  const guestCount = sql.indexOf('from public.guest_applications ga');
  const write = sql.indexOf('insert into public.attendance');

  assert.ok(lock >= 0, 'meeting row must be locked');
  assert.ok(lock < formalCount, 'meeting lock must precede formal-member count');
  assert.ok(lock < guestCount, 'meeting lock must precede guest reservation count');
  assert.ok(lock < write, 'meeting lock must precede attendance upsert');
});

test('Given the existing RPC security contract, when capacity is aligned, then privileges and guest policy remain unchanged', () => {
  const sql = loadMigration();
  assert.match(sql, /create or replace function public\.submit_member_attendance\(/i);
  assert.match(sql, /security definer\s+set search_path = ''/i);
  assert.match(sql, /m\.auth_user_id = \(select auth\.uid\(\)\)/i);
  assert.match(sql, /m\.approval_status = 'approved'/i);
  assert.match(sql, /m\.status = 'active'/i);
  assert.match(sql, /m\.member_type in \('sponsor', 'non_sponsor'\)/i);
  assert.match(sql, /final_attendance_type := 'waiting'/i);
  assert.match(sql, /on conflict \(meeting_id, member_id\)\s+do update/i);
  assert.doesNotMatch(sql, /\bgrant\b|\brevoke\b|alter policy|drop policy|disable row level security/i);
  assert.doesNotMatch(sql, /create or replace function public\.(?:submit_guest|set_guest|finalize_guest)/i);
});
