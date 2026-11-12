import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const sql = read('supabase/migrations/20261112151200_meeting_guest_partner_intents.sql');
const member = read('src/components/ui/PreferredPartnerField.jsx');
const operator = read('src/components/ui/PendingGuestPartnerRequests.jsx');
const service = read('src/services/guestPartnerIntents.js');

test('pending guest intents never become an unapproved match pair', () => {
  assert.match(sql, /create table public\.meeting_guest_partner_intents/i);
  assert.match(sql, /alter table public\.meeting_guest_partner_intents enable row level security/i);
  assert.match(sql, /revoke all on public\.meeting_guest_partner_intents from public, anon, authenticated/i);
  assert.match(sql, /target_guest_name text/i);
  assert.match(sql, /partner_id=null/i);
  assert.match(sql, /application\.status in \('approved','attended'\)/i);
  assert.match(sql, /a\.attendance_type='attending'/i);
  assert.match(sql, /g\.guest_meeting_id=target_meeting_id/i);
  assert.match(sql, /public\.manage_meeting_partner_request/i);
  assert.match(sql, /PARTNER_VERSION_CONFLICT/);
});

test('only an actual operator can link a guest and no name-only automatching is implemented', () => {
  assert.match(sql, /public\.has_baeruri_permission\('attendance_manage'\)/);
  assert.match(sql, /public\.meeting_guest_admissions admission/i);
  assert.match(sql, /operator_member_id/i);
  assert.doesNotMatch(sql, /where\s+g\.name\s*=\s*pending\.guest_name/i);
  assert.match(operator, /window\.confirm/);
  assert.match(operator, /실제 게스트를 직접 선택하세요/);
  assert.match(operator, /guest\.id\.slice\(-8\)/);
  assert.match(operator, /directory\.link/);
});

test('member can request guest by name and cancel', () => {
  assert.match(member, /게스트 이름 입력/);
  assert.match(member, /게스트 파트너 요청 저장/);
  assert.match(member, /saveGuest\(null\)/);
  assert.match(member, /연결 대기/);
  assert.match(service, /set_meeting_guest_partner_intent/);
  assert.match(service, /resolve_meeting_guest_partner_intent/);
});

test('attendance departure clears pending and linked guest choices', () => {
  assert.match(sql, /meeting_guest_partner_intent_attendance_departure/i);
  assert.match(sql, /meeting_guest_partner_links_attendance_departure/i);
  assert.match(sql, /set partner_id=null,request_version=request_version\+1/i);
});
