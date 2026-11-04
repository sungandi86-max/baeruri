import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { GuestRecruitment } from '../../src/components/screens/GuestRecruitment';
import { PollView } from '../../src/components/screens/PollView';
import { ToastProvider } from '../../src/hooks/useToast';
import '../../src/index.css';

const RealDate = Date;
globalThis.Date = class extends RealDate {
  constructor(...args) { super(...(args.length ? args : ['2026-11-06T18:01:00+09:00'])); }
  static now() { return RealDate.parse('2026-11-06T18:01:00+09:00'); }
};
const members = [
  { id: 'synthetic-member', name: '합성 회원', memberType: '스폰', status: '활동', level: 'C' },
  { id: 'synthetic-guest', name: '합성 게스트', memberType: '게스트', status: '활동', level: 'D' },
];
function Harness() {
  const [screen, setScreen] = useState('guest');
  const [scenario, setScenario] = useState('open');
  const [votes, setVotes] = useState({});
  const [payments, setPayments] = useState([]);
  const [attendance, setAttendance] = useState({});
  const event = { id: 'synthetic-meeting', title: '합성 정모', date: scenario === 'past' ? '2026-11-05' : '2026-11-07', start: '15:00', end: '18:00', capacity: 20, status: scenario };
  return <ToastProvider><main className="mx-auto max-w-6xl space-y-4 p-4">
    <p className="text-sm text-baeruri-secondary">합성 데이터 · 금요일 18:01 기준 · 운영 DB 연결 없음</p>
    <nav className="flex flex-wrap gap-3">{['guest', 'member', 'staff'].map((value) => <button data-screen={value} key={value} className="min-h-12 rounded-2xl border px-4" onClick={() => setScreen(value)}>{{ guest: '게스트 화면', member: '회원 화면', staff: '운영진 화면' }[value]}</button>)}</nav>
    <label>정모 상태 <select aria-label="합성 정모 상태" className="min-h-12 rounded-2xl border px-4" value={scenario} onChange={(e) => setScenario(e.target.value)}>{['open', 'cancelled', 'closed', 'finished', 'past'].map((value) => <option key={value}>{value}</option>)}</select></label>
    {screen === 'member' ? <PollView members={members} events={[event]} votes={votes} setVotes={setVotes} setPayments={setPayments} setAttendance={setAttendance} viewerMemberId="synthetic-member" />
      : <GuestRecruitment key={`${screen}-${scenario}`} events={[event]} eventId={event.id} votes={votes} setVotes={setVotes} payments={payments} setPayments={setPayments} members={members} viewerMemberId="synthetic-guest" adminMode={screen === 'staff'} onNavigate={() => {}} />}
  </main></ToastProvider>;
}
createRoot(document.getElementById('root')).render(<Harness />);
