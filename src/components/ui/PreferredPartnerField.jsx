import React, { useEffect, useState } from 'react';
import { useMeetingPartners } from '../../hooks/useMeetingPartners';
import { useGuestPartnerIntents } from '../../hooks/useGuestPartnerIntents';
import { preferredPartnerLabel } from '../../utils/preferredPartners';

export function PreferredPartnerField({ meetingId, memberId, enabled, hasApplication, onGuestDraftChange = null, guestSaveRevision = 0 }) {
  const directory = useMeetingPartners({ meetingId, enabled });
  const guestIntents = useGuestPartnerIntents({ meetingId, enabled });
  useEffect(() => { if (guestSaveRevision > 0) guestIntents.refresh(); }, [guestSaveRevision]);
  return <PreferredPartnerEditor key={`${meetingId}:${memberId}`} directory={directory} guestIntents={guestIntents} memberId={memberId} enabled={enabled} hasApplication={hasApplication} onGuestDraftChange={onGuestDraftChange} />;
}

export function PreferredPartnerEditor({ directory, guestIntents = null, memberId, enabled = true, hasApplication, onGuestDraftChange = null }) {
  const request = directory.requests.find((row) => String(row.requester_id) === String(memberId));
  const [selected, setSelected] = useState(request?.partner_id || '');
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState('');
  const pending = guestIntents?.rows?.find((row) => String(row.requester_id) === String(memberId)) || null;
  const [partnerType, setPartnerType] = useState('member');
  const [guestName, setGuestName] = useState('');
  const reportGuestDraft = (name) => onGuestDraftChange?.(name == null ? null : { guestName: name, version: pending?.intent_version || 0 });
  useEffect(() => {
    if (pending) { setPartnerType('guest'); setGuestName(pending.guest_name); }
  }, [pending?.intent_version, pending?.guest_name]);
  useEffect(() => { setSelected(request?.partner_id || ''); setNotice(''); }, [request?.partner_id, request?.request_version]);
  const candidates = directory.participants.filter((member) => String(member.id) !== String(memberId));
  const chosen = candidates.find((member) => String(member.id) === selected);
  const options = candidates.filter((member) => String(member.id) === selected || (preferredPartnerLabel(member, candidates) + ' ' + member.id).toLocaleLowerCase().includes(search.toLocaleLowerCase()));
  const save = async (partnerId) => {
    setNotice('');
    const result = await directory.save(partnerId, request?.request_version || 0);
    if (result.ok && guestIntents) await guestIntents.refresh();
    setNotice(result.message);
  };
  const saveGuest = async (name) => {
    setNotice('');
    if (!guestIntents) { setNotice('게스트 파트너 기능을 사용할 수 없습니다.'); return; }
    const result = await guestIntents.save(name, pending?.intent_version || 0);
    setNotice(result.message);
    if (result.ok) await directory.refresh();
  };
  return <fieldset className="mt-4 min-w-0 rounded-2xl border border-baeruri-border bg-baeruri-background p-3">
    <legend className="px-1 text-sm font-semibold">희망 파트너 <span className="font-normal text-baeruri-muted">(선택)</span></legend>
    <p className="mb-3 break-keep text-xs leading-5 text-baeruri-secondary">희망 파트너와 최대 3게임까지 같은 팀으로 우선 편성됩니다. 정모 운영 상황에 따라 실제 배정은 달라질 수 있습니다.</p>
    {!enabled ? <p className="text-sm text-baeruri-secondary">로그인한 회원의 정모 신청에서 이용할 수 있습니다.</p> : <>
      <div className="mb-3 flex gap-2" role="group" aria-label="희망 파트너 유형">
        <button type="button" aria-pressed={partnerType === 'member'} onClick={() => { setPartnerType('member'); reportGuestDraft(null); }} className={`min-h-11 flex-1 rounded-xl border px-3 text-sm font-semibold ${partnerType === 'member' ? 'border-baeruri-pink bg-baeruri-pink-soft text-baeruri-pink' : 'border-baeruri-border bg-white'}`}>회원 선택</button>
        {guestIntents ? <button type="button" aria-pressed={partnerType === 'guest'} onClick={() => { setPartnerType('guest'); reportGuestDraft(guestName); }} className={`min-h-11 flex-1 rounded-xl border px-3 text-sm font-semibold ${partnerType === 'guest' ? 'border-baeruri-pink bg-baeruri-pink-soft text-baeruri-pink' : 'border-baeruri-border bg-white'}`}>게스트 이름 입력</button> : null}
      </div>
      {partnerType === 'guest' && guestIntents ? <>
        <label className="block text-sm font-semibold">희망 게스트 이름
          <input type="text" maxLength={60} value={guestName} onChange={(event) => { setGuestName(event.target.value); reportGuestDraft(event.target.value); setNotice(''); }} placeholder="소모임에서 신청한 게스트 이름" className="mt-2 min-h-12 w-full rounded-2xl border border-baeruri-border bg-white px-3 font-normal outline-none focus:border-baeruri-pink" />
        </label>
        <p className="mt-2 break-keep text-xs leading-5 text-baeruri-secondary">게스트가 승인되기 전에도 이름만 먼저 등록할 수 있어요. 자동 연결되지는 않으며, 운영진이 게스트 승인 후 직접 연결합니다.</p>
        {pending ? <p className="mt-2 text-xs font-semibold text-amber-800">연결 대기 · {pending.guest_name}</p> : null}
        {!hasApplication ? <p className="mt-2 text-xs font-semibold text-baeruri-pink">아래 참석 신청 버튼을 누르면 게스트 파트너 요청도 함께 저장돼요.</p> : null}
        {guestIntents.error ? <p role="alert" className="mt-2 text-xs text-amber-800">{guestIntents.error}</p> : null}
        {hasApplication ? <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={guestIntents.saving || guestIntents.loading || guestName.trim().length < 2} onClick={() => saveGuest(guestName.trim())} className="min-h-12 rounded-xl bg-baeruri-pink px-4 text-sm font-semibold text-white disabled:opacity-50">{guestIntents.saving ? '저장 중' : '게스트 파트너 요청 저장'}</button>
          {pending ? <button type="button" disabled={guestIntents.saving} onClick={() => { setGuestName(''); saveGuest(null); }} className="min-h-12 rounded-xl border border-baeruri-border bg-white px-4 text-sm font-semibold disabled:opacity-50">요청 취소</button> : null}
        </div> : null}
      </> : <>
      <label className="block text-sm font-semibold">파트너 검색<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="이름·급수·회원 ID 검색" className="mt-2 min-h-12 w-full min-w-0 rounded-2xl border border-baeruri-border bg-white px-3 font-normal outline-none focus:border-baeruri-pink" /></label>
      <label className="mt-3 block text-sm font-semibold">희망 파트너 선택<select value={selected} onChange={(event) => { setSelected(event.target.value); setNotice(''); }} disabled={!directory.ready || directory.saving} className="mt-2 min-h-12 w-full min-w-0 rounded-2xl border border-baeruri-border bg-white px-3 text-sm font-normal outline-none focus:border-baeruri-pink disabled:opacity-60">
        <option value="">선택하지 않음</option>
        {selected && !chosen ? <option value={selected} disabled>선택 회원의 참석 상태가 변경됐습니다</option> : null}
        {options.map((member) => <option key={member.id} value={member.id}>{preferredPartnerLabel(member, candidates)}{member.attendance_type !== 'attending' ? ' · 확정 전' : ''}</option>)}
      </select></label>
      {chosen ? <p className="mt-2 break-all text-xs leading-5 text-baeruri-secondary">선택 회원 ID: {chosen.id}{chosen.attendance_type !== 'attending' ? ' · 아직 참석 확정 전입니다. 대진 생성 시 상태를 다시 확인합니다.' : ''}</p> : null}
      {selected && !chosen ? <p className="mt-2 text-xs text-amber-800">요청 파트너 불참 또는 신청 취소 · 다른 회원을 선택하거나 요청을 취소해주세요.</p> : null}
      {(request?.games || 0) >= 3 ? <p className="mt-2 text-xs text-amber-800">최대 3게임 도달 · 더 이상 우선 편성되지 않습니다.</p> : null}
      {!hasApplication ? <p className="mt-2 text-xs text-baeruri-secondary">참석 신청 후 희망 파트너를 지정할 수 있어요.</p> : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={!directory.ready || directory.saving || !hasApplication || Boolean(selected && !chosen)} onClick={() => save(selected || null)} className="min-h-12 rounded-2xl bg-baeruri-pink px-4 text-sm font-semibold text-white disabled:opacity-50">{directory.saving ? '저장 중' : '파트너 요청 저장'}</button>
        {request?.partner_id ? <button type="button" disabled={!directory.ready || directory.saving} onClick={() => save(null)} className="min-h-12 rounded-2xl border border-baeruri-border bg-white px-4 text-sm font-semibold disabled:opacity-50">파트너 요청 취소</button> : null}
      </div>
      {directory.loading ? <p className="mt-2 text-xs" role="status">파트너 요청을 불러오는 중입니다.</p> : null}
      {directory.error ? <div className="mt-2 text-xs text-amber-800" role="status"><p>{directory.error}</p><button type="button" onClick={directory.refresh} className="min-h-12 underline">다시 불러오기</button></div> : null}
      </>}
      {notice ? <p role="status" className="mt-2 text-xs leading-5">{notice}</p> : null}
    </>}
  </fieldset>;
}
