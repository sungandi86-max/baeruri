import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { GuestRecruitment } from '../../src/components/screens/GuestRecruitment';
import { PollView } from '../../src/components/screens/PollView';
import { SupabaseGuestAction } from '../../src/components/screens/guest/SupabaseGuestApplicationList';
import { getGuestRecruitmentPhase } from '../../src/utils/guestRecruitmentPhase';
import { ToastProvider } from '../../src/hooks/useToast';
import '../../src/index.css';
const RealDate = Date;
globalThis.Date = class extends RealDate {
  constructor(...args) { super(...(args.length ? args : ['2026-11-06T18:01:00+09:00'])); }
  static now() { return RealDate.parse('2026-11-06T18:01:00+09:00'); }
};
const members = [
  { id: 'synthetic-member', name: '합성 회원', memberType: '스폰', status: '활동', level: 'C' },
  { id: 'synthetic-other', name: '합성 기존 참석자', memberType: '스폰', status: '활동', level: 'C' },
  { id: 'synthetic-guest', name: '합성 게스트', memberType: '게스트', status: '활동', level: 'D' },
];
function Harness() {
  const [screen, setScreen] = useState('member');
  const [full, setFull] = useState(true);
  const [votes, setVotes] = useState({ synthetic: { 'synthetic-other': '참석' } });
  const [payments, setPayments] = useState([]);
  const [attendance, setAttendance] = useState({});
  const [application, setApplication] = useState(null);
  const event = { id: 'synthetic', title: '합성 대기 신청 정모', date: '2026-11-07', start: '15:00', end: '18:00', capacity: full ? 1 : 20, status: 'open' };
  const reset = (value) => { setScreen(value); setVotes({ synthetic: { 'synthetic-other': '참석' } }); setApplication(null); };
  return <ToastProvider><main className="mx-auto max-w-6xl space-y-4 p-4">
    <p>합성 화면 검증 · DB 연결 없음</p>
    <nav className="flex flex-wrap gap-2">{['member', 'guest', 'server-action'].map((value) => <button key={value} data-screen={value} className="min-h-12 rounded-2xl border px-4" onClick={() => reset(value)}>{value}</button>)}</nav>
    <button data-capacity className="min-h-12 rounded-2xl border px-4" onClick={() => { setFull(!full); reset(screen); }}>{full ? '만석' : '여유'}</button>
    {screen === 'member' ? <PollView members={members} events={[event]} votes={votes} setVotes={setVotes} setPayments={setPayments} setAttendance={setAttendance} viewerMemberId="synthetic-member" />
      : screen === 'guest' ? <GuestRecruitment events={[event]} eventId={event.id} votes={votes} setVotes={setVotes} payments={payments} setPayments={setPayments} members={members} viewerMemberId="synthetic-guest" adminMode={false} />
      : <SupabaseGuestAction phase={getGuestRecruitmentPhase(event, full ? 0 : 19)} application={application} saving={false} onApply={() => setApplication({ status: 'waiting' })} onCancel={() => setApplication({ status: 'cancelled' })} />}
  </main></ToastProvider>;
}
createRoot(document.getElementById('root')).render(<Harness />);
