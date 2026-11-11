import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const migrationsDir = new URL('../../supabase/migrations/', import.meta.url);
const migrationFiles = readdirSync(migrationsDir).filter((name) => name.endsWith('.sql')).sort();
const baselineFiles = migrationFiles.filter((name) => name <= '20261111121000_share_meeting_guest_invite.sql');
const migrationText = baselineFiles.map((name) => readFileSync(new URL(`../../supabase/migrations/${name}`, import.meta.url), 'utf8')).join('\n');

test('baseline is the deployed shared-link/iPhone source and has no chat schema yet', () => {
  const packageJson = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
  assert.equal(packageJson.scripts?.build, 'vite build');
  assert.ok(migrationFiles.includes('20261111121000_share_meeting_guest_invite.sql'));
  assert.doesNotMatch(migrationText, /create\s+table\s+(?:if\s+not\s+exists\s+)?public\.meeting_chat_messages\b/i);
  assert.doesNotMatch(migrationText, /create(?:\s+or\s+replace)?\s+function\s+public\.send_meeting_chat_message\b/i);
});
test('baseline protections that chat must preserve are present', () => {
  assert.match(migrationText, /scoped_guest_no_direct_access/);
  assert.match(migrationText, /guard_client_table_write/);
  assert.match(migrationText, /unique\s*\(auth_user_id\s*,\s*meeting_id\)/i);
  assert.match(migrationText, /meeting_guest_invites_one_active_per_meeting/);
  assert.match(migrationText, /at\s+time\s+zone\s+'Asia\/Seoul'/i);
});

test('baseline shared-link submission is already multi-account and payment-neutral', () => {
  const shared = readFileSync(new URL('../../supabase/migrations/20261111121000_share_meeting_guest_invite.sql', import.meta.url), 'utf8');
  const submit = shared.match(/create\s+or\s+replace\s+function\s+public\.submit_meeting_guest_invite[\s\S]*?(?=\n-- Preserve grants)/i)?.[0] || '';
  assert.match(submit, /insert\s+into\s+public\.meeting_guest_admissions/i);
  assert.match(submit, /insert\s+into\s+public\.guest_applications\s*\([^)]*status[^)]*\)\s*values\s*\([^;]*'waiting'/i);
  assert.doesNotMatch(submit, /fee_payments|set_guest_fee_paid|paid\s*=\s*true/i);
});
