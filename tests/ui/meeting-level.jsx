import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { PollView } from '../../src/components/screens/PollView';
import { MeetingOverview } from '../../src/components/screens/MeetingOverview';
import { LiveCourt } from '../../src/components/screens/LiveCourt';
import { useMeetingAttendance } from '../../src/hooks/useMeetingAttendance';
import '../../src/index.css';
const id='10000000-0000-4000-8000-000000000003';
const members=[{id,name:'합성회원3',level:'C',gender:'여',birth_year:1986,feeType:'월비'}];
const events=[{id:'20000000-0000-4000-8000-000000000001',date:new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date()),title:'참가급수 검증',capacity:10,start:'15:00',end:'18:00',courtCount:2}];
function Harness(){
  const d=useMeetingAttendance({enabled:true,events});
  const [view,setView]=useState('poll');const [operator,setOperator]=useState(false);
  const me=members[0];
  const participants=d.rows.filter(r=>r.member_id===id).map(r=>({...me,level:r.participant_level,vote:'참석',attendance:r.checked_in?'출석':null,applicationTime:Date.parse(r.created_at)}));
  return <main className="mx-auto max-w-5xl p-4"><p>격리 PostgreSQL · 합성 데이터</p><nav className="flex flex-wrap gap-3 py-3">{[['poll','신청화면'],['overview','정모정보'],['field','현장운영']].map(([key,label])=><button key={key} onClick={()=>setView(key)}>{label}</button>)}<button onClick={()=>setOperator(!operator)}>{operator?'회원으로 보기':'운영진으로 보기'}</button></nav>
    {view==='poll'?<PollView members={members} events={events} votes={d.voteMap} attendanceTypes={d.attendanceTypes} attendanceRows={d.rows} viewerMemberId={id} currentMember={me} onSubmitAttendance={d.submit} onUpdateParticipantLevel={d.updateLevel} attendanceSaving={d.saving} setVotes={()=>{}} setPayments={()=>{}} setAttendance={()=>{}}/>:null}
    {view==='overview'?<MeetingOverview event={events[0]} members={members} votes={d.voteMap} participants={participants} viewerMemberId={id} currentMember={me} attendanceTypes={d.attendanceTypes} canManage={operator} attendanceManage={{canMutate:operator}} canEditLevels={operator} onUpdateParticipantLevel={d.updateLevel} onRefreshMembers={d.refresh} onNavigate={()=>setView('poll')} onBack={()=>setView('poll')}/>:null}
    {view==='field'?<LiveCourt members={members} events={events} votes={d.voteMap} attendance={{}} canManage={operator} canMutate={operator} viewerMemberId={id} onNavigate={()=>setView('poll')}/>:null}
  </main>
}
createRoot(document.getElementById('root')).render(<Harness/>);
