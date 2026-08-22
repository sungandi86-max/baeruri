import React from "react";
import { ATTENDANCE_VOTE, getGuestApplicationStatus } from "../../../utils/attendance";
import { getBaeruriMemberType } from "../../../utils/baeruriFees";
import { Icon } from "../../ui/Icon";

export function GuestNoMeeting() {
  return <section className="flex items-center gap-5 py-10"><img src="/brand/baeruri-bear.png" alt="TEAM BAERURI 곰돌이 캐릭터" width="800" height="800" className="h-24 w-24 object-contain" /><div className="min-w-0"><h1 className="font-baeruri-display break-keep text-[24px]">모집할 정모가 없어요</h1><p className="mt-2 break-keep text-sm leading-6 text-baeruri-secondary">정모 일정이 등록되면 회원 신청 마감 후 게스트 모집 상태를 확인할 수 있어요.</p></div></section>;
}

export function GuestHeader({ event }) {
  return <header className="border-b border-baeruri-border pb-5"><p className="text-sm font-semibold text-baeruri-pink">게스트 모집</p><h1 className="font-baeruri-display mt-1 text-[26px]">{event.title || "TEAM BAERURI 정모"}</h1><p className="mt-2 text-sm leading-6 text-baeruri-secondary">{formatEvent(event)} · {event.place || "장소 확인 중"}</p></header>;
}

export function GuestConditions({ guestFee }) {
  return <div className="rounded-[22px] border border-baeruri-border bg-white p-5"><h2 className="font-baeruri-display text-[20px]">신청 조건</h2><ul className="mt-4 space-y-3 text-sm leading-6 text-baeruri-secondary"><Condition>여자복식 구 D조 이상</Condition><Condition>초심 우승 또는 D조 입상 이상</Condition><Condition>TEAM BAERURI 앱 가입 후 신청</Condition><Condition>실명 등록 및 게스트 회원 승인 필수</Condition><Condition>게스트비 {guestFee.toLocaleString("ko-KR")}원 · 입장료와 셔틀콕 포함</Condition></ul></div>;
}

export function GuestNotice({ children, error = false }) {
  return <p className={`mt-4 break-keep rounded-2xl px-4 py-3 text-sm leading-6 ${error ? "bg-rose-50 text-rose-700" : "bg-baeruri-background text-baeruri-secondary"}`} role={error ? "alert" : "status"}>{children}</p>;
}

export function GuestListMessage({ children }) {
  return <div className="py-10 text-center"><p className="break-keep text-sm leading-6 text-baeruri-secondary">{children}</p></div>;
}

export function GuestEmpty() {
  return <div className="py-10 text-center"><p className="font-baeruri-display text-xl">아직 게스트 신청이 없어요</p><p className="mt-2 text-sm text-baeruri-secondary">승인된 게스트는 정모 참가자와 자동대진 대기열에 함께 표시됩니다.</p></div>;
}

export function GuestMetric({ label, value }) {
  return <div><strong className="block text-xl tabular-nums">{value}</strong><span className="mt-1 block text-xs text-baeruri-secondary">{label}</span></div>;
}

export function Condition({ children }) {
  return <li className="flex gap-2"><Icon name="shield" size={17} className="mt-1 shrink-0 text-baeruri-pink" /><span className="break-keep">{children}</span></li>;
}

export function pickEvent(events) {
  const sorted = [...events].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  return sorted.find((event) => event.date >= today) || sorted.at(-1);
}

export function getGuestSummary(event, votes, guestDetails, payments, members) {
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

export function formatEvent(event) {
  const date = new Date(`${event.date}T00:00:00`);
  const label = Number.isNaN(date.getTime()) ? event.date : date.toLocaleDateString("ko-KR", { month: "long", day: "numeric", weekday: "short" });
  return `${label} · ${event.start || "시간 미정"}–${event.end || ""}`;
}
