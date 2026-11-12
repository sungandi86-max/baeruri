import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AppShell } from '../../src/components/layout/AppShell';
import { LiveCourt } from '../../src/components/screens/LiveCourt';
import { OperatorMeetingSelector } from '../../src/components/ui/OperatorMeetingSelector';
import '../../src/index.css';
const events = ['2026-11-07','2026-11-14','2026-11-21','2026-10-31','2026-10-24'].map((date, i) => ({id:`qa-${i}`, title:`${Number(date.slice(5,7))}월 ${Number(date.slice(8))}일 토요일 정모`,date,start:'15:00',end:'18:00',place:'공릉로 265',courtCount:2,matchType:'여복'}));
const members = Array.from({length:4},(_,i)=>({id:`synthetic-${i}`,name:`가상 선수 ${i+1}`,gender:'여',level:'C',status:'active'}));
const votes = Object.fromEntries(events.map((event,i)=>[event.id,Object.fromEntries(members.slice(0,4-i).map(m=>[m.id,'참석']))]));
function Harness(){
 const [id,setId]=useState('qa-0'); const [tab,setTab]=useState('현장모드');
 const select=(value)=>setId(value);
 return <main className="mx-auto max-w-7xl bg-baeruri-background p-4 text-baeruri-text sm:p-6"><p className="mb-3 text-xs text-baeruri-muted">합성 데이터 · 운영 DB 연결 없음</p><nav className="mb-3 flex gap-2"><button className="min-h-12 px-3" onClick={()=>setTab('현장모드')}>현장운영</button><button className="min-h-12 px-3" onClick={()=>setTab('출석관리')}>참석 관리</button></nav>{tab==='현장모드'?<LiveCourt key={id} members={members} events={new URLSearchParams(location.search).has('empty')?[]:events} votes={votes} attendance={{'qa-0-synthetic-0':'출석'}} eventId={id} onEventChange={select} canManage={!new URLSearchParams(location.search).has('member')} onNavigate={setTab}/>:<OperatorMeetingSelector meetings={events} selectedMeetingId={id} onChange={select}/>}</main>
}
if (new URLSearchParams(location.search).has('shell')) {
 localStorage.setItem('funcock-events',JSON.stringify(events));
 localStorage.setItem('funcock-members',JSON.stringify(members));
 localStorage.setItem('funcock-votes',JSON.stringify(votes));
}
createRoot(document.getElementById('root')).render(new URLSearchParams(location.search).has('shell') ? <AppShell authMember={{id:'synthetic-0',name:'합성 운영진',permissions:{attendanceManage:true},role:['운영진']}}/> : <Harness/>);
