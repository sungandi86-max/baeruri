import React, { useEffect, useState } from 'react';
import { useGuestPartnerIntents } from '../../hooks/useGuestPartnerIntents';

// Operator chooses a real approved guest explicitly; never infer identity from a typed name.
export function PendingGuestPartnerRequests({ meetingId, enabled, participants = [], requests = [], onLinked, guestPartnerApi }) {
  const directory = useGuestPartnerIntents({ meetingId, enabled }, guestPartnerApi);
  const [selections, setSelections] = useState({});
  const [notice, setNotice] = useState('');
  const guests = participants.filter((member) =>
    member.member_type === 'guest'
    && member.attendance_type === 'attending'
    && ['approved', 'attended'].includes(member.application_status)
  );
  useEffect(() => { setSelections({}); setNotice(''); }, [meetingId]);

  if (!enabled) return null;
  const name = (requesterId) => participants.find((member) => String(member.id) === String(requesterId))?.name || '신청 회원 확인 필요';

  const link = async (intent) => {
    const guestId = selections[intent.requester_id];
    const guest = guests.find((member) => member.id === guestId);
    if (!guest) return;
    if (!window.confirm(`${name(intent.requester_id)}님의 요청 “${intent.guest_name}”을 승인된 게스트 ${guest.name}님과 연결할까요? 이름이 비슷해도 동일인인지 확인해주세요.`)) return;
    setNotice('');
    const partnerRequest = requests.find((row) => row.requester_id === intent.requester_id);
    const result = await directory.link({
      requesterId: intent.requester_id,
      guestId,
      intentVersion: intent.intent_version,
      partnerVersion: partnerRequest?.request_version || 0,
    });
    setNotice(result.message);
    if (result.ok) await onLinked?.();
  };

  const dismiss = async (intent) => {
    if (!window.confirm(`${name(intent.requester_id)}님의 게스트 파트너 연결 대기 요청을 정리할까요?`)) return;
    setNotice('');
    const result = await directory.dismiss({ requesterId: intent.requester_id, intentVersion: intent.intent_version });
    setNotice(result.message);
  };

  return <section className="mt-4 rounded-2xl border border-baeruri-border bg-white p-4" aria-label="게스트 파트너 연결 대기">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3 className="font-semibold">게스트 파트너 연결 대기 · {directory.rows.length}건</h3>
      <button type="button" onClick={directory.refresh} disabled={directory.saving} className="min-h-11 rounded-xl px-3 text-xs font-semibold text-baeruri-pink disabled:opacity-50">새로고침</button>
    </div>
    <p className="mt-1 text-xs leading-5 text-baeruri-secondary">회원이 이름으로 요청한 게스트입니다. 게스트 승인 후 실제 참석자와 일치하는지 확인하여 직접 연결해주세요.</p>
    {directory.loading ? <p role="status" className="mt-3 text-sm">연결 대기 요청 확인 중…</p> : null}
    {directory.error ? <p role="alert" className="mt-3 text-sm text-amber-800">{directory.error}</p> : null}
    {!directory.loading && !directory.rows.length && !directory.error ? <p className="mt-3 text-sm text-baeruri-secondary">연결 대기 요청이 없습니다.</p> : null}
    <div className="mt-3 space-y-3">
      {directory.rows.map((intent) => <article key={intent.requester_id} className="rounded-xl border border-baeruri-border p-3">
        <p className="text-sm font-bold">{name(intent.requester_id)} → {intent.guest_name} <span className="text-xs font-medium text-amber-800">· 연결 대기</span></p>
        <label className="mt-3 block text-xs font-semibold">승인된 게스트 선택
          <select aria-label={`${name(intent.requester_id)}님의 실제 게스트`} value={selections[intent.requester_id] || ''} onChange={(event) => setSelections((state) => ({ ...state, [intent.requester_id]: event.target.value }))} disabled={directory.saving} className="mt-1 min-h-12 w-full rounded-xl border border-baeruri-border bg-white px-3 text-sm">
            <option value="">실제 게스트를 직접 선택하세요</option>
            {guests.map((guest) => <option key={guest.id} value={guest.id}>{guest.name} · {guest.level || '급수 미정'} · ID {guest.id.slice(-8)}</option>)}
          </select>
        </label>
        {!guests.length ? <p className="mt-2 text-xs text-amber-800">아직 승인·참석 확정된 게스트가 없습니다.</p> : null}
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => link(intent)} disabled={directory.saving || !selections[intent.requester_id]} className="min-h-11 rounded-xl bg-baeruri-pink px-4 text-xs font-semibold text-white disabled:opacity-50">파트너 연결</button>
          <button type="button" onClick={() => dismiss(intent)} disabled={directory.saving} className="min-h-11 rounded-xl border border-baeruri-border px-4 text-xs font-semibold disabled:opacity-50">요청 정리</button>
        </div>
      </article>)}
    </div>
    {notice ? <p role="status" className="mt-3 text-sm">{notice}</p> : null}
  </section>;
}
