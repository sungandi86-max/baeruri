import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const migration = read('supabase/migrations/20261104104000_order_meeting_child_locks.sql');
const functions = [...migration.matchAll(/-- Source: ([^;]+); (\w+)\n([\s\S]*?)(?=\n-- Source:|$)/g)];
test('new lock migration replaces precisely ten reviewed functions without ACL changes', () => {
  assert.equal(functions.length, 10);
  assert.doesNotMatch(migration, /\b(?:grant|revoke|create trigger|alter role)\b/i);
});
for (const [, source, name, replacement] of functions) test(`SQL TEXT ONLY: ${name} retains original body except meeting-first lock`, () => {
  const original = read(`supabase/migrations/${source}`);
  const restored = replacement.replace(/\n  -- BEGIN MEETING FIRST LOCK\n[\s\S]*?  -- END MEETING FIRST LOCK\n/, '').trim();
  assert.ok(original.includes(restored));
  assert.match(replacement, /security definer\s+set search_path = ''/i);
  const lock = replacement.indexOf('-- BEGIN MEETING FIRST LOCK');
  const write = replacement.search(/(?:update|delete from|insert into) public\.(?:court_wait_queue|attendance|guest_applications|fee_payments)\b/i);
  assert.ok(lock > 0 && lock < write);
  assert.match(replacement, /perform 1 from public.saturday_meetings sm where sm.id=[^;]+ for update;/);
  if (name === 'set_guest_application_status') assert.ok(lock < replacement.indexOf('select * into target_application'));
});
