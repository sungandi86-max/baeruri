import React, { useState } from "react";
import { Card, CardContent } from "../ui/Card";
import { Button } from "../ui/Button";
import { Badge } from "../ui/Badge";
import { StatCard } from "../ui/StatCard";
import { EmptyState } from "../ui/EmptyState";
import { useLocalStorageState } from "../../hooks/useLocalStorage";
import { useToast } from "../../hooks/useToast";
import { DEFAULT_FEE_SETTINGS } from "../../constants/fees";
import { getGuestDisplayName } from "../../utils/guest";

export function PollView({ members, events, votes, setVotes, payments, setPayments, attendance, setAttendance }) {
  const showToast = useToast();
  const [guestDetails, setGuestDetails] = useLocalStorageState("funcock-guest-details", {});
  const [feeSettings] = useLocalStorageState("funcock-fee-settings", DEFAULT_FEE_SETTINGS);
  const [selectedEventId, setSelectedEventId] = useState(events[0]?.id || "");
  const [guestForm, setGuestForm] = useState({ name: "", level: "D", gender: "" });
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

  const activeVoteRows = voteRows.filter((row) => row.type !== "불참");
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
      upsertPayment(member.id, member.nick, member.feeType, member.feeType === "일비" ? feeSettings.daily : 0);
    } else {
      removePayment(member.id);
      removeAttendance(member.id);
    }
    showToast(`${member.nick} ${finalType} 처리`, finalType === "참석" ? "green" : finalType === "대기신청" ? "amber" : "blue");
  };

  const addGuest = () => {
    const guestName = guestForm.name.trim();

    if (!guestName || !guestForm.gender || !guestForm.level) {
      showToast("게스트 이름, 성별, 급수를 입력해주세요", "amber");
      return;
    }

    const duplicateMember = members.some((m) =>
      m.status !== "탈퇴" &&
      (
        String(m.nick).trim().toLowerCase() === guestName.toLowerCase() ||
        String(m.name).trim().toLowerCase() === guestName.toLowerCase()
      )
    );

    const duplicateGuest = Object.values(guestDetails).some((guest) =>
      String(guest?.name || "").trim().toLowerCase() === guestName.toLowerCase()
    );

    if (duplicateMember || duplicateGuest) {
      showToast("이미 등록된 이름입니다", "red");
      return;
    }

    const guestId = `guest-${Date.now()}`;
    const finalType = remaining <= 0 ? "대기신청" : "참석";
    setGuestDetails((prev) => ({ ...prev, [guestId]: { name: guestName, level: guestForm.level, gender: guestForm.gender } }));
    setVotes((prev) => ({
      ...prev,
      [selectedEvent.id]: { ...(prev[selectedEvent.id] || {}), [guestId]: finalType },
    }));
    if (finalType === "참석") upsertPayment(guestId, `게스트:${guestName}`, "게스트", feeSettings.guest);
    setGuestForm({ name: "", level: "D", gender: "" });
    showToast(`게스트:${guestName} ${finalType} 처리`, finalType === "참석" ? "green" : "amber");
  };

  const updateVoteById = (row, nextType) => {
    if (!selectedEvent) return;
    const finalType = nextType === "참석" && getRemainingFor(row.id) <= 0 ? "대기신청" : nextType;
    setVotes((prev) => ({
      ...prev,
      [selectedEvent.id]: { ...(prev[selectedEvent.id] || {}), [row.id]: finalType },
    }));
    if (finalType === "참석") {
      upsertPayment(row.id, row.name, row.feeType, row.feeType === "게스트" ? feeSettings.guest : row.feeType === "일비" ? feeSettings.daily : 0);
    } else {
      removePayment(row.id);
      removeAttendance(row.id);
    }
    showToast(`${row.name} ${finalType} 처리`, finalType === "참석" ? "green" : finalType === "대기신청" ? "amber" : "blue");
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-4">
        <StatCard icon="🏸" label="정원" value={`${selectedEvent?.capacity || 0}명`} sub={selectedEvent?.title || "일정"} />
        <StatCard icon="✅" label="참석" value={`${joinedCount}명`} sub="정원 반영" />
        <StatCard icon="⏳" label="대기" value={`${waitingCount}명`} sub="정원 초과" />
        <StatCard icon="🪑" label="잔여" value={`${remaining}명`} sub="참석 가능" />
      </div>

      <Card className="rounded-3xl border-slate-100 shadow-sm">
        <CardContent className="p-4 md:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-sm font-bold text-sky-700">참석투표</p>
              <h3 className="text-xl font-black">운동 참석 신청</h3>
              <p className="mt-2 text-sm text-slate-500">정원이 차면 자동으로 대기신청 처리됩니다.</p>
            </div>
            <select value={selectedEventId} onChange={(e) => setSelectedEventId(e.target.value)} className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-bold outline-none">
              {events.map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}
            </select>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
        <Card className="rounded-3xl border-slate-100 shadow-sm">
          <CardContent className="p-4 md:p-6">
            <h3 className="mb-4 text-xl font-black">회원 신청</h3>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {members.filter((member) => member.status !== "탈퇴").map((member) => {
                const current = eventVotes[member.id] || "미신청";
                return (
                  <div key={member.id} className="rounded-2xl border border-slate-100 p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <b>{member.nick}</b>
                      <Badge tone="blue">{member.level}</Badge>
                      <Badge tone={member.feeType === "월비" ? "green" : "amber"}>{member.feeType}</Badge>
                      <Badge tone={current === "참석" ? "green" : current === "대기신청" ? "amber" : current === "불참" ? "red" : "slate"}>{current}</Badge>
                    </div>
                    <p className="mt-2 text-sm text-slate-500">{member.name} · {member.gender} · {member.birth}</p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button onClick={() => vote(member, "참석")} className="min-h-[44px] rounded-full bg-slate-950 text-white">참석</Button>
                      <Button onClick={() => vote(member, "대기신청")} variant="outline" className="min-h-[44px] rounded-full">대기</Button>
                      <Button onClick={() => vote(member, "불참")} variant="outline" className="min-h-[44px] rounded-full">불참</Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-slate-100 shadow-sm">
          <CardContent className="p-4 md:p-6">
            <p className="text-sm font-bold text-sky-700">게스트</p>
            <h3 className="mb-4 text-xl font-black">게스트 신청</h3>
            <div className="space-y-2">
              <input value={guestForm.name} onChange={(e) => setGuestForm((p) => ({ ...p, name: e.target.value }))} className="w-full rounded-2xl border border-slate-200 p-4 text-sm outline-none" placeholder="게스트 이름" />
              <select value={guestForm.gender} onChange={(e) => setGuestForm((p) => ({ ...p, gender: e.target.value }))} className="w-full rounded-2xl border border-slate-200 bg-white p-4 text-sm outline-none">
                <option value="">성별</option><option>남</option><option>여</option>
              </select>
              <select value={guestForm.level} onChange={(e) => setGuestForm((p) => ({ ...p, level: e.target.value }))} className="w-full rounded-2xl border border-slate-200 bg-white p-4 text-sm outline-none">
                <option>S</option><option>A</option><option>B</option><option>C</option><option>D</option><option>E</option>
              </select>
              <Button onClick={addGuest} className="w-full rounded-2xl bg-slate-950 py-6 text-white">게스트 신청</Button>
            </div>

            <div className="mt-6 rounded-2xl bg-slate-50 p-4 text-sm leading-6 text-slate-500">
              게스트는 이름·성별·급수가 현장 자동대진에 반영됩니다.<br />정원이 차면 자동으로 대기신청 처리됩니다.
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="rounded-3xl border-slate-100 shadow-sm">
        <CardContent className="p-4 md:p-6">
          <h3 className="mb-4 text-xl font-black">신청 현황</h3>
          {activeVoteRows.length === 0 ? <EmptyState title="아직 참석/대기 신청자가 없습니다" /> : (
            <div className="space-y-2">
              {activeVoteRows.map((row) => (
                <div key={row.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 p-4 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <b>{row.name}</b>
                    <Badge tone="blue">{row.level}</Badge>
                    {row.gender ? <Badge>{row.gender}</Badge> : null}
                    <Badge tone={row.feeType === "게스트" ? "amber" : row.feeType === "월비" ? "green" : "blue"}>{row.feeType}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={row.type === "참석" ? "green" : row.type === "대기신청" ? "amber" : "red"}>{row.type}</Badge>
                    <Button onClick={() => updateVoteById(row, "참석")} variant="outline" className="min-h-[44px] rounded-full">참석</Button>
                    <Button onClick={() => updateVoteById(row, "대기신청")} variant="outline" className="min-h-[44px] rounded-full">대기</Button>
                    <Button onClick={() => updateVoteById(row, "불참")} variant="outline" className="min-h-[44px] rounded-full">불참</Button>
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
