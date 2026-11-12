import React, { useEffect, useState } from 'react';
import { useMeetingPartners } from '../../hooks/useMeetingPartners';
import { preferredPartnerLabel } from '../../utils/preferredPartners';

export function PreferredPartnerField({ meetingId, memberId, enabled, hasApplication }) {
  const directory = useMeetingPartners({ meetingId, enabled });
  return <PreferredPartnerEditor key={`${meetingId}:${memberId}`} directory={directory} memberId={memberId} enabled={enabled} hasApplication={hasApplication} />;
}

export function PreferredPartnerEditor({ directory, memberId, enabled = true, hasApplication }) {
  const request = directory.requests.find((row) => String(row.requester_id) === String(memberId));
  const [selected, setSelected] = useState(request?.partner_id || '');
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => { setSelected(request?.partner_id || ''); setNotice(''); }, [request?.partner_id, request?.request_version]);
  const candidates = directory.participants.filter((member) => String(member.id) !== String(memberId));
  const chosen = candidates.find((member) => String(member.id) === selected);
  const options = candidates.filter((member) => String(member.id) === selected || (preferredPartnerLabel(member, candidates) + ' ' + member.id).toLocaleLowerCase().includes(search.toLocaleLowerCase()));
  const save = async (partnerId) => {
    setNotice('');
    const result = await directory.save(partnerId, request?.request_version || 0);
    setNotice(result.message);
  };
  return <fieldset className="mt-4 min-w-0 rounded-2xl border border-baeruri-border bg-baeruri-background p-3">
    <legend className="px-1 text-sm font-semibold">희망 파트너 <span className="font-normal text-baeruri-muted">(선택)</span></legend>
    <p className="mb-3 break-keep text-xs leading-5 text-baeruri-secondary">희망 파트너와 최대 3게임까지 같은 팀으로 우선 편성됩니다. 정모 운영 상황에 따라 실제 배정은 달라질 수 있습니다.</p>
    {!enabled ? <p className="text-sm text-baeruri-secondary">로그인한 회원의 정모 신청에서 이용할 수 있습니다.</p> : <>
      <label className="block text-sm font-semibold">파트너 검색<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="이름·급수·회원 ID 검색" className="mt-2 min-h-12 w-full min-w-0 rounded-2xl border border-baeruri-border bg-white px-3 font-normal outline-none focus:border-baeruri-pink" /></label>
      <label className="mt-3 block text-sm font-semibold">희망 파트너 선택<select value={selected} onChange={(event) => { setSelected(event.target.value); setNotice(''); }} disabled={!directory.ready || directory.saving} className="mt-2 min-h-12 w-full min-w-0 rounded-2xl border border-baeruri-border bg-white px-3 text-sm font-normal outline-none focus:border-baeruri-pink disabled:opacity-60">
        <option value="">선택하지 않음</option>
        {selected && !chosen ? <option value={selected} disabled>선택 회원의 참석 상태가 변경됐습니다</option> : null}
        {options.map((member) => <option key={member.id} value={member.id}>{preferredPartnerLabel(member, candidates)}{member.attendance_type !== 'attending' ? ' · 확정 전' : ''}</option>)}
      </select></label>
      {chosen ? <p className="mt-2 break-all text-xs leading-5 text-baeruri-secondary">선택 회원 ID: {chosen.id}{chosen.attendance_type !== 'attending' ? ' · 아직 참석 확정 전입니다. 대진 생성 시 상태를 다시 확인합니다.' : ''}</p> : null}
      {selected && !chosen ? <p className="mt-2 text-xs text-amber-800">요청 파트너 불참 또는 신청 취소 · 다른 회원을 선택하거나 요청을 취소해주세요.</p> : null}
      {(request?.games || 0) >= 3 ? <p className="mt-2 text-xs text-amber-800">최대 3게임 도달 · 더 이상 우선 편성되지 않습니다.</p> : null}
      {!hasApplication ? <p className="mt-2 text-xs text-baeruri-secondary">참석 신청 후 희망 파트너 요청을 저장해주세요.</p> : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={!directory.ready || directory.saving || !hasApplication || Boolean(selected && !chosen)} onClick={() => save(selected || null)} className="min-h-12 rounded-2xl bg-baeruri-pink px-4 text-sm font-semibold text-white disabled:opacity-50">{directory.saving ? '저장 중' : '파트너 요청 저장'}</button>
        {request?.partner_id ? <button type="button" disabled={!directory.ready || directory.saving} onClick={() => save(null)} className="min-h-12 rounded-2xl border border-baeruri-border bg-white px-4 text-sm font-semibold disabled:opacity-50">파트너 요청 취소</button> : null}
      </div>
      {directory.loading ? <p className="mt-2 text-xs" role="status">파트너 요청을 불러오는 중입니다.</p> : null}
      {directory.error ? <div className="mt-2 text-xs text-amber-800" role="status"><p>{directory.error}</p><button type="button" onClick={directory.refresh} className="min-h-12 underline">다시 불러오기</button></div> : null}
      {notice ? <p role="status" className="mt-2 text-xs leading-5">{notice}</p> : null}
    </>}
  </fieldset>;
}
