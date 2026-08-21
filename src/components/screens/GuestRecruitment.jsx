import React, { useState } from "react";
import { useLocalStorageState } from "../../hooks/useLocalStorage";
import { BAERURI_FEE_POLICY, getBaeruriMemberType } from "../../utils/baeruriFees";
import { Icon } from "../ui/Icon";
import { ATTENDANCE_VOTE, getGuestApplicationStatus } from "../../utils/attendance";
import { getMemberDisplayName } from "../../utils/identity";
import { isEligibleGuestRecruitmentMember } from "../../utils/guest";

export function GuestRecruitment({ events, eventId, votes, setVotes, payments, setPayments, members, viewerMemberId = null, adminMode, onNavigate }) {
  const [guestDetails, setGuestDetails] = useLocalStorageState("funcock-guest-details", {});
  const [feePolicy] = useLocalStorageState("baeruri-fee-policy", BAERURI_FEE_POLICY);
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const [sessionMemberId, setSessionMemberId] = useState(() => getSessionViewerMemberId(viewerMemberId) || "");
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
  const eligibleGuestMembers = members.filter(isEligibleGuestRecruitmentMember);
  const sessionViewerMemberId = viewerMemberId ?? sessionMemberId;
  const viewerMember = members.find((member) => String(member.id) === String(sessionViewerMemberId)) || null;
  const eligibleViewer = isEligibleGuestRecruitmentMember(viewerMember) ? viewerMember : null;
  const selectSessionMember = (memberId) => {
    setSessionMemberId(memberId);
    try {
      if (memberId) sessionStorage.setItem("baeruri-current-member-id", memberId);
      else sessionStorage.removeItem("baeruri-current-member-id");
    } catch {}
  };
  const submitApplication = () => {
    if (!phase.canApply) { setFeedback("현재는 게스트 신청 기간이 아닙니다."); return; }
    const applicationMemberId = adminMode ? selectedMemberId : eligibleViewer?.id;
    const member = eligibleGuestMembers.find((item) => String(item.id) === String(applicationMemberId));
    if (!member) { setFeedback("승인된 실명 게스트 회원을 선택해주세요."); return; }
    const id = String(member.id);
    if (votes[event.id]?.[id]) { setFeedback("이미 이 정모에 신청했어요."); return; }
    const appliedAt = new Date().toISOString();
    setGuestDetails((current) => ({
      ...current,
      [id]: {
        ...(current[id] || {}),
        name: member.name.trim(),
        nick: member.nick || "",
        level: member.level,
        gender: member.gender,
        memberType: "게스트",
        applicationStatus: "승인대기",
        applications: { ...(current[id]?.applications || {}), [event.id]: { status: "승인대기", appliedAt } },
      },
    }));
    setVotes((current) => ({ ...current, [event.id]: { ...(current[event.id] || {}), [id]: ATTENDANCE_VOTE.applied } }));
    setSelectedMemberId("");
    setFeedback("게스트 신청이 접수됐어요. 운영진 승인 후 참가가 확정됩니다.");
  };
  const updateGuestStatus = (row, status) => {
    const alreadyOccupiesSeat = [ATTENDANCE_VOTE.applied, ATTENDANCE_VOTE.confirmed].includes(row.vote);
    if (status === "승인" && !alreadyOccupiesSeat && summary.remaining <= 0) { setFeedback("잔여석이 없어 승인할 수 없습니다."); return; }
    const vote = status === "승인" ? ATTENDANCE_VOTE.confirmed : status === "거절" ? ATTENDANCE_VOTE.cancelled : ATTENDANCE_VOTE.waiting;
    setGuestDetails((current) => ({
      ...current,
      [row.id]: {
        ...(current[row.id] || {}),
        applicationStatus: status,
        applications: { ...(current[row.id]?.applications || {}), [event.id]: { ...(current[row.id]?.applications?.[event.id] || {}), status, updatedAt: new Date().toISOString() } },
      },
    }));
    setVotes((current) => ({ ...current, [event.id]: { ...(current[event.id] || {}), [row.id]: vote } }));
    if (status === "승인") {
      setPayments((current) => current.some((item) => item.id === `${event.id}-${row.id}`) ? current : [{ id: `${event.id}-${row.id}`, eventId: event.id, nick: row.name, category: "게스트", amount: guestFee, paid: false }, ...current]);
    } else {
      setPayments((current) => current.filter((item) => String(item.id) !== `${event.id}-${row.id}`));
    }
    setFeedback(`${row.name} 신청을 ${status} 처리했습니다.`);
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
            <p className="mt-5 rounded-2xl bg-baeruri-background p-4 text-sm leading-6 text-baeruri-secondary"><span className="block break-keep">회원 신청 · 목요일 13:00 마감</span><span className="block break-keep">잔여석 확인 후 게스트 모집 시작</span><span className="block break-keep">게스트 신청 · 금요일 18:00 마감</span></p>
            {phase.canApply ? <GuestApplicationActions adminMode={adminMode} eligibleGuestMembers={eligibleGuestMembers} selectedMemberId={selectedMemberId} setSelectedMemberId={setSelectedMemberId} eligibleViewer={eligibleViewer} viewerMember={viewerMember} sessionMemberId={sessionMemberId} onSelectSessionMember={selectSessionMember} onSubmit={submitApplication} /> : <button type="button" disabled className="mt-4 min-h-12 w-full rounded-2xl bg-baeruri-border px-4 text-sm font-semibold text-baeruri-muted">{phase.actionLabel}</button>}
            {feedback ? <p className="mt-3 break-keep text-center text-xs leading-5 text-baeruri-secondary" role="status">{feedback}</p> : null}
          </div>

          <div className="rounded-[22px] border border-baeruri-border bg-white p-5">
            <h2 className="font-baeruri-display text-[20px]">신청 조건</h2>
            <ul className="mt-4 space-y-3 text-sm leading-6 text-baeruri-secondary">
              <Condition>여자복식 구 D조 이상</Condition>
              <Condition>초심 우승 또는 D조 입상 이상</Condition>
              <Condition>TEAM BAERURI 앱 가입 후 신청</Condition>
              <Condition>실명 등록 및 게스트 회원 승인 필수</Condition>
              <Condition>게스트비 {guestFee.toLocaleString("ko-KR")}원 · 입장료와 셔틀콕 포함</Condition>
            </ul>
          </div>
        </section>

        <section aria-labelledby="guest-list-title">
          <div className="flex min-h-12 items-center justify-between border-b border-baeruri-text pb-3"><h2 id="guest-list-title" className="font-baeruri-display text-[22px]">게스트 신청 현황</h2>{adminMode ? <button type="button" onClick={() => onNavigate("참석투표")} className="min-h-12 px-2 text-sm font-semibold text-baeruri-pink">신청 관리</button> : null}</div>
          {adminMode ? (summary.rows.length ? <div className="divide-y divide-baeruri-border">{summary.rows.map((row) => {
            const alreadyOccupiesSeat = [ATTENDANCE_VOTE.applied, ATTENDANCE_VOTE.confirmed].includes(row.vote);
            return <GuestRow key={row.id} row={row} onStatus={(status) => updateGuestStatus(row, status)} canApprove={row.status !== "승인" && (alreadyOccupiesSeat || summary.remaining > 0)} />;
          })}</div> : <GuestEmpty />) : <div className="py-10 text-center"><p className="font-baeruri-display text-xl">모집 현황만 안내해요</p><p className="mt-2 break-keep text-sm leading-6 text-baeruri-secondary">신청자 실명과 게스트비 상태는 운영진 모드에서만 확인할 수 있습니다.</p></div>}
        </section>
      </div>
    </div>
  );
}

function GuestApplicationActions({ adminMode, eligibleGuestMembers, selectedMemberId, setSelectedMemberId, eligibleViewer, viewerMember, sessionMemberId, onSelectSessionMember, onSubmit }) {
  if (adminMode) {
    return <div className="mt-4 space-y-2"><select value={selectedMemberId} onChange={(event) => setSelectedMemberId(event.target.value)} aria-label="게스트 신청 회원" className="min-h-12 w-full rounded-2xl border border-baeruri-border bg-white px-4 text-sm outline-none focus:border-baeruri-pink"><option value="">승인된 실명 게스트 회원 선택</option>{eligibleGuestMembers.map((member) => <option key={member.id} value={member.id}>{getMemberDisplayName(member)} · {member.level || "급수 미입력"}</option>)}</select><button type="button" onClick={onSubmit} className="min-h-12 w-full rounded-2xl bg-baeruri-pink px-4 text-sm font-semibold text-white">이 정모에 게스트 신청</button></div>;
  }
  if (eligibleViewer) return <button type="button" onClick={onSubmit} className="mt-4 min-h-12 w-full rounded-2xl bg-baeruri-pink px-4 text-sm font-semibold text-white">이 정모에 게스트 신청</button>;
  if (viewerMember) return <p className="mt-4 rounded-2xl bg-baeruri-background px-4 py-3 text-sm leading-6 text-baeruri-secondary">게스트 회원으로 승인된 사용자만 게스트 모집에 신청할 수 있어요.</p>;
  return <div className="mt-4 rounded-2xl bg-baeruri-background p-4"><p className="break-keep text-sm font-semibold leading-6 text-baeruri-text">이미 승인된 게스트 회원인가요?</p><select aria-label="내 회원 정보" value={sessionMemberId} onChange={(event) => onSelectSessionMember(event.target.value)} className="mt-3 min-h-12 w-full rounded-2xl border border-baeruri-border bg-white px-4 text-sm outline-none focus:border-baeruri-pink"><option value="">내 이름 선택</option>{eligibleGuestMembers.map((member) => <option key={member.id} value={member.id}>{getMemberDisplayName(member)} · {member.level || "급수 미입력"}</option>)}</select><p className="mt-4 break-keep text-sm leading-6 text-baeruri-secondary">게스트 신청을 하려면 먼저 <span className="whitespace-nowrap">TEAM BAERURI 앱 가입</span>과 운영진 승인이 필요해요.</p><a href="/join" className="mt-3 inline-flex min-h-12 w-full items-center justify-center rounded-2xl bg-baeruri-pink px-4 text-sm font-semibold text-white">가입하기</a></div>;
}

function getSessionViewerMemberId(viewerMemberId) {
  if (viewerMemberId != null) return viewerMemberId;
  try { return sessionStorage.getItem("baeruri-current-member-id") || null; }
  catch { return null; }
}

function GuestRow({ row, onStatus, canApprove }) {
  return <article className="py-4"><div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><div className="flex flex-wrap items-center gap-2"><strong className="text-sm">{row.name}</strong>{row.nick ? <span className="text-xs text-baeruri-secondary">({row.nick})</span> : null}<span className="rounded-full bg-baeruri-lavender px-2 py-1 text-[10px] font-semibold text-baeruri-secondary">게스트 회원</span></div><p className="mt-1 text-xs text-baeruri-secondary">{row.level || "급수 확인"} · {row.meeting} · {row.appliedAt || "신청일 미기록"} · {row.status}</p><p className="mt-1 text-xs text-baeruri-muted">참가 {row.vote === "참석" ? "확정" : "미확정"} · 게스트비 {row.paid ? "입금 완료" : "미확인"}</p></div><div className="flex flex-wrap gap-2"><button type="button" disabled={!canApprove} onClick={() => onStatus("승인")} className="min-h-12 rounded-full bg-baeruri-pink-soft px-4 text-xs font-semibold text-baeruri-pink disabled:opacity-40">승인</button><button type="button" onClick={() => onStatus("대기")} className="min-h-12 rounded-full border border-baeruri-border px-4 text-xs font-semibold">대기</button><button type="button" onClick={() => onStatus("거절")} className="min-h-12 rounded-full border border-baeruri-border px-4 text-xs font-semibold text-rose-600">거절</button></div></div></article>;
}

function GuestEmpty() { return <div className="py-10 text-center"><p className="font-baeruri-display text-xl">아직 게스트 신청이 없어요</p><p className="mt-2 text-sm text-baeruri-secondary">승인된 게스트는 정모 참가자와 자동대진 대기열에 함께 표시됩니다.</p></div>; }

function GuestMetric({ label, value }) { return <div><strong className="block text-xl tabular-nums">{value}</strong><span className="mt-1 block text-xs text-baeruri-secondary">{label}</span></div>; }
function Condition({ children }) { return <li className="flex gap-2"><Icon name="shield" size={17} className="mt-1 shrink-0 text-baeruri-pink" /><span className="break-keep">{children}</span></li>; }

function pickEvent(events) {
  const sorted = [...events].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  return sorted.find((event) => event.date >= today) || sorted.at(-1);
}

function getGuestSummary(event, votes, guestDetails, payments, members) {
  const entries = Object.entries(votes[event.id] || {});
  const joined = entries.filter(([, vote]) => vote === "참석");
  const occupied = entries.filter(([, vote]) => [ATTENDANCE_VOTE.applied, ATTENDANCE_VOTE.confirmed].includes(vote));
  const memberIds = new Set(members.map((member) => String(member.id)));
  const rows = entries.filter(([id]) => {
    const member = members.find((item) => String(item.id) === String(id));
    return member ? getBaeruriMemberType(member) === "게스트" : !memberIds.has(String(id)) || Boolean(guestDetails[id]);
  }).map(([id, vote]) => {
    const detail = guestDetails[id] || {};
    const member = members.find((item) => String(item.id) === String(id));
    const application = detail.applications?.[event.id] || {};
    const payment = payments.find((item) => String(item.eventId) === String(event.id) && String(item.id) === `${event.id}-${id}`);
    return { id, vote, name: member?.name || detail.name || "과거 게스트", nick: member?.nick || detail.nick || "", level: member?.level || detail.level, meeting: event.title || "정모", appliedAt: application.appliedAt ? new Date(application.appliedAt).toLocaleDateString("ko-KR") : detail.createdAt || "", status: getGuestApplicationStatus(detail, event.id, vote), paid: Boolean(payment?.paid) };
  });
  const guestIds = new Set(rows.filter((row) => row.vote === ATTENDANCE_VOTE.confirmed).map((row) => String(row.id)));
  const memberCount = joined.filter(([id]) => !guestIds.has(String(id))).length;
  return { members: memberCount, guests: guestIds.size, waiting: entries.filter(([, vote]) => vote === "대기신청").length, remaining: Math.max((event.capacity || 0) - occupied.length, 0), rows };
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
