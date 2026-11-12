import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

const migrationDirectory = new URL('../supabase/migrations/', import.meta.url);

test('authenticated attendance mutations are revoked by the terminal additive migration', () => {
  const matches = readdirSync(migrationDirectory)
    .filter((name) => name.endsWith('_harden_attendance_direct_dml.sql'));

  assert.equal(matches.length, 1, 'expected one generated harden_attendance_direct_dml migration');
  const sql = readFileSync(new URL(matches[0], migrationDirectory), 'utf8');

  assert.match(
    sql,
    /revoke\s+insert\s*,\s*update\s*,\s*delete\s+on\s+(?:table\s+)?public\.attendance\s+from\s+authenticated\s*;/i,
  );
  assert.doesNotMatch(
    sql,
    /(?:grant|revoke)\s+(?:all|select)[\s\S]*public\.attendance[\s\S]*(?:to|from)\s+authenticated/i,
    'the additive migration must preserve the baseline SELECT ACL without reopening or changing it',
  );
  assert.doesNotMatch(
    sql,
    /create\s+(?:or\s+replace\s+)?function|create\s+trigger|alter\s+policy|drop\s+policy|alter\s+table|drop\s+table/i,
  );

  const statements = sql
    .split(';')
    .map((statement) => statement.trim())
    .filter(Boolean);
  assert.equal(statements.length, 1, 'migration must contain only the direct mutation revoke');
});
