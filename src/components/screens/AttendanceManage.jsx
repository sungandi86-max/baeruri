import React, { useState } from "react";
import { Card, CardContent } from "../ui/Card";
import { Button } from "../ui/Button";
import { Badge } from "../ui/Badge";
import { getFeeTypeLabel } from "../../utils/baeruriFees";
import { StatCard } from "../ui/StatCard";
import { EmptyState } from "../ui/EmptyState";
import { useLocalStorageState } from "../../hooks/useLocalStorage";
import { useToast } from "../../hooks/useToast";
import { getGuestDisplayName } from "../../utils/guest";

export function AttendanceManage({ members, events, votes, attendance, setAttendance }) {
  const showToast = useToast();
  const [guestDetails] = useLocalStorageState("funcock-guest-details", {});
  const [selectedEventId, setSelectedEventId] = useState(events[0]?.id || "");
  const selectedEvent = events.find((event) => event.id === Number(selectedEventId)) || events[0];
  const eventVotes = votes[selectedEvent?.id] || {};

  const rows = Object.entries(eventVotes)
    .filter(([, type]) => type !== "불참")
    .map(([id, type]) => {
      const member = members.find((m) => String(m.id) === String(id));
      const guest = guestDetails[id];
      return {
        id,
        type,
        member,
        name: member?.nick || (guest ? `게스트:${guest.name}` : getGuestDisplayName(id, guestDetails)),
        level: member?.level || guest?.level || "D",
        gender: member?.gender || guest?.gender || "",
        feeType: member?.feeType || "게스트",
      };
    });

  const keyOf = (row) => `${selectedEvent?.id}-${row.id}`;
  const setStatus = (row, status) => {
    setAttendance((prev) => ({ ...prev, [keyOf(row)]: status }));
    showToast(`${row.name} ${status} 처리`, status === "출석" ? "green" : status === "노쇼" ? "red" : "amber");
  };

  const markAllPresent = () => {
    if (rows.length === 0) {
      showToast("처리할 신청자가 없습니다", "amber");
      return;
    }
    setAttendance((prev) => {
      const next = { ...prev };
      rows.forEach((row) => { next[keyOf(row)] = "출석"; });
      return next;
    });
    showToast("신청자 전체를 출석 처리했습니다", "green");
  };

  const presentCount = rows.filter((row) => attendance[keyOf(row)] === "출석").length;
  const noShowCount = rows.filter((row) => attendance[keyOf(row)] === "노쇼").length;
  const waitingCount = rows.filter((row) => row.type === "대기신청").length;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-4">
        <StatCard icon="🗳️" label="신청자" value={`${rows.length}명`} sub={selectedEvent?.title || "선택 일정"} />
        <StatCard icon="✅" label="출석" value={`${presentCount}명`} sub="콕 제출" />
        <StatCard icon="⏳" label="대기" value={`${waitingCount}명`} sub="대기신청" />
        <StatCard icon="⚠️" label="노쇼" value={`${noShowCount}명`} sub="미참석" />
      </div>

      <Card className="rounded-3xl border-slate-100 shadow-sm">
        <CardContent className="p-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-sm font-bold text-sky-700">참석관리</p>
              <h3 className="text-xl font-black">콕 제출 / 출석 처리</h3>
              <p className="mt-2 text-sm text-slate-500">출석 처리된 사람만 현장모드 대기열로 동기화됩니다.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <select value={selectedEventId} onChange={(e) => setSelectedEventId(e.target.value)} className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-bold outline-none">
                {events.map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}
              </select>
              <Button onClick={markAllPresent} className="rounded-full bg-slate-950 text-white">전체 출석</Button>
            </div>
          </div>

          <div className="mt-6 space-y-3">
            {rows.length === 0 ? <EmptyState title="참석 신청자가 없습니다" desc="참석투표에서 신청이 들어오면 표시됩니다." /> : rows.map((row) => {
              const status = attendance[keyOf(row)] || "미처리";
              return (
                <div key={row.id} className="rounded-2xl border border-slate-100 p-4">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <b>{row.name}</b>
                        <Badge tone={row.type === "대기신청" ? "amber" : "green"}>{row.type}</Badge>
                        <Badge tone="blue">{row.level}</Badge>
                        {row.gender ? <Badge>{row.gender}</Badge> : null}
                        <Badge tone={row.feeType === "게스트" ? "amber" : row.feeType === "월비" ? "green" : "blue"}>{getFeeTypeLabel(row.feeType)}</Badge>
                        <Badge tone={status === "출석" ? "green" : status === "노쇼" ? "red" : status === "취소" ? "amber" : "slate"}>{status}</Badge>
                      </div>
                      <p className="mt-2 text-xs text-slate-400">출석키: {keyOf(row)}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button onClick={() => setStatus(row, "출석")} className="rounded-full bg-slate-950 text-white">출석</Button>
                      <Button onClick={() => setStatus(row, "취소")} variant="outline" className="rounded-full">취소</Button>
                      <Button onClick={() => setStatus(row, "노쇼")} variant="outline" className="rounded-full">노쇼</Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
