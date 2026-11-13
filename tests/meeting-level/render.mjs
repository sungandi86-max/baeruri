import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createServer} from 'vite';
const server=await createServer({server:{middlewareMode:true},appType:'custom'});
try {
 const {PollView}=await server.ssrLoadModule('/src/components/screens/PollView.jsx');
 const {MeetingOverview}=await server.ssrLoadModule('/src/components/screens/MeetingOverview.jsx');
 const {LiveCourt}=await server.ssrLoadModule('/src/components/screens/LiveCourt/index.jsx');
 const member={id:'10000000-0000-4000-8000-000000000001',name:'합성회원',level:'C',feeType:'월비'};
 const event={id:'20000000-0000-4000-8000-000000000001',date:'2099-01-01',start:'15:00',end:'18:00',capacity:20,courtCount:2};
 const rows=[{meeting_id:event.id,member_id:member.id,participant_level:'B'}];
 const html=renderToStaticMarkup(React.createElement(PollView,{members:[member],events:[event],votes:{},viewerMemberId:member.id,currentMember:member,attendanceRows:rows,onSubmitAttendance:()=>{}}));
 assert.match(html,/이번 정모 참가급수/);assert.match(html,/<option value="B" selected="">B/);assert.match(html,/프로필 기본 급수는 바뀌지 않아요/);
 console.log('PASS real PollView renders saved meeting B with profile C');
 const input={event,members:[member],votes:{},participants:[{...member,level:'B',vote:'참석'}],currentMember:member,viewerMemberId:member.id,attendanceTypes:{},onNavigate:()=>{},onBack:()=>{},canEditLevels:true,onUpdateParticipantLevel:()=>{}};
 const ordinary=renderToStaticMarkup(React.createElement(MeetingOverview,{...input,canManage:false}));
 assert.doesNotMatch(ordinary,/참석자 설정/);
 const operator=renderToStaticMarkup(React.createElement(MeetingOverview,{...input,canManage:true}));
 assert.match(operator,/합성회원 참석자 설정/);
 console.log('PASS operator settings rendered only with operator permissions');
 const field=renderToStaticMarkup(React.createElement(LiveCourt,{members:[member],events:[event],votes:{},attendance:{},canManage:true}));
 for(const name of ['코트','대기열','경기기록'])assert.match(field,new RegExp(`>${name}</button>`));
 console.log('PASS real LiveCourt renders three field sections');
} finally {await server.close();}
