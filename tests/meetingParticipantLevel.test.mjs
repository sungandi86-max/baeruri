import test from 'node:test';
import assert from 'node:assert/strict';
import { applyMeetingParticipantLevels, retainQueuedRecommendation } from '../src/utils/meetingParticipantLevel.js';
import { buildSupabaseCourts } from '../src/hooks/court/courtModel.js';
import { buildServerCourtMatchReadModels } from '../src/services/courtMatchHistoryModel.js';

test('meeting grade overrides only the selected meeting, preserving global profile and legacy fallback', () => {
  const members = [{id:'1',level:'C'},{id:'2',level:'D'}];
  const rows = [{meeting_id:'A',member_id:'1',participant_level:'B'},{meeting_id:'B',member_id:'1',participant_level:'F'}];
  assert.equal(applyMeetingParticipantLevels(members,rows,'A')[0].level,'B');
  assert.equal(applyMeetingParticipantLevels(members,rows,'B')[0].level,'F');
  assert.equal(applyMeetingParticipantLevels(members,rows,'A')[1].level,'D');
  assert.equal(members[0].level,'C');
});
test('queued teams survive another court finishing and elapsed clock changes', () => {
  const previous = { scope:'A:C', match:{a:['1','2'],b:['3','4'],court:'대기'} };
  const candidate = {a:['5','1'],b:['4','6'],court:'1코트'};
  const result = retainQueuedRecommendation(previous,candidate,['1','2','3','4','5','6'],'A:C',[{name:'1코트',status:'대기'}]);
  assert.deepEqual(result,{a:['1','2'],b:['3','4'],court:'1코트'});
  assert.equal(retainQueuedRecommendation(previous,candidate,['1','3','4'],'A:C',[]),candidate);
  assert.equal(retainQueuedRecommendation(previous,candidate,['1','2','3','4'],'B:C',[]),candidate);
  assert.equal(retainQueuedRecommendation(previous,candidate,['1','2','3','4'],'A:B',[]),candidate);
});
test('playing and finished models retain persisted grade after a profile/meeting edit', () => {
  const row={id:'g',meeting_id:'A',status:'playing',court_number:1,started_at:'2026-11-13T05:00:00Z',
    player1_member_id:'1',player1:{name:'박숙현',level:'S',birth_year:1986},participant_levels:{'1':'C'}};
  assert.equal(buildSupabaseCourts([row],1)[0].participantLevels['1'],'C');
  assert.equal(buildServerCourtMatchReadModels([{...row,status:'finished'}])[0].aDisplay[0],'박숙현 40C');
});
test('automatic draw balances using meeting grades instead of equal profile grades', async () => {
  const {loadPure}=await import('./helpers/loadPure.mjs');
  const {makeNext}=await loadPure('src/utils/drawEngine.js');
  const members=['1','2','3','4'].map(id=>({id,name:id,level:'C',gender:'여'}));
  const rows=[{meeting_id:'A',member_id:'1',participant_level:'S'},{meeting_id:'A',member_id:'4',participant_level:'S'}];
  const scoped=applyMeetingParticipantLevels(members,rows,'A');
  const next=makeNext({members:scoped,activeQueue:members.map(m=>m.id),activeCourts:[{name:'1코트',status:'대기'}],recentPairs:[],gameResults:[],partnerRequests:[],selectedEventId:'A',guestDetails:{},queueJoinedAt:{},nowTick:0,matchType:'여복',supportBeginner:false,levelScores:{S:7,C:3}});
  assert.ok(![next.a,next.b].some(team=>team.includes('1')&&team.includes('4')),'two S players must be split into balanced teams');
  assert.equal(members[0].level,'C');
});
