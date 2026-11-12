import React, { useState } from "react";
import { useLocalStorageState } from "../../hooks/useLocalStorage";
import { BAERURI_FEE_POLICY } from "../../utils/baeruriFees";
import { ATTENDANCE_VOTE } from "../../utils/attendance";
import { SupabaseGuestRecruitment } from "./guest/SupabaseGuestRecruitment";
import { GuestEmpty, GuestMetric, formatEvent, getGuestSummary, pickEvent } from "./guest/guestRecruitmentShared";
import { Icon } from "../ui/Icon";

export function GuestRecruitment(props) {
  if (props.currentMember?.supabaseMember) return <SupabaseGuestRecruitment {...props} />;
  return <LegacyGuestRecruitment {...props} />;
}

function LegacyGuestRecruitment({ events, eventId, votes, setVotes, payments, setPayments, members, adminMode, onNavigate }) {
  const [guestDetails, setGuestDetails] = useLocalStorageState("funcock-guest-details", {});
  const [feePolicy] = useLocalStorageState("baeruri-fee-policy", BAERURI_FEE_POLICY);
  const [feedback, setFeedback] = useState("");
  const event = events.find((item) => String(item.id) === String(eventId)) || pickEvent(events);

  if (!event) return <section className="flex items-center gap-5 py-10"><img src="/brand/baeruri-bear.png" alt="TEAM BAERURI 곰돌이 캐릭터" width="800" height="800" className="h-24 w-24 object-contain" /><div><h1 className="font-baeruri-display text-[24px]">확인할 정모가 없어요</h1><p className="mt-2 text-sm text-baeruri-secondary">정모 일정이 등록되면 기존 게스트 기록을 확인할 수 있어요.</p></div></section>;

  const summary = getGuestSummary(event, votes, guestDetails, payments, members);
  const guestFee = Number(feePolicy.guest || BAERURI_FEE_POLICY.guest);
  const updateGuestStatus = (row, status) => {
    const occupiesSeat = [ATTENDANCE_VOTE.applied, ATTENDANCE_VOTE.confirmed].includes(row.vote);
    if (status === "승인" && !occupiesSeat && summary.remaining <= 0) return setFeedback("잔여석이 없어 승인할 수 없습니다.");
    const vote = status === "승인" ? ATTENDANCE_VOTE.confirmed : status === "거절" ? ATTENDANCE_VOTE.cancelled : ATTENDANCE_VOTE.waiting;
    setGuestDetails((current) => ({ ...current, [row.id]: { ...(current[row.id] || {}), applicationStatus: status, applications: { ...(current[row.id]?.applications || {}), [event.id]: { ...(current[row.id]?.applications?.[event.id] || {}), status, updatedAt: new Date().toISOString() } } } }));
    setVotes((current) => ({ ...current, [event.id]: { ...(current[event.id] || {}), [row.id]: vote } }));
    if (status === "승인") setPayments((current) => current.some((item) => item.id === `${event.id}-${row.id}`) ? current : [{ id: `${event.id}-${row.id}`, eventId: event.id, nick: row.name, category: "게스트", amount: guestFee, paid: false }, ...current]);
    else setPayments((current) => current.filter((item) => String(item.id) !== `${event.id}-${row.id}`));
    setFeedback(`${row.name} 신청을 ${status} 처리했습니다.`);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="border-b border-baeruri-border pb-5"><p className="text-sm font-semibold text-baeruri-pink">이전 게스트 기록</p><h1 className="font-baeruri-display mt-1 text-[26px]">{event.title || "TEAM BAERURI 정모"}</h1><p className="mt-2 text-sm text-baeruri-secondary">{formatEvent(event)} · {event.place || "장소 확인 중"}</p></header>
      <div className="grid gap-6 min-[1200px]:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <section className="space-y-5" aria-labelledby="guest-status-title"><div className="rounded-[22px] border border-baeruri-border bg-white p-5"><div className="flex items-start justify-between gap-4"><div><span className="rounded-full bg-baeruri-background px-3 py-1.5 text-xs font-semibold text-baeruri-secondary">읽기·정리용</span><h2 id="guest-status-title" className="font-baeruri-display mt-4 text-[23px]">기존 신청 기록</h2></div><Icon name="users" className="text-baeruri-pink" /></div><dl className="mt-5 grid grid-cols-3 divide-x divide-baeruri-border text-center"><GuestMetric label="회원" value={summary.members} /><GuestMetric label="게스트" value={summary.guests} /><GuestMetric label="대기" value={summary.waiting} /></dl><p className="mt-5 break-keep rounded-2xl bg-baeruri-background p-4 text-sm leading-6 text-baeruri-secondary">신규 게스트는 운영진에게 받은 정모별 공유 초대 링크에서 참가 확인을 요청합니다. 이 화면에서는 과거 신청 기록만 보존·관리합니다.</p>{feedback ? <p className="mt-3 text-center text-xs text-baeruri-secondary" role="status">{feedback}</p> : null}</div></section>
        <section aria-labelledby="guest-list-title"><div className="flex min-h-12 items-center justify-between border-b border-baeruri-text pb-3"><h2 id="guest-list-title" className="font-baeruri-display text-[22px]">기존 신청 현황</h2>{adminMode ? <button type="button" onClick={() => onNavigate("참석투표")} className="min-h-12 px-2 text-sm font-semibold text-baeruri-pink">참석 기록</button> : null}</div>{adminMode ? (summary.rows.length ? <div className="divide-y divide-baeruri-border">{summary.rows.map((row) => { const occupiesSeat = [ATTENDANCE_VOTE.applied, ATTENDANCE_VOTE.confirmed].includes(row.vote); return <GuestRow key={row.id} row={row} onStatus={(status) => updateGuestStatus(row, status)} canApprove={row.status !== "승인" && (occupiesSeat || summary.remaining > 0)} />; })}</div> : <GuestEmpty />) : <p className="py-10 text-center text-sm leading-6 text-baeruri-secondary">기존 신청 상태만 보존됩니다. 신규 참가 확인은 정모별 공유 초대 링크를 이용해주세요.</p>}</section>
      </div>
    </div>
  );
}

function GuestRow({ row, onStatus, canApprove }) {
  return <article className="py-4"><div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><div className="flex flex-wrap items-center gap-2"><strong className="text-sm">{row.name}</strong>{row.nick ? <span className="text-xs text-baeruri-secondary">({row.nick})</span> : null}<span className="rounded-full bg-baeruri-lavender px-2 py-1 text-[10px] font-semibold text-baeruri-secondary">기존 게스트</span></div><p className="mt-1 text-xs text-baeruri-secondary">{row.level || "급수 확인"} · {row.meeting} · {row.appliedAt || "신청일 미기록"} · {row.status}</p><p className="mt-1 text-xs text-baeruri-muted">참가 {row.vote === "참석" ? "확정" : "미확정"} · 기존 게스트비 {row.paid ? "입금 완료" : "미확인"}</p></div><div className="flex flex-wrap gap-2"><button type="button" disabled={!canApprove} onClick={() => onStatus("승인")} className="min-h-12 rounded-full bg-baeruri-pink-soft px-4 text-xs font-semibold text-baeruri-pink disabled:opacity-40">승인</button><button type="button" onClick={() => onStatus("대기")} className="min-h-12 rounded-full border border-baeruri-border px-4 text-xs font-semibold">대기</button><button type="button" onClick={() => onStatus("거절")} className="min-h-12 rounded-full border border-baeruri-border px-4 text-xs font-semibold text-rose-600">거절</button></div></div></article>;
}
