import React, { useState } from "react";
import { useLocalStorageState } from "../../hooks/useLocalStorage";
import { BAERURI_FEE_POLICY, getBaeruriMemberType } from "../../utils/baeruriFees";
import { Icon } from "../ui/Icon";

export function GuestRecruitment({ events, eventId, votes, setVotes, payments, setPayments, members, adminMode, onNavigate }) {
  const [guestDetails, setGuestDetails] = useLocalStorageState("funcock-guest-details", {});
  const [feePolicy] = useLocalStorageState("baeruri-fee-policy", BAERURI_FEE_POLICY);
  const [form, setForm] = useState({ name: "", level: "D" });
  const [feedback, setFeedback] = useState("");
  const event = events.find((item) => String(item.id) === String(eventId)) || pickEvent(events);

  if (!event) {
    return (
      <section className="flex items-center gap-5 py-10">
        <img src="/brand/baeruri-bear.png" alt="TEAM BAERURI 곰돌이 캐릭터" width="800" height="800" className="h-24 w-24 object-contain" />
        <div><h1 className="font-baeruri-display text-[24px]">모집할 정모가 없어요</h1><p className="mt-2 text-sm text-baeruri-secondary">정모 일정이 등록되면 회원 신청 마감 후 게스트 모집 상태를 확인할 수 있어요.</p></div>
      </section>
    );
  }

  const summary = getGuestSummary(event, votes, guestDetails, payments, members);
  const phase = getRecruitmentPhase(event, summary.remaining);
  const guestFee = Number(feePolicy.guest || BAERURI_FEE_POLICY.guest);
  const submitApplication = () => {
    const name = form.name.trim();
    if (!phase.canApply || !name) { setFeedback("이름을 입력해주세요."); return; }
    const matchedMember = members.find((member) => member.status !== "탈퇴" && [member.name, member.nick].some((value) => String(value || "").trim().toLowerCase() === name.toLowerCase()));
    if (matchedMember && getBaeruriMemberType(matchedMember) !== "게스트") { setFeedback("정식 회원은 회원 참석 신청을 이용해주세요."); return; }
    const id = matchedMember ? String(matchedMember.id) : `guest-${Date.now()}`;
    if (votes[event.id]?.[id] || Object.entries(guestDetails).some(([guestId, guest]) => guestId !== id && String(guest?.name || "").trim().toLowerCase() === name.toLowerCase())) { setFeedback("이미 이 정모에 신청했어요."); return; }
    setGuestDetails((current) => ({ ...current, [id]: { name: matchedMember?.name || name, level: matchedMember?.level || form.level, gender: matchedMember?.gender || "여", memberType: "게스트", applicationStatus: "승인대기" } }));
    setVotes((current) => ({ ...current, [event.id]: { ...(current[event.id] || {}), [id]: "대기신청" } }));
    setForm({ name: "", level: "D" });
    setFeedback("게스트 신청이 접수됐어요. 운영진 승인 후 참가가 확정됩니다.");
  };
  const approveGuest = (row) => {
    if (summary.remaining <= 0) return;
    setVotes((current) => ({ ...current, [event.id]: { ...(current[event.id] || {}), [row.id]: "참석" } }));
    setPayments((current) => current.some((item) => item.id === `${event.id}-${row.id}`) ? current : [{ id: `${event.id}-${row.id}`, eventId: event.id, nick: `게스트:${row.name}`, category: "게스트", amount: guestFee, paid: false }, ...current]);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="border-b border-baeruri-border pb-5">
        <p className="text-sm font-semibold text-baeruri-pink">게스트 모집</p>
        <h1 className="font-baeruri-display mt-1 text-[26px]">{event.title || "TEAM BAERURI 정모"}</h1>
        <p className="mt-2 text-sm leading-6 text-baeruri-secondary">{formatEvent(event)} · {event.place || "장소 확인 중"}</p>
      </header>

      <div className="grid gap-6 min-[1200px]:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <section className="space-y-5" aria-labelledby="guest-status-title">
          <div className="rounded-[22px] border border-baeruri-border bg-white p-5">
            <div className="flex items-start justify-between gap-4"><div><span className="rounded-full bg-baeruri-pink-soft px-3 py-1.5 text-xs font-semibold text-baeruri-pink">{phase.label}</span><h2 id="guest-status-title" className="font-baeruri-display mt-4 text-[23px]">잔여 {summary.remaining}자리</h2></div><Icon name="users" className="text-baeruri-pink" /></div>
            <dl className="mt-5 grid grid-cols-3 divide-x divide-baeruri-border text-center"><GuestMetric label="회원" value={summary.members} /><GuestMetric label="게스트" value={summary.guests} /><GuestMetric label="대기" value={summary.waiting} /></dl>
            <p className="mt-5 rounded-2xl bg-baeruri-background p-4 text-sm leading-6 text-baeruri-secondary">회원 신청은 목요일 13:00 마감 후 잔여석이 있을 때 게스트 모집으로 전환됩니다. 게스트 신청은 금요일 18:00 마감입니다.</p>
            {phase.canApply ? <div className="mt-4 space-y-2"><input value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} placeholder="신청자 이름" aria-label="게스트 신청자 이름" className="min-h-12 w-full rounded-2xl border border-baeruri-border px-4 text-sm outline-none focus:border-baeruri-pink" /><select value={form.level} onChange={(event) => setForm((current) => ({ ...current, level: event.target.value }))} aria-label="게스트 급수" className="min-h-12 w-full rounded-2xl border border-baeruri-border bg-white px-4 text-sm outline-none focus:border-baeruri-pink"><option>D</option><option>C</option><option>B</option><option>A</option><option>S</option></select><button type="button" onClick={submitApplication} className="min-h-12 w-full rounded-2xl bg-baeruri-pink px-4 text-sm font-semibold text-white">이 정모에 게스트 신청</button><button type="button" onClick={() => window.location.assign("/invite/fc2026")} className="min-h-12 w-full text-sm font-semibold text-baeruri-secondary">아직 회원이 아니라면 앱 가입하기</button></div> : <button type="button" disabled className="mt-4 min-h-12 w-full rounded-2xl bg-baeruri-border px-4 text-sm font-semibold text-baeruri-muted">{phase.actionLabel}</button>}
            {feedback ? <p className="mt-3 break-keep text-center text-xs leading-5 text-baeruri-secondary" role="status">{feedback}</p> : null}
          </div>

          <div className="rounded-[22px] border border-baeruri-border bg-white p-5">
            <h2 className="font-baeruri-display text-[20px]">신청 조건</h2>
            <ul className="mt-4 space-y-3 text-sm leading-6 text-baeruri-secondary">
              <Condition>여자복식 구 D조 이상</Condition>
              <Condition>초심 우승 또는 D조 입상 이상</Condition>
              <Condition>TEAM BAERURI 앱 가입 후 신청</Condition>
              <Condition>게스트비 {guestFee.toLocaleString("ko-KR")}원 · 입장료와 셔틀콕 포함</Condition>
            </ul>
          </div>
        </section>

        <section aria-labelledby="guest-list-title">
          <div className="flex min-h-12 items-center justify-between border-b border-baeruri-text pb-3"><h2 id="guest-list-title" className="font-baeruri-display text-[22px]">게스트 신청 현황</h2>{adminMode ? <button type="button" onClick={() => onNavigate("참석투표")} className="min-h-12 px-2 text-sm font-semibold text-baeruri-pink">신청 관리</button> : null}</div>
          {adminMode ? (summary.rows.length ? <div className="divide-y divide-baeruri-border">{summary.rows.map((row) => <GuestRow key={row.id} row={row} onApprove={() => approveGuest(row)} canApprove={row.vote !== "참석" && summary.remaining > 0} />)}</div> : <GuestEmpty />) : <div className="py-10 text-center"><p className="font-baeruri-display text-xl">모집 현황만 안내해요</p><p className="mt-2 break-keep text-sm leading-6 text-baeruri-secondary">신청자 이름과 입금 상태는 운영진 모드에서만 확인할 수 있습니다.</p></div>}
        </section>
      </div>
    </div>
  );
}

function GuestRow({ row, onApprove, canApprove }) {
  return <article className="grid min-h-[72px] grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3"><div><div className="flex items-center gap-2"><strong className="text-sm">{row.name}</strong><span className="rounded-full bg-baeruri-lavender px-2 py-1 text-[10px] font-semibold text-baeruri-secondary">게스트</span></div><p className="mt-1 text-xs text-baeruri-secondary">{row.level || "급수 확인"} · {row.vote}</p></div><div className="text-right">{canApprove ? <button type="button" onClick={onApprove} className="min-h-12 rounded-full bg-baeruri-pink-soft px-4 text-xs font-semibold text-baeruri-pink">승인</button> : <><span className={`text-xs font-semibold ${row.paid ? "text-emerald-700" : "text-amber-700"}`}>{row.paid ? "입금 완료" : "입금 확인"}</span><p className="mt-1 text-[11px] text-baeruri-muted">참가 확정</p></>}</div></article>;
}

function GuestEmpty() { return <div className="py-10 text-center"><p className="font-baeruri-display text-xl">아직 게스트 신청이 없어요</p><p className="mt-2 text-sm text-baeruri-secondary">승인된 게스트는 정모 참가자와 자동대진 대기열에 함께 표시됩니다.</p></div>; }

function GuestMetric({ label, value }) { return <div><strong className="block text-xl tabular-nums">{value}</strong><span className="mt-1 block text-xs text-baeruri-secondary">{label}</span></div>; }
function Condition({ children }) { return <li className="flex gap-2"><Icon name="shield" size={17} className="mt-1 shrink-0 text-baeruri-pink" /><span>{children}</span></li>; }

function pickEvent(events) {
  const sorted = [...events].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const today = new Date().toISOString().slice(0, 10);
  return sorted.find((event) => event.date >= today) || sorted.at(-1);
}

function getGuestSummary(event, votes, guestDetails, payments, members) {
  const entries = Object.entries(votes[event.id] || {});
  const joined = entries.filter(([, vote]) => vote === "참석");
  const memberIds = new Set(members.map((member) => String(member.id)));
  const rows = entries.filter(([id]) => !memberIds.has(String(id)) || guestDetails[id]).map(([id, vote]) => {
    const detail = guestDetails[id] || {};
    const payment = payments.find((item) => String(item.eventId) === String(event.id) && String(item.id) === `${event.id}-${id}`);
    return { id, vote, name: detail.name || "게스트", level: detail.level, paid: Boolean(payment?.paid) };
  });
  const guests = joined.filter(([id]) => !memberIds.has(String(id)) || guestDetails[id]).length;
  const memberCount = joined.length - guests;
  return { members: memberCount, guests, waiting: entries.filter(([, vote]) => vote === "대기신청").length, remaining: Math.max((event.capacity || 0) - joined.length, 0), rows };
}

function getRecruitmentPhase(event, remaining) {
  const eventDate = new Date(`${event.date}T00:00:00`);
  const memberClose = new Date(eventDate); memberClose.setDate(memberClose.getDate() - 2); memberClose.setHours(13, 0, 0, 0);
  const guestClose = new Date(eventDate); guestClose.setDate(guestClose.getDate() - 1); guestClose.setHours(18, 0, 0, 0);
  const eventEnd = new Date(eventDate); eventEnd.setHours(23, 59, 59, 999);
  const now = new Date();
  if (now < memberClose) return { label: "회원 신청 중", canApply: false, actionLabel: "회원 신청 마감 후 오픈" };
  if (remaining <= 0) return { label: "신청 마감", canApply: false, actionLabel: "잔여 자리가 없어요" };
  if (now < guestClose) return { label: "게스트 모집 중", canApply: true, actionLabel: "게스트 신청" };
  if (now < eventDate) return { label: "신청 마감", canApply: false, actionLabel: "게스트 신청 마감" };
  if (now <= eventEnd) return { label: "정모 진행", canApply: false, actionLabel: "정모가 진행 중이에요" };
  return { label: "정모 종료", canApply: false, actionLabel: "종료된 정모예요" };
}

function formatEvent(event) {
  const date = new Date(`${event.date}T00:00:00`);
  const label = Number.isNaN(date.getTime()) ? event.date : date.toLocaleDateString("ko-KR", { month: "long", day: "numeric", weekday: "short" });
  return `${label} · ${event.start || "시간 미정"}–${event.end || ""}`;
}
