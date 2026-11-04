import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ParticipationPanel, ParticipationSummary } from '../../src/components/ui/ParticipationPanel';
import { useParticipation } from '../../src/hooks/useParticipation';
import { participationError } from '../../src/services/participation';
import { availableParticipantQueue, eligibleParticipantIds, participationTransition } from '../../src/utils/participation';
import { planPreferredPartners } from '../../src/utils/preferredPartners';
import '../../src/index.css';
const ids = Array.from({ length: 20 }, (_, i) => `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`);
const records = ids.map((member_id, i) => ({ member_id, name: `합성 회원 ${i + 1}`, state: i === 18 ? 'RESTING' : i === 19 ? 'FINISHED_TODAY' : 'ACTIVE', checked_in: i !== 17, version: 0, assigned: false, return_requested: false }));
let fail = false; let active = ids[0]; let listeners = new Set(); let queue = [...ids];
const emit = () => listeners.forEach((fn) => fn());
const api = {
  fetchParticipation: async () => records.map((row) => ({ ...row })), participationError,
  subscribeParticipation: (_, changed, status) => { listeners.add(changed); queueMicrotask(() => status('SUBSCRIBED')); return () => listeners.delete(changed); },
  saveParticipation: async ({ state, version }) => {
    if (fail) throw new Error('private-secret-must-not-display');
    const row = records.find((r) => r.member_id === active);
    if (row.version !== version) throw new Error('PARTICIPATION_VERSION_CONFLICT');
    const result = participationTransition(row, state); if (!result.ok) throw new Error(result.code);
    if (row.state === 'RESTING' && result.state === 'ACTIVE') queue = [...queue.filter((id) => id !== active), active];
    Object.assign(row, { state: result.state, return_requested: result.returnRequested, version: version + 1 }); emit();
  },
  approveParticipationReturn: async ({ memberId, version }) => {
    const row = records.find((r) => r.member_id === memberId);
    if (row.version !== version || !row.return_requested || row.assigned) throw new Error('PARTICIPATION_VERSION_CONFLICT');
    Object.assign(row, { state: 'ACTIVE', return_requested: false, version: version + 1 }); queue = [...queue.filter((id) => id !== memberId), memberId]; emit();
  },
};
let oldStatus; let fetchA = 0;
const raceApi = { ...api, fetchParticipation: async (meeting) => { if (meeting === 'A') fetchA++; return []; }, subscribeParticipation: (meeting, _, status) => { if (meeting === 'A') oldStatus = status; status('SUBSCRIBED'); return () => {}; } };
function RaceProbe() { const [meetingId, setMeeting] = useState('A'); const directory = useParticipation({ meetingId, enabled: true }, raceApi); return <section className="border p-3"><button className="min-h-12" onClick={() => setMeeting('B')}>정모 B 전환</button><button className="min-h-12 ml-3" onClick={() => oldStatus?.('SUBSCRIBED')}>이전 A 연결 지연</button><output aria-label="연결 지연 검사">{meetingId} {directory.ready ? 'READY' : 'NOT READY'} / A 조회 {fetchA}</output></section>; }
function Harness() {
  const [memberId, setMember] = useState(ids[0]); const [mode, setMode] = useState('member'); const [failing, setFail] = useState(false);
  const directory = useParticipation({ meetingId: 'synthetic-meeting', enabled: true }, api);
  const eligible = eligibleParticipantIds(directory.rows); const candidates = availableParticipantQueue(directory.rows, queue, []);
  const plan = planPreferredPartners({ meetingId: 'm', requests: [{ meeting_id: 'm', requester_id: ids[1], partner_id: ids[0] }], matches: [], eligibleIds: eligible, activeQueue: candidates });
  return <main className="mx-auto max-w-5xl space-y-4 p-4"><p className="text-xs">합성 20명 · API 모의 · DB·Auth 연결 없음</p><nav className="flex gap-4"><button className="min-h-12" onClick={() => setMode('member')}>회원 화면</button><button className="min-h-12" onClick={() => setMode('operator')}>운영진 화면</button></nav>
    {mode === 'member' ? <ParticipationPanel key={memberId} directory={directory} memberId={memberId} /> : <ParticipationSummary directory={directory} eligibleCount={candidates.length} />}
    <p aria-label="파트너 연동 결과" className="text-sm">희망 파트너: {plan.statuses[0].reason === 'eligible' ? '우선 편성 가능' : '현재 배정 불가'} · 요청자 일반 후보: {candidates.includes(ids[1]) ? '유지' : '제외'}</p>
    <section className="space-y-3 rounded-2xl border p-4"><h2>합성 검증 조작</h2><label className="block">검증 회원<select className="ml-2 min-h-12 max-w-full border" value={memberId} onChange={(e) => { active = e.target.value; setMember(e.target.value); }}>{records.map((r) => <option value={r.member_id} key={r.member_id}>{r.name}</option>)}</select></label>
      <button className="min-h-12 mr-4 underline" onClick={() => { const row = records.find((r) => r.member_id === memberId); row.assigned = !row.assigned; emit(); }}>확정 경기 보호 전환</button>
      <button className="min-h-12 underline" onClick={() => { fail = !fail; setFail(fail); }}>{failing ? '통신 정상화' : '통신 실패 모의'}</button>
      <output className="block text-sm" aria-label="대기열 순서">복귀 회원 마지막: {queue.at(-1) === memberId ? '예' : '아니오'}</output>
    </section><RaceProbe />
  </main>;
}
createRoot(document.getElementById('root')).render(<Harness />);
