import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const poll = source('src/components/screens/PollView.jsx');
const field = source('src/components/ui/PreferredPartnerField.jsx');

test('member submission saves attendance first, then guest intent, with unchanged absence path', () => {
  const start = poll.indexOf('const vote = async');
  const attendance = poll.indexOf('await onSubmitAttendance(', start);
  const guest = poll.indexOf('await setGuestPartnerIntent(', start);
  assert.ok(start > 0 && attendance > start && guest > attendance);
  assert.match(poll, /if \(guestDraft && attendanceType === "attending"\)/);
  assert.match(poll, /if \(!result\.ok\) \{[\s\S]*?return;[\s\S]*?await setGuestPartnerIntent/);
  assert.match(poll, /type === "absent" \? "absent" : "cancelled"/);
});

test('draft belongs to meeting and member, and malformed names block before attendance write', () => {
  assert.match(poll, /const draftKey = `\$\{selectedEvent\.id\}:\$\{member\.id\}`/);
  assert.match(poll, /guestDraft\.guestName\.trim\(\)\.length < 2/);
  assert.match(poll, /guestDraft\.guestName\.trim\(\)\.length > 60/);
  assert.match(poll, /onGuestDraftChange=\{/);
});

test('partial save failure tells the truth and never retries attendance by itself', () => {
  assert.match(poll, /참석 신청은 완료됐지만 게스트 파트너 요청은 저장되지 않았어요/);
  assert.match(poll, /setGuestPartnerSaveRevision\(\(value\) => value \+ 1\)/);
  assert.match(poll, /setCombinedSaving\(false\)/);
});

test('before attendance there is one save button; existing applicant can edit guest request', () => {
  assert.match(field, /아래 참석 신청 버튼을 누르면 게스트 파트너 요청도 함께 저장돼요/);
  assert.match(field, /\{hasApplication \? <div className="mt-3 flex flex-wrap gap-2">/);
  assert.match(field, /onClick=\{\(\) => saveGuest\(guestName\.trim\(\)\)\}/);
  assert.match(field, /onGuestDraftChange/);
  assert.match(field, /게스트 이름 입력/);
});
