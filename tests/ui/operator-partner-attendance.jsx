import React, { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AttendanceManage } from '../../src/components/screens/AttendanceManage';
import '../../src/index.css';

const meetingId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ids = [
  '11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222222',
  '33333333-3333-4333-8333-333333333333',
];
const participants = [
  { id: ids[0], name: '박운영', level: 'A', member_type: 'sponsor', attendance_type: 'attending', application_status: 'attending', guest_note: null },
  { id: ids[1], name: '김회원', level: 'B', member_type: 'non_sponsor', attendance_type: 'attending', application_status: 'attending', guest_note: null },
  { id: ids[2], name: '이게스트', level: 'C', member_type: 'guest', attendance_type: 'attending', application_status: 'approved', guest_note: '김회원님과 파트너 희망합니다. 운영진 확인 부탁드립니다.' },
];
let requestStore = [];

function Harness() {
  const [mode, setMode] = useState('operator');
  const [requests, setRequests] = useState([]);
  const [votes, setVotes] = useState({ [meetingId]: Object.fromEntries(ids.map((id) => [id, '참석'])) });
  const [attendance, setAttendance] = useState({});
  const api = useMemo(() => ({
    async fetchOperatorMeetingPartnerContext() { return { revision: 'a'.repeat(32), requests: requestStore, participants }; },
    async saveOperatorMeetingPartnerRequest({ requesterId, partnerId, version }) {
      const next = partnerId ? { meeting_id: meetingId, requester_id: requesterId, partner_id: partnerId, request_version: version + 1, games: 0 } : null;
      requestStore = [...requestStore.filter((row) => row.requester_id !== requesterId), ...(next ? [next] : [])];
      setRequests(requestStore);
      return next;
    },
    subscribeMeetingPartners() { return () => {}; },
    partnerErrorMessage() { return '합성 저장 실패'; },
  }), []);
  const enabled = mode === 'operator';
  return <main className="min-h-screen bg-baeruri-background px-3 py-4 sm:px-6">
    <nav className="mx-auto mb-4 flex max-w-5xl flex-wrap gap-2" aria-label="권한 검증 모드">
      {['operator', 'preview', 'legacy'].map((item) => <button type="button" key={item} onClick={() => setMode(item)} className={`min-h-12 rounded-2xl border px-4 ${mode === item ? 'border-baeruri-pink bg-baeruri-pink-soft' : 'bg-white'}`}>{item}</button>)}
    </nav>
    <section className="mx-auto max-w-5xl" data-mode={mode}>
      <AttendanceManage
        members={participants}
        events={[{ id: meetingId, title: '2099-11-07 운영 점검 정모' }]}
        votes={votes}
        setVotes={setVotes}
        attendance={attendance}
        setAttendance={setAttendance}
        attendanceTypes={{ [meetingId]: Object.fromEntries(ids.map((id) => [id, 'attending'])) }}
        canManage
        canMutate={enabled}
        onManageAttendance={enabled ? async () => ({ ok: true }) : null}
        partnerRequestsEnabled={enabled && mode !== 'legacy'}
        operatorPartnerApi={api}
      />
    </section>
  </main>;
}

createRoot(document.getElementById('root')).render(<Harness />);
