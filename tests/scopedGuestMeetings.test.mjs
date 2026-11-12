import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { scopedGuestAccessRefreshDelay, scopedGuestAdmissionLabel, scopedGuestChatView } from '../src/utils/scopedGuestMeetingState.js';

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

test('controlled clock keeps 6h01 blocked and refetch result at the exact boundary mounts chat',()=>{
 const opensAt='2026-11-14T03:00:00.000Z';
 const minuteBefore=Date.parse(opensAt)-60_000;
 const blockedAccess={can_read:false,reason:'guest_window_not_open',opens_at:opensAt};
 assert.equal(scopedGuestAccessRefreshDelay(blockedAccess,minuteBefore),60_000);
 assert.equal(scopedGuestChatView('approved',blockedAccess),'preopen');
 assert.equal(scopedGuestAccessRefreshDelay(blockedAccess,Date.parse(opensAt)),30_000);
 assert.equal(scopedGuestChatView('approved',{can_read:true,can_write:true}),'chat');
});

test('status labels execute for waiting, confirmed and revoked admissions',()=>{
 assert.equal(scopedGuestAdmissionLabel('pending'),'운영진 확인을 기다리고 있어요');
 assert.equal(scopedGuestAdmissionLabel('approved'),'참석 확정');
 assert.equal(scopedGuestAdmissionLabel('revoked'),'참가 승인이 취소되었어요');
});

test('clock skew never creates a zero-loop and a distant boundary is periodically capped',()=>{
 const access={can_read:false,reason:'guest_window_not_open',opens_at:'2026-12-20T00:00:00.000Z'};
 assert.equal(scopedGuestAccessRefreshDelay(access,Date.parse('2026-12-20T00:00:01.000Z')),30_000);
 assert.equal(scopedGuestAccessRefreshDelay(access,Date.parse('2026-11-11T00:00:00.000Z')),15*60_000);
});

test('route effect owns timer cleanup and explicit refresh re-reads a changed schedule',()=>{
 assert.doesNotMatch(screen,/useEffect\(load,/);
 assert.match(screen,/useEffect\(\(\) => \{\s*void load\(\);\s*\}, \[load, auth\.authUser\?\.id\]\)/);
 assert.match(screen,/window\.setTimeout\(load, delay\)/);
 assert.match(screen,/window\.clearTimeout\(timer\)/);
 assert.match(screen,/auth\.authUser\?\.id, meetingId, load/);
 assert.match(screen,/onClick=\{load\}>다시 확인/);
});
