import React from 'react';
import { useMeetingPartners } from '../../hooks/useMeetingPartners';

export function PreferredPartnerRequests({ meetingId, enabled }) {
  const directory = useMeetingPartners({ meetingId, enabled });
  return enabled ? <PreferredPartnerRequestList directory={directory} /> : null;
}

export function PreferredPartnerRequestList({ directory }) {
  const name = (id) => directory.participants.find((member) => String(member.id) === String(id))?.name || '참석 상태 변경 회원';
  return <section aria-label="희망 파트너 요청" className="mt-4 rounded-2xl border border-baeruri-border p-4">
    <h3 className="font-semibold">희망 파트너 요청</h3>
    {directory.error ? <p className="mt-2 text-sm text-amber-800">{directory.error}</p> : directory.loading ? <p className="mt-2 text-sm">불러오는 중입니다.</p> : <>
      {!directory.requests.some((row) => row.partner_id) ? <p className="mt-2 text-sm text-baeruri-secondary">저장된 희망 파트너 요청이 없습니다.</p> : null}
      {directory.requests.filter((row) => row.partner_id).map((row) => <div key={row.requester_id} className="mt-3 break-words text-sm">
        <b>{name(row.requester_id)} → {name(row.partner_id)}</b>
        <p className="mt-1 break-all text-xs text-baeruri-secondary">{row.requester_id} → {row.partner_id}</p>
        <p className="mt-1 text-xs">{row.games >= 3 ? '최대 3게임 도달' : !directory.participants.some((m) => String(m.id) === String(row.partner_id) && m.attendance_type === 'attending') ? '요청 파트너 불참 또는 확정 전' : `우선 편성 요청 · 현재 ${row.games || 0}게임`}</p>
      </div>)}
    </>}
  </section>;
}
