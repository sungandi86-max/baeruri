import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const attendanceSource = await readFile(new URL('../src/components/screens/AttendanceManage.jsx', import.meta.url), 'utf8');
const routerSource = await readFile(new URL('../src/components/layout/AppScreenRouter.jsx', import.meta.url), 'utf8');

test('AttendanceManage mounts exactly one operator partner directory and one dialog', () => {
  assert.equal((attendanceSource.match(/useOperatorMeetingPartners\s*\(/g) || []).length, 1);
  assert.match(attendanceSource, /operatorPartnerApi/);
  assert.equal((attendanceSource.match(/<OperatorPreferredPartnerDialog\b/g) || []).length, 1);
  assert.match(attendanceSource, /<PreferredPartnerRequestList directory=\{operatorPartnerDirectory\}/);
  assert.doesNotMatch(attendanceSource, /<PreferredPartnerRequests\b/);
});

test('participant options require canonical server context and actual operator capability', () => {
  assert.match(attendanceSource, /operatorPartnersEnabled && operatorPartnerDirectory\.ready/);
  assert.match(attendanceSource, /operatorParticipantById\.get\(String\(row\.id\)\)/);
  assert.match(attendanceSource, /<OperatorPartnerOptionsButton/);
  assert.match(routerSource, /data\.meetingSource === "supabase" && actualPermissions\.attendanceManage/);
});

test('guest note remains canonical read-only context and local placeholders are not mutation targets', () => {
  assert.match(attendanceSource, /activePartnerRequester/);
  assert.match(attendanceSource, /requester=\{activePartnerRequester\}/);
  assert.doesNotMatch(attendanceSource, /guestDetails\[[^\]]+\].*OperatorPartner/);
  assert.doesNotMatch(attendanceSource, /note.*partnerId|partnerId.*note/i);
});

test('save result is explicit and refreshed directory remains authoritative', () => {
  assert.match(attendanceSource, /operatorPartnerDirectory\.saveForMember/);
  assert.match(attendanceSource, /result\.ok/);
  assert.match(attendanceSource, /operatorPartnerSuccess/);
  assert.match(attendanceSource, /operatorPartnerError/);
});

test('stale save results are ignored instead of surfacing after a scope change', () => {
  assert.match(attendanceSource, /if \(result\?\.ignored\) return;/);
});

test('dialog opening refreshes the operator RPC context before exposing guest details', () => {
  assert.match(attendanceSource, /const context = await operatorPartnerDirectory\.refresh\(\);/);
  assert.match(attendanceSource, /context\?\.participants\?\.find/);
  assert.match(attendanceSource, /if \(!refreshedParticipant\)/);
  assert.match(attendanceSource, /setActivePartnerRequesterId\(refreshedParticipant\.id\)/);
});
