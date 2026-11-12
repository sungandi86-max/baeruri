import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Badge } from '../../src/components/ui/Badge';
import { OperatorPreferredPartnerEditor } from '../../src/components/ui/OperatorPreferredPartnerDialog';
import '../../src/index.css';

const ids = Array.from({ length: 7 }, (_, index) => `10000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`);
const seed = [
  { id: ids[0], name: '합성 게스트 이름이 아주 긴 참가자', level: 'D', member_type: 'guest', attendance_type: 'attending', application_status: 'approved', guest_note: '김하늘님과 파트너 희망합니다. 동명이인 확인 부탁드립니다.' },
  { id: ids[1], name: '김하늘', level: 'A', member_type: 'non_sponsor', attendance_type: 'attending' },
  { id: ids[2], name: '김하늘', level: 'B', member_type: 'sponsor', attendance_type: 'attending' },
  { id: ids[3], name: '박바다', level: 'C', member_type: 'non_sponsor', attendance_type: 'waiting' },
  { id: ids[4], name: '이초록', level: 'D', member_type: 'guest', attendance_type: 'attending', application_status: 'selected' },
  { id: ids[5], name: '최노을', level: 'A', member_type: 'non_sponsor', attendance_type: 'cancelled' },
  { id: ids[6], name: '정구름', level: 'B', member_type: 'guest', attendance_type: 'attending', application_status: 'cancelled' },
];

function Harness() {
  const [request, setRequest] = useState(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState({ error: '', success: '' });
  const save = async ({ partnerId, version, action }) => {
    setSaving(true); setNotice({ error: '', success: '' });
    await new Promise((resolve) => setTimeout(resolve, 350));
    if (partnerId === ids[4]) { setSaving(false); setNotice({ error: '다른 운영진이 먼저 변경했습니다. 최신 상태를 확인해주세요.', success: '' }); return; }
    const next = partnerId ? { requester_id: ids[0], partner_id: partnerId, request_version: version + 1, games: action === 'change' ? 2 : 0 } : null;
    setRequest(next); setSaving(false); setNotice({ error: '', success: action === 'cancel' ? '희망 파트너 신청을 취소했습니다.' : action === 'change' ? '희망 파트너를 변경했습니다.' : '희망 파트너를 지정했습니다.' });
  };
  return <main className="min-h-screen bg-baeruri-background px-4 py-6 text-baeruri-primary">
    <section className="mx-auto max-w-4xl">
      <p className="text-xs font-bold text-baeruri-pink">합성 데이터 · 운영 네트워크 요청 없음</p>
      <div className="mt-3 flex items-center justify-between gap-3 rounded-[24px] border border-baeruri-border bg-white p-4 shadow-sm">
        <div className="min-w-0"><h1 className="font-baeruri-display text-xl">정모 참가자 관리</h1><p className="mt-1 text-sm text-baeruri-secondary">2099-11-07 · QA 합성 정모</p></div><Badge tone="green">운영진</Badge>
      </div>
      <article className="mt-4 flex items-center gap-3 rounded-[24px] border border-baeruri-border bg-white p-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-baeruri-pink-soft font-bold text-baeruri-pink">게</div>
        <div className="min-w-0 flex-1"><h2 className="truncate font-bold">합성 게스트 이름이 아주 긴 참가자</h2><p className="mt-1 text-sm text-baeruri-secondary">D급 · 게스트 · 승인</p><p className="mt-1 truncate text-xs text-baeruri-secondary">댓글: 김하늘님과 파트너 희망…</p></div>
        <OperatorPreferredPartnerEditor requester={seed[0]} participants={seed} request={request} onSave={save} saving={saving} error={notice.error} success={notice.success} />
      </article>
      <p className="mt-4 text-sm text-baeruri-secondary">옵션 버튼을 열어 검색·동명이인 구분·지정·변경·취소·충돌 오류를 확인합니다.</p>
    </section>
  </main>;
}

createRoot(document.getElementById('root')).render(<Harness />);
