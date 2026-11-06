import React, { forwardRef, useEffect, useMemo, useRef, useState } from 'react';
import { Badge } from './Badge';
import { Button } from './Button';
import { Card, CardContent } from './Card';
import {
  buildOperatorPartnerCandidates,
  getOperatorPartnerAction,
  participantStatusLabel,
  participantTypeLabel,
} from './operatorPreferredPartnerDialogModel';

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

function ParticipantBadges({ participant }) {
  return <div className="flex flex-wrap gap-1.5">
    <Badge tone="navy">{participant?.level || '급수 미정'}</Badge>
    <Badge tone={participant?.member_type === 'guest' ? 'amber' : 'blue'}>{participantTypeLabel(participant)}</Badge>
    <Badge tone={participantStatusLabel(participant).includes('취소') || participantStatusLabel(participant).includes('불참') ? 'red' : 'green'}>{participantStatusLabel(participant)}</Badge>
  </div>;
}

function DetailRow({ label, children }) {
  return <div className="grid grid-cols-[6.75rem_minmax(0,1fr)] gap-3 py-2.5 text-sm">
    <dt className="text-baeruri-secondary">{label}</dt><dd className="min-w-0 font-semibold text-baeruri-primary">{children}</dd>
  </div>;
}

/** Reusable 48px trigger for participant option menus. */
export const OperatorPartnerOptionsButton = forwardRef(function OperatorPartnerOptionsButton({ onClick, label = '참가자 옵션 열기', disabled = false, className = '' }, ref) {
  return <button ref={ref} type="button" aria-label={label} onClick={onClick} disabled={disabled}
    className={`inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-baeruri-border bg-white text-xl font-bold text-baeruri-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink focus-visible:ring-offset-2 disabled:opacity-40 ${className}`}>
    <span aria-hidden="true">⋯</span>
  </button>;
});

export function OperatorPreferredPartnerDialog({
  open,
  requester,
  participants = [],
  request = null,
  saving = false,
  error = '',
  success = '',
  onSave,
  onClose,
  returnFocusRef,
}) {
  const panelRef = useRef(null);
  const contentRef = useRef(null);
  const searchRef = useRef(null);
  const candidateRefs = useRef(new Map());
  const savingRef = useRef(saving);
  const onCloseRef = useRef(onClose);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(null);

  const currentPartnerId = request?.partner_id || null;
  const currentPartner = participants.find((participant) => participant.id === currentPartnerId) || null;
  const candidates = useMemo(() => buildOperatorPartnerCandidates(participants, requester, query), [participants, requester, query]);
  const action = getOperatorPartnerAction(currentPartnerId, selectedId);
  const rovingCandidateId = candidates.some((candidate) => candidate.id === selectedId) ? selectedId : candidates[0]?.id;
  savingRef.current = saving;
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    setQuery('');
    setSelectedId(currentPartnerId);
    const previous = document.activeElement;
    const frame = requestAnimationFrame(() => {
      if (contentRef.current) contentRef.current.scrollTop = 0;
      searchRef.current?.focus({ preventScroll: true });
    });
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        if (!savingRef.current) { event.preventDefault(); onCloseRef.current?.(); }
        return;
      }
      if (event.key !== 'Tab') return;
      const nodes = [...(panelRef.current?.querySelectorAll(FOCUSABLE) || [])];
      if (!nodes.length) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', onKeyDown);
      const target = returnFocusRef?.current || previous;
      requestAnimationFrame(() => target?.focus?.());
    };
  }, [open, currentPartnerId, returnFocusRef]);

  if (!open || !requester) return null;
  const submit = () => {
    if (!['set', 'change'].includes(action)) return;
    onSave?.({ requesterId: requester.id, partnerId: selectedId, version: request?.request_version || 0, action });
  };
  const cancel = () => onSave?.({ requesterId: requester.id, partnerId: null, version: request?.request_version || 0, action: 'cancel' });
  const moveCandidateFocus = (event, candidateId) => {
    const currentIndex = candidates.findIndex((candidate) => candidate.id === candidateId);
    if (currentIndex < 0) return;
    const lastIndex = candidates.length - 1;
    let nextIndex = currentIndex;
    if (['ArrowDown', 'ArrowRight'].includes(event.key)) nextIndex = currentIndex === lastIndex ? 0 : currentIndex + 1;
    else if (['ArrowUp', 'ArrowLeft'].includes(event.key)) nextIndex = currentIndex === 0 ? lastIndex : currentIndex - 1;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = lastIndex;
    else return;
    event.preventDefault();
    const next = candidates[nextIndex];
    setSelectedId(next.id);
    candidateRefs.current.get(next.id)?.focus();
  };

  return <div className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-950/45 sm:items-center sm:p-5"
    onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose?.(); }}>
    <section ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="operator-partner-title" aria-describedby="operator-partner-help"
      className="flex max-h-[calc(100dvh-1rem)] w-full flex-col overflow-hidden rounded-t-[28px] border border-baeruri-border bg-white shadow-sm sm:max-h-[min(50rem,calc(100dvh-2rem))] sm:max-w-2xl sm:rounded-[28px]">
      <header className="flex items-start justify-between gap-4 border-b border-baeruri-border px-5 py-4 sm:px-6">
        <div className="min-w-0"><p className="text-xs font-bold text-baeruri-pink">운영진 관리</p><h2 id="operator-partner-title" className="mt-1 break-words font-baeruri-display text-xl leading-snug text-baeruri-primary [word-break:keep-all]">{requester.name}님의 희망 파트너</h2></div>
        <button type="button" aria-label="희망 파트너 창 닫기" onClick={onClose} disabled={saving} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-baeruri-border text-xl text-baeruri-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink disabled:opacity-40">×</button>
      </header>

      <div ref={contentRef} className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6">
        <Card className="rounded-2xl"><CardContent className="px-4 py-2">
          <dl className="divide-y divide-baeruri-border">
            <DetailRow label="대상 참가자"><div className="flex flex-col items-start gap-2"><span className="break-words [word-break:keep-all]">{requester.name}</span><ParticipantBadges participant={requester} /></div></DetailRow>
            <DetailRow label="현재 파트너">{currentPartner ? currentPartner.name : '지정 없음'}</DetailRow>
            <DetailRow label="함께 편성">{request?.games || 0}게임 / 최대 3게임</DetailRow>
          </dl>
        </CardContent></Card>

        {requester.member_type === 'guest' && requester.guest_note ? <aside className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 p-4" aria-label="게스트 신청 댓글">
          <p className="text-xs font-bold text-amber-800">게스트 신청 댓글 · 읽기 전용</p><p className="mt-1 whitespace-pre-wrap break-words text-sm text-amber-950 [word-break:keep-all]">{requester.guest_note}</p>
          <p className="mt-2 break-words text-xs text-amber-800 [word-break:keep-all]">댓글은 자동으로 파트너로 선택되지 않습니다. 운영진이 참가자를 직접 확인해주세요.</p>
        </aside> : null}

        <p id="operator-partner-help" className="mt-4 break-words rounded-2xl bg-baeruri-background p-3 text-sm leading-6 text-baeruri-secondary [word-break:keep-all]">희망 파트너는 최대 3게임까지 우선 편성되며, 급수·대기 순서·코트 상황에 따라 함께 배정되지 않을 수 있습니다.</p>

        <label className="mt-4 block text-sm font-bold text-baeruri-primary" htmlFor="operator-partner-search">파트너 검색</label>
        <input ref={searchRef} id="operator-partner-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="이름, 급수, 회원 유형 검색"
          className="mt-2 min-h-12 w-full rounded-2xl border border-baeruri-border bg-white px-4 text-base text-baeruri-primary outline-none focus:border-baeruri-pink focus:ring-2 focus:ring-baeruri-pink-soft" />

        <div className="mt-3 space-y-2" role="radiogroup" aria-label="희망 파트너 후보">
          {candidates.map((candidate) => {
            const selected = selectedId === candidate.id;
            return <button ref={(node) => { if (node) candidateRefs.current.set(candidate.id, node); else candidateRefs.current.delete(candidate.id); }} type="button" role="radio" aria-checked={selected} tabIndex={candidate.id === rovingCandidateId ? 0 : -1} key={candidate.id} onClick={() => setSelectedId(candidate.id)} onKeyDown={(event) => moveCandidateFocus(event, candidate.id)} disabled={saving}
              className={`flex min-h-16 w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink ${selected ? 'border-baeruri-pink bg-baeruri-pink-soft' : 'border-baeruri-border bg-white hover:bg-baeruri-background'}`}>
              <span className="min-w-0"><span className="block font-bold text-baeruri-primary">{candidate.name}{candidate.disambiguator ? <span className="ml-2 text-xs font-medium text-baeruri-secondary">{candidate.disambiguator}</span> : null}</span><span className="mt-1 flex flex-wrap gap-1.5"><Badge tone="navy">{candidate.level || '급수 미정'}</Badge><Badge tone={candidate.member_type === 'guest' ? 'amber' : 'blue'}>{participantTypeLabel(candidate)}</Badge><Badge tone="green">{participantStatusLabel(candidate)}</Badge></span></span>
              <span aria-hidden="true" className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${selected ? 'border-baeruri-pink bg-baeruri-pink text-white' : 'border-slate-300'}`}>{selected ? '✓' : ''}</span>
            </button>;
          })}
          {!candidates.length ? <p className="rounded-2xl border border-dashed border-baeruri-border p-5 text-center text-sm text-baeruri-secondary">조건에 맞는 참가자가 없습니다.</p> : null}
        </div>

        {(error || success) ? <p role={error ? 'alert' : 'status'} className={`mt-4 rounded-2xl border p-3 text-sm font-semibold ${error ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700'}`}>{error || success}</p> : null}
      </div>

      <footer className="grid gap-2 border-t border-baeruri-border bg-white px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:grid-cols-[auto_1fr] sm:px-6">
        {currentPartnerId ? <Button variant="outline" onClick={cancel} disabled={saving} className="w-full sm:w-auto">신청 취소</Button> : <span />}
        <Button onClick={submit} disabled={saving || !['set', 'change'].includes(action)} className="w-full">{saving ? '저장 중…' : action === 'change' ? '파트너 변경 저장' : '파트너 지정 저장'}</Button>
      </footer>
    </section>
  </div>;
}

export function OperatorPreferredPartnerEditor({ requester, participants, request, onSave, saving, error, success, disabled = false }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef(null);
  return <>
    <OperatorPartnerOptionsButton ref={triggerRef} disabled={disabled} onClick={() => setOpen(true)} label={`${requester?.name || '참가자'} 옵션 열기`} />
    <OperatorPreferredPartnerDialog open={open} requester={requester} participants={participants} request={request} onSave={onSave} saving={saving} error={error} success={success} onClose={() => setOpen(false)} returnFocusRef={triggerRef} />
  </>;
}
