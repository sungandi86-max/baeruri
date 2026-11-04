import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {PreferredPartnerEditor} from '../../src/components/ui/PreferredPartnerField';
import {PreferredPartnerRequestList} from '../../src/components/ui/PreferredPartnerRequests';
import {DrawRecommend} from '../../src/components/screens/LiveCourt/DrawRecommend';
import {useMeetingPartners} from '../../src/hooks/useMeetingPartners';
import {partnerErrorMessage} from '../../src/services/meetingPartners';
import {planPreferredPartners} from '../../src/utils/preferredPartners';
import {makeNext} from '../../src/utils/drawEngine';
import '../../src/index.css';
const ids=Array.from({length:8},(_,i)=>`00000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`);
const participants=ids.map((id,i)=>({id,name:i===1||i===2?'합성 동일명':`합성 회원 ${i+1}`,level:i%2?'C':'D',gender:'여',member_type:i===7?'guest':'sponsor',attendance_type:i===2?'waiting':'attending'}));
let rows=[];let currentParticipants=participants;let version=0;
const api={fetchMeetingPartnerContext:async()=>({revision:'a'.repeat(32),requests:rows.map(r=>({...r})),participants:currentParticipants}),subscribeMeetingPartners:()=>()=>{},partnerErrorMessage,
 saveMeetingPartnerRequest:async({meetingId,partnerId,version:expected})=>{if(partnerId===ids[0])throw new Error('PARTNER_SELF_REJECTED');if(expected!==version)throw new Error('PARTNER_VERSION_CONFLICT');version++;const row={meeting_id:meetingId,requester_id:ids[0],partner_id:partnerId,request_version:version,games:0};rows=[row];return row}};
let rejectPending;const raceFetches=[];
const raceApi={...api,fetchMeetingPartnerContext:async(id)=>{raceFetches.push(id);return{revision:(id==='A'?'a':'b').repeat(32),requests:[],participants:[]}},saveMeetingPartnerRequest:()=>new Promise((_,reject)=>{rejectPending=reject})};
function RaceProbe(){const [meetingId,setMeeting]=useState('A');const dir=useMeetingPartners({meetingId,enabled:true},raceApi);return <section className="mt-8 rounded-2xl border p-4"><h2>정모 전환 비동기 회귀</h2><button className="min-h-12 mr-3" onClick={()=>dir.save('partner',0)}>A 저장 대기</button><button className="min-h-12 mr-3" onClick={()=>setMeeting('B')}>정모 B 전환</button><button className="min-h-12" onClick={()=>rejectPending?.(new Error('PARTNER_VERSION_CONFLICT'))}>A 저장 실패</button><output aria-label="정모 전환 결과">{meetingId} {dir.ready?'READY':'NOT READY'} / A fetch {raceFetches.filter(x=>x==='A').length}</output></section>}
function Harness(){const [mode,setMode]=useState('member');const directory=useMeetingPartners({meetingId:'synthetic-meeting',enabled:true},api);const displayName=id=>participants.find(m=>m.id===id)?.name||'합성 회원';
const queue=participants.filter(m=>m.attendance_type==='attending').map(m=>m.id);const plan=planPreferredPartners({requests:directory.requests,matches:[],meetingId:'synthetic-meeting',eligibleIds:queue,activeQueue:queue});
const next=makeNext({activeQueue:queue,activeCourts:[{name:'1코트',status:'대기'}],recentPairs:[],gameResults:[],partnerRequests:plan.requests,forbiddenPartnerPairs:plan.forbiddenPairs,selectedEventId:'synthetic-meeting',members:participants,guestDetails:{},queueJoinedAt:{},nowTick:0,matchType:'여복',supportBeginner:false,levelScores:{C:3,D:2}});
return <main className="mx-auto w-full max-w-5xl space-y-4 p-4"><p className="text-xs text-baeruri-secondary">합성 데이터 · 서버 모의 · 운영 DB 연결 없음</p><nav className="flex gap-3"><button className="min-h-12" onClick={()=>setMode('member')}>회원 화면</button><button className="min-h-12" onClick={()=>setMode('staff')}>운영진 화면</button></nav>
{mode==='member'?<section className="mx-auto max-w-2xl rounded-[24px] border border-baeruri-border bg-white p-4"><h1 className="font-baeruri-display text-[22px]">정모 참석 신청</h1><p className="mt-2 text-sm">2099-11-07 (토) · 합성 정모</p><PreferredPartnerEditor directory={directory} memberId={ids[0]} hasApplication/><label className="mt-4 block text-sm">비고 (기존 필드 유지)<textarea className="mt-2 w-full rounded-2xl border p-3"/></label><button className="mt-3 min-h-12 text-sm underline" onClick={()=>{currentParticipants=participants.filter(m=>m.id!==rows[0]?.partner_id);directory.refresh()}}>선택 파트너 참석 취소 모의</button><RaceProbe/></section>:<><PreferredPartnerRequestList directory={directory}/><DrawRecommend next={next} activeQueue={queue} currentCourtPlayers={[]} partnerRequests={[]} partnerA="" setPartnerA={()=>{}} partnerB="" setPartnerB={()=>{}} partnerRequestType="normal" setPartnerRequestType={()=>{}} addPartnerRequest={()=>{}} removePartnerRequest={()=>{}} startGame={()=>{}} displayName={displayName} displayTeam={team=>team.map(displayName).join(' + ')} teamScore={()=>6} getGender={()=>'여'} matchType="여복" preferredStatuses={plan.statuses}/></>}
</main>}
createRoot(document.getElementById('root')).render(<Harness/>);
