import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {GuestMeetingInvite} from '../../src/components/screens/GuestMeetingInvite';
import {MeetingGuestInviteManager} from '../../src/components/screens/guest/MeetingGuestInviteManager';
import '../../src/index.css';
let application=null,invalid=false,rows=[];
const token='a'.repeat(64);
const api={
 preview:async()=>{if(invalid)throw new Error('GUEST_INVITE_UNAVAILABLE');return {title:'11월 14일 토요일 정모',date:'2026-11-14',start:'15:00',end:'18:00',place:'공릉로 265',expires_at:'2026-11-14T09:00:00Z'};},
 status:async()=>{if(invalid)throw new Error('GUEST_INVITE_UNAVAILABLE');return application;},
 submit:async(_,profile)=>{application={name:profile.name,level:profile.level,gender:profile.gender,age_group:profile.ageGroup,status:'waiting',paid:false,checked_in:false,matches:[]};},
 cancel:async()=>{application.status='cancelled';},
 list:async()=>[...rows],
 create:async(_,replace)=>{rows=rows.map(r=>r.id===replace?{...r,revoked:true}:r);const issued={id:String(rows.length+1),token,expires_at:'2026-11-14T09:00:00Z'};rows.unshift(issued);return issued;},
 revoke:async(id)=>{rows=rows.map(r=>r.id===id?{...r,revoked:true}:r);},
};
function Harness(){
 const [signed,setSigned]=useState(false);const [member,setMember]=useState(false);const [rev,setRev]=useState(0);
 const auth={authUser:signed?{id:'synthetic-kakao'}:null,session:signed?{}:null,initialLoading:false,configured:true,memberRow:member?{approval_status:'approved'}:null,
 signInWithKakao:({returnPath})=>{if(returnPath!==`/guest/invite/${token}`)throw Error('unsafe return');setSigned(true);},signOut:()=>setSigned(false)};
 return <><nav aria-label="합성 QA 제어" className="flex flex-wrap gap-2 bg-white p-3"><button className="min-h-12 px-3" onClick={()=>setMember(!member)}>기존 회원 전환</button><button className="min-h-12 px-3" onClick={()=>{invalid=true;setRev(x=>x+1);}}>만료 시뮬레이션</button><button className="min-h-12 px-3" onClick={()=>{application={name:'가상 게스트',level:'D',age_group:'30대',status:'selected',paid:true,checked_in:true,amount:5000,matches:[{court:1,status:'playing',players:[{name:'가상 게스트',level:'D'},{name:'게스트 참가자',level:null},{name:'가상 상대1',level:'C'},{name:'가상 상대2',level:'D'}]}]};setRev(x=>x+1);}}>코트 배정 시뮬레이션</button></nav>{new URLSearchParams(location.search).has('operator')?<main className="mx-auto max-w-3xl p-4"><MeetingGuestInviteManager meetingId="synthetic-meeting" api={api}/></main>:<GuestMeetingInvite key={`${signed}-${rev}`} token={token} auth={auth} api={api}/>}</>;
}
createRoot(document.getElementById('root')).render(<Harness/>);
