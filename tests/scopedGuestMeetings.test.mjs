import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const service=fs.readFileSync(new URL('../src/services/scopedGuestMeetings.js',import.meta.url),'utf8');
const screen=fs.readFileSync(new URL('../src/components/screens/ScopedGuestMeetings.jsx',import.meta.url),'utf8');
const app=fs.readFileSync(new URL('../src/App.jsx',import.meta.url),'utf8');
const gate=fs.readFileSync(new URL('../src/components/auth/AuthGate.jsx',import.meta.url),'utf8');

test('scoped guest navigation uses caller-owned admission RPCs and never an invite token',()=>{
 assert.match(service,/list_my_meeting_guest_admissions/);
 assert.match(service,/get_my_meeting_guest_admission/);
 assert.doesNotMatch(service,/invite[_ -]?token|meetingGuestInvites/i);
 assert.match(service,/SCOPED_GUEST_MEETING_MISMATCH/);
});

test('read model honors the exact RPC columns and a revocation overrides stale approval',()=>{
 assert.match(service,/row\.approval_revoked_at \? 'revoked'/);
 assert.match(service,/row\.application_status/);
 assert.match(service,/row\.meeting_title/);
 assert.match(service,/row\.meeting_location/);
 assert.match(service,/data\.length !== 1/);
});

test('guest portal exposes request state before approval and only mounts chat after server access',()=>{
 assert.match(screen,/정모 시작 6시간 전부터 채팅방에 입장할 수 있어요/);
 assert.match(screen,/MeetingChatRoom/);
 assert.match(screen,/can_read/);
 assert.match(screen,/pending|waiting/);
 assert.match(screen,/rejected|revoked|cancelled/);
 assert.match(app,/scopedGuestRoute/);
 assert.match(gate,/\/guest\/meetings/);
});
