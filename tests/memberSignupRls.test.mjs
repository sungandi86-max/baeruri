import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/components/auth/MemberProfileForm.jsx', import.meta.url), 'utf8');

test('new member signup leaves membership type unset until operator approval', () => {
  assert.match(source, /supabase\.from\("members"\)\.insert\(\{ \.\.\.profile, auth_user_id: authUser\.id \}\)/);
  assert.doesNotMatch(source, /\.insert\(\{[^\n]*member_type:\s*["']sponsor["']/);
});

test('pending signup keeps required referral and profile fields', () => {
  for (const field of ['birth_date', 'birth_year', 'gender', 'level', 'avatar_path', 'referral_source', 'referral_source_detail']) {
    assert.match(source, new RegExp(field + ':'));
  }
  assert.match(source, /supabase\.rpc\("update_pending_profile"/);
});
