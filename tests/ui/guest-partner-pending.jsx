import React, {useMemo, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {PreferredPartnerEditor} from '../../src/components/ui/PreferredPartnerField';
import {PendingGuestPartnerRequests} from '../../src/components/ui/PendingGuestPartnerRequests';
import {useGuestPartnerIntents} from '../../src/hooks/useGuestPartnerIntents';
import '../../src/index.css';

const meetingId='70000000-0000-4000-8000-000000000001';
const requesterId='60000000-0000-4000-8000-000000000002';
const guestId='60000000-0000-4000-8000-000000000009';
let pending=[];
let requests=[];
let approved=false;
let nextVersion=0;
const participants=[
 {id:requesterId,name:'요청회원',member_type:'non_sponsor',level:'C',attendance_type:'attending'},
 {id:guestId,name:'김게스트',member_type:'guest',level:'C',attendance_type:'attending',application_status:'approved'},
];
const guestApi={
 async fetchGuestPartnerIntents(){return pending.map(x=>({...x}));},
 async setGuestPartnerIntent({meetingId:mid,guestName,version}){
  if(mid!==meetingId||version!==(pending[0]?.intent_version||0))throw Error('PARTNER_VERSION_CONFLICT');
  if(!guestName){pending=[];return null;}
  nextVersion++;pending=[{meeting_id:meetingId,requester_id:requesterId,guest_name:guestName,intent_version:nextVersion}];return pending[0];
 },
 async resolveGuestPartnerIntent({meetingId:mid,requesterId:id,guestId:target,intentVersion,partnerVersion}){
  if(mid!==meetingId||id!==requesterId||target!==guestId||!approved||intentVersion!==pending[0]?.intent_version||partnerVersion!==(requests[0]?.request_version||0))throw Error('PARTNER_GUEST_NOT_APPROVED');
  requests=[{meeting_id:meetingId,requester_id:requesterId,partner_id:guestId,request_version:partnerVersion+1,games:0}];
  pending=[];return requests[0];
 },
 async dismissGuestPartnerIntent({intentVersion}){
  if(intentVersion!==pending[0]?.intent_version)throw Error('PARTNER_VERSION_CONFLICT');
  pending=[];return true;
 }
};
const memberDirectory={requests:[],participants:[],ready:true,saving:false,loading:false,error:'',
 save:async()=>({ok:true,message:'저장 완료'}),refresh:async()=>null};
function Harness(){
 const [mode,setMode]=useState('member');
 const [isApproved,setApproved]=useState(false);
 const [revision,setRevision]=useState(0);
 const intent=useGuestPartnerIntents({meetingId,enabled:mode==='member'},guestApi);
 const operatorApi=useMemo(()=>guestApi,[]);
 const onLinked=async()=>{setRevision(v=>v+1);return true;};
 return <main className="mx-auto max-w-xl space-y-4 p-3">
 <p className="text-xs">합성 데이터·운영 DB 접속 없음</p>
 <nav className="flex gap-2"><button type="button" onClick={()=>setMode('member')} className="min-h-12 rounded-xl border px-3">정회원</button><button type="button" onClick={()=>setMode('operator')} className="min-h-12 rounded-xl border px-3">운영진</button></nav>
 {mode==='member'?<section className="rounded-2xl border bg-white p-3"><h1 className="text-xl font-bold">정모 참석 신청</h1><PreferredPartnerEditor directory={memberDirectory} guestIntents={intent} memberId={requesterId} hasApplication enabled/></section>:
 <section className="rounded-2xl border bg-white p-3"><h1 className="text-xl font-bold">정모 참석자 관리</h1><button type="button" className="min-h-12 rounded-xl border px-3" onClick={()=>{approved=!approved;setApproved(approved);}}>게스트 승인 {isApproved?'완료':'대기'}</button>
 <PendingGuestPartnerRequests meetingId={meetingId} enabled participants={approved?participants:participants.filter(x=>x.member_type!=='guest')} requests={requests} onLinked={onLinked} guestPartnerApi={operatorApi}/><output aria-label="연결 결과">{requests[0]?.partner_id===guestId?'연결 완료':'연결 없음'} · {revision}</output></section>}
 </main>;
}
createRoot(document.getElementById('root')).render(<Harness/>);
