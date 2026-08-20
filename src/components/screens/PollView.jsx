import React, { useState } from "react";
import { Card, CardContent } from "../ui/Card";
import { Button } from "../ui/Button";
import { Badge } from "../ui/Badge";
import { Icon } from "../ui/Icon";
import { EmptyState } from "../ui/EmptyState";
import { useLocalStorageState } from "../../hooks/useLocalStorage";
import { useToast } from "../../hooks/useToast";
import { getGuestDisplayName } from "../../utils/guest";
import { BAERURI_FEE_POLICY, getBaeruriMemberType, getFeeTypeLabel } from "../../utils/baeruriFees";

export function PollView({ members, events, votes, setVotes, payments, setPayments, attendance, setAttendance }) {
  const showToast = useToast();
  const [guestDetails] = useLocalStorageState("funcock-guest-details", {});
  const [feePolicy] = useLocalStorageState("baeruri-fee-policy", BAERURI_FEE_POLICY);
  const [selectedEventId, setSelectedEventId] = useState(events[0]?.id || "");
  const selectedEvent = events.find((event) => event.id === Number(selectedEventId)) || events[0];
  const eventVotes = votes[selectedEvent?.id] || {};

  const voteRows = Object.entries(eventVotes).map(([id, type]) => {
    const member = members.find((m) => String(m.id) === String(id));
    const guest = guestDetails[id];
    return {
      id,
      type,
      name: member?.nick || (guest ? `게스트:${guest.name}` : getGuestDisplayName(id, guestDetails)),
      level: member?.level || guest?.level || "D",
      gender: member?.gender || guest?.gender || "",
      feeType: member?.feeType || "게스트",
    };
  });

  const activeVoteRows = voteRows.filter((row) => row.type !== "불참" && row.feeType !== "게스트");
  const joinedCount = voteRows.filter((row) => row.type === "참석").length;
  const waitingCount = voteRows.filter((row) => row.type === "대기신청").length;
  const remaining = Math.max((selectedEvent?.capacity || 0) - joinedCount, 0);
  const getRemainingFor = (id) => {
    const currentType = eventVotes[id];
    const adjustedJoined = currentType === "참석" ? joinedCount - 1 : joinedCount;
    return Math.max((selectedEvent?.capacity || 0) - adjustedJoined, 0);
  };

  const upsertPayment = (id, nick, category, amount) => {
    if (category === "월비" || amount <= 0) return;
    const paymentId = `${selectedEvent?.id}-${id}`;
    setPayments((prev) => {
      if (prev.some((p) => p.id === paymentId)) return prev;
      return [{ id: paymentId, eventId: selectedEvent?.id, nick, category, amount, paid: false }, ...prev];
    });
  };

  const removePayment = (id) => {
    const paymentId = `${selectedEvent?.id}-${id}`;
    setPayments((prev) => prev.filter((p) => p.id !== paymentId));
  };

  const removeAttendance = (id) => {
    const attendanceKey = `${selectedEvent?.id}-${id}`;
    setAttendance((prev) => {
      const next = { ...prev };
      delete next[attendanceKey];
      return next;
    });
  };

  const vote = (member, type) => {
    if (!selectedEvent) return;
    const isJoin = type === "참석";
    const finalType = isJoin && getRemainingFor(member.id) <= 0 ? "대기신청" : type;
    setVotes((prev) => ({
      ...prev,
      [selectedEvent.id]: { ...(prev[selectedEvent.id] || {}), [member.id]: finalType },
    }));
    if (finalType === "참석") {
      upsertPayment(member.id, member.nick, member.feeType, 0);
    } else {
      removePayment(member.id);
      removeAttendance(member.id);
    }
    showToast(`${member.nick} ${finalType} 처리`, finalType === "참석" ? "green" : finalType === "대기신청" ? "amber" : "blue");
  };

  const updateVoteById = (row, nextType) => {
    if (!selectedEvent) return;
    const finalType = nextType === "참석" && getRemainingFor(row.id) <= 0 ? "대기신청" : nextType;
    setVotes((prev) => ({
      ...prev,
      [selectedEvent.id]: { ...(prev[selectedEvent.id] || {}), [row.id]: finalType },
    }));
    if (finalType === "참석") {
      upsertPayment(row.id, row.name, row.feeType, row.feeType === "게스트" ? Number(feePolicy.guest || BAERURI_FEE_POLICY.guest) : 0);
    } else {
      removePayment(row.id);
      removeAttendance(row.id);
    }
    showToast(`${row.name} ${finalType} 처리`, finalType === "참석" ? "green" : finalType === "대기신청" ? "amber" : "blue");
  };

  return (
    <div className="space-y-6">
      <section className="baeruri-panel p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-baeruri-pink">이번 주 정모</p>
            <h1 className="font-baeruri-display mt-1 text-[24px]">참석 현황</h1>
            <p className="mt-2 break-keep text-sm text-baeruri-secondary">참석 여부를 선택하면 정원에 맞춰 바로 반영됩니다.</p>
          </div>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-baeruri-pink-soft text-baeruri-pink"><Icon name="calendar" /></span>
        </div>
        <div className="mt-6 grid grid-cols-4 divide-x divide-baeruri-border rounded-[18px] bg-baeruri-background py-4 text-center">
          <PollMetric label="정원" value={selectedEvent?.capacity || 0} />
          <PollMetric label="참석" value={joinedCount} />
          <PollMetric label="대기" value={waitingCount} />
          <PollMetric label="잔여" value={remaining} />
        </div>
      </section>

      <Card className="rounded-[24px] border-baeruri-border">
        <CardContent className="p-4 md:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-sm font-semibold text-baeruri-pink">참석 신청</p>
              <h2 className="font-baeruri-display text-[22px]">정모 선택</h2>
              <p className="mt-2 text-sm text-baeruri-secondary">정원이 차면 자동으로 대기신청 처리됩니다.</p>
            </div>
            <select aria-label="정모 일정" value={selectedEventId} onChange={(e) => setSelectedEventId(e.target.value)} className="min-h-12 rounded-2xl border border-baeruri-border bg-white px-4 text-sm font-semibold outline-none focus:border-baeruri-pink">
              {events.map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}
            </select>
          </div>
        </CardContent>
      </Card>

      <div>
        <Card className="rounded-[24px] border-baeruri-border">
          <CardContent className="p-4 md:p-6">
            <h3 className="font-baeruri-display mb-4 text-[22px]">회원 신청</h3>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {members.filter((member) => member.status !== "탈퇴" && getBaeruriMemberType(member) !== "게스트").map((member) => {
                const current = eventVotes[member.id] || "미신청";
                return (
                  <div key={member.id} className="rounded-2xl border border-baeruri-border p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <b>{member.nick}</b>
                      <Badge tone="blue">{member.level}</Badge>
                      <Badge tone={member.feeType === "월비" ? "green" : "amber"}>{getFeeTypeLabel(member.feeType)}</Badge>
                      <Badge tone={current === "참석" ? "green" : current === "대기신청" ? "amber" : current === "불참" ? "red" : "slate"}>{current}</Badge>
                    </div>
                    <p className="mt-2 text-sm text-baeruri-secondary">{member.name} · {member.gender} · {member.birth}</p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button onClick={() => vote(member, "참석")} className="rounded-full bg-baeruri-pink text-white">참석</Button>
                      <Button onClick={() => vote(member, "대기신청")} variant="outline" className="rounded-full">대기</Button>
                      <Button onClick={() => vote(member, "불참")} variant="outline" className="rounded-full">불참</Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

      </div>

      <Card className="rounded-[24px] border-baeruri-border">
        <CardContent className="p-4 md:p-6">
          <h3 className="font-baeruri-display mb-4 text-[22px]">신청 현황</h3>
          {activeVoteRows.length === 0 ? <EmptyState title="아직 참석/대기 신청자가 없습니다" /> : (
            <div className="space-y-2">
              {activeVoteRows.map((row) => (
                <div key={row.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-baeruri-border p-4 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <b>{row.name}</b>
                    <Badge tone="blue">{row.level}</Badge>
                    {row.gender ? <Badge>{row.gender}</Badge> : null}
                    <Badge tone={row.feeType === "게스트" ? "amber" : row.feeType === "월비" ? "green" : "blue"}>{getFeeTypeLabel(row.feeType)}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={row.type === "참석" ? "green" : row.type === "대기신청" ? "amber" : "red"}>{row.type}</Badge>
                    <Button onClick={() => updateVoteById(row, "참석")} variant="outline" className="rounded-full">참석</Button>
                    <Button onClick={() => updateVoteById(row, "대기신청")} variant="outline" className="rounded-full">대기</Button>
                    <Button onClick={() => updateVoteById(row, "불참")} variant="outline" className="rounded-full">불참</Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function PollMetric({ label, value }) {
  return <div className="px-1"><strong className="block text-lg font-bold tabular-nums text-baeruri-text">{value}</strong><span className="mt-1 block text-[11px] font-medium text-baeruri-secondary">{label}</span></div>;
}
