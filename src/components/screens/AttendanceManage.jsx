import React, { useState } from "react";
import { Card, CardContent } from "../ui/Card";
import { Button } from "../ui/Button";
import { Badge } from "../ui/Badge";
import { getBaeruriMemberType, getFeeTypeLabel } from "../../utils/baeruriFees";
import { EmptyState } from "../ui/EmptyState";
import { useLocalStorageState } from "../../hooks/useLocalStorage";
import { useToast } from "../../hooks/useToast";
import { getGuestDisplayName } from "../../utils/guest";
import { BAERURI_STORAGE_KEYS } from "../../constants/storage";
import { ATTENDANCE_VOTE, getAttendanceLabel } from "../../utils/attendance";
import { getMemberDisplayName } from "../../utils/identity";

export function AttendanceManage({ members, events, votes, setVotes, attendance, setAttendance }) {
  const showToast = useToast();
  const [guestDetails] = useLocalStorageState("funcock-guest-details", {});
  const [notes] = useLocalStorageState(BAERURI_STORAGE_KEYS.attendanceNotes, {});
  const [filter, setFilter] = useState("전체");
  const [selectedEventId, setSelectedEventId] = useState(events[0]?.id || "");
  const selectedEvent = events.find((event) => String(event.id) === String(selectedEventId)) || events[0];
  const eventVotes = votes[selectedEvent?.id] || {};

  const rows = Object.entries(eventVotes).map(([id, type]) => {
      const member = members.find((m) => String(m.id) === String(id));
      const guest = guestDetails[id];
      const memberType = member ? getBaeruriMemberType(member) : "게스트";
      return {
        id,
        type,
        member,
        name: member ? getMemberDisplayName(member) : (guest?.name || getGuestDisplayName(id, guestDetails)),
        level: member?.level || guest?.level || "D",
        gender: member?.gender || guest?.gender || "",
        feeType: member ? getBaeruriMemberType(member) : "게스트",
        participantType: memberType === "게스트" || !member ? "게스트 참가자" : "회원 참가자",
        note: typeof notes[selectedEvent?.id]?.[id] === "string" ? notes[selectedEvent.id][id] : "",
      };
    });

  const keyOf = (row) => `${selectedEvent?.id}-${row.id}`;
  const setStatus = (row, status) => {
    setAttendance((prev) => ({ ...prev, [keyOf(row)]: status }));
    showToast(`${row.name} ${status} 처리`, status === "출석" ? "green" : status === "노쇼" ? "red" : "amber");
  };

  const setApplicationStatus = (row, vote) => {
    setVotes((current) => ({ ...current, [selectedEvent.id]: { ...(current[selectedEvent.id] || {}), [row.id]: vote } }));
    if (vote !== ATTENDANCE_VOTE.confirmed) {
      setAttendance((current) => {
        const next = { ...current };
        delete next[keyOf(row)];
        return next;
      });
    }
    showToast(`${row.name} ${getAttendanceLabel(vote)} 처리`, vote === ATTENDANCE_VOTE.confirmed ? "green" : vote === ATTENDANCE_VOTE.waiting ? "amber" : "blue");
  };

  const markAllPresent = () => {
    const confirmedRows = rows.filter((row) => row.type === ATTENDANCE_VOTE.confirmed);
    if (confirmedRows.length === 0) {
      showToast("처리할 신청자가 없습니다", "amber");
      return;
    }
    setAttendance((prev) => {
      const next = { ...prev };
      confirmedRows.forEach((row) => { next[keyOf(row)] = "출석"; });
      return next;
    });
    showToast("참석 확정자를 현장 출석 처리했습니다", "green");
  };

  const presentCount = rows.filter((row) => attendance[keyOf(row)] === "출석").length;
  const waitingCount = rows.filter((row) => row.type === "대기신청").length;
  const cancelledCount = rows.filter((row) => row.type === "불참").length;
  const noteCount = rows.filter((row) => row.note.trim()).length;
  const noteRows = rows.filter((row) => row.note.trim());
  const filteredRows = rows.filter((row) => filter === "전체" || row.participantType === filter || (filter === "대기자" && row.type === "대기신청") || (filter === "취소자" && row.type === "불참"));

  return (
    <div className="space-y-6">
      <section className="baeruri-panel p-5 sm:p-6">
        <p className="text-sm font-semibold text-baeruri-pink">운영진</p>
        <div className="mt-1 flex flex-col gap-4 md:flex-row md:items-end md:justify-between"><div><h1 className="font-baeruri-display text-[24px]">정모 참석자 관리</h1><p className="mt-2 break-keep text-sm text-baeruri-secondary">신청 상태와 현장 출석을 실명 기준으로 확인합니다.</p></div><select value={selectedEventId} onChange={(event) => setSelectedEventId(event.target.value)} className="baeruri-input bg-white">{events.map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}</select></div>
        <dl className="mt-5 flex flex-wrap gap-x-5 gap-y-2 rounded-2xl bg-baeruri-background px-4 py-3 text-sm"><Summary label="전체 신청자" value={rows.length} /><Summary label="회원" value={rows.filter((row) => row.participantType === "회원 참가자" && row.type !== "불참").length} /><Summary label="게스트" value={rows.filter((row) => row.participantType === "게스트 참가자" && row.type !== "불참").length} /><Summary label="대기" value={waitingCount} /><Summary label="취소" value={cancelledCount} /><Summary label="현장 출석" value={presentCount} /></dl>
      </section>

      <Card className="rounded-[24px] border-baeruri-border shadow-sm">
        <CardContent className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap gap-2">{["전체", "회원 참가자", "게스트 참가자", "대기자", "취소자"].map((item) => <Button key={item} onClick={() => setFilter(item)} variant="outline" className={`rounded-full ${filter === item ? "border-baeruri-pink bg-baeruri-pink-soft text-baeruri-pink" : ""}`}>{item}</Button>)}</div><Button onClick={markAllPresent} className="rounded-full bg-baeruri-pink text-white">확정자 전체 출석</Button></div>

          <details className="mt-4 rounded-2xl border border-baeruri-border bg-white">
            <summary className="flex min-h-14 cursor-pointer items-center justify-between gap-3 px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">요청 / 비고 {noteCount}건 <span className="shrink-0 text-xs text-baeruri-pink">{noteCount ? "모아보기" : "등록 없음"}</span></summary>
            <div className="border-t border-baeruri-border p-3">
              {noteRows.length ? <div className="divide-y divide-baeruri-border">{noteRows.map((row) => <div key={row.id} className="py-3 first:pt-0 last:pb-0"><div className="flex flex-wrap items-center gap-2"><b className="text-sm">{row.name}</b><Badge tone={row.participantType === "게스트 참가자" ? "amber" : "blue"}>{row.participantType}</Badge></div><p className="mt-2 break-keep text-sm leading-6 text-baeruri-secondary">{row.note}</p></div>)}</div> : <p className="py-2 text-sm text-baeruri-muted">등록된 요청이나 비고가 없습니다.</p>}
            </div>
          </details>

          <div className="mt-6 space-y-3">
            {filteredRows.length === 0 ? <EmptyState title="해당 참석자가 없습니다" desc="정모 참석 신청이 들어오면 이 목록에 표시됩니다." /> : filteredRows.map((row) => {
              const status = attendance[keyOf(row)] || "미처리";
              return (
                <div key={row.id} className="rounded-2xl border border-slate-100 p-4">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <b>{row.name}</b>
                        <Badge tone={row.type === "참석" ? "green" : row.type === "대기신청" ? "amber" : row.type === "불참" ? "red" : "slate"}>{getAttendanceLabel(row.type, status)}</Badge>
                        <Badge>{row.participantType}</Badge>
                        <Badge tone="blue">{row.level}</Badge>
                        {row.gender ? <Badge>{row.gender}</Badge> : null}
                        <Badge tone={row.feeType === "게스트" ? "amber" : row.feeType === "월비" ? "green" : "blue"}>{getFeeTypeLabel(row.feeType)}</Badge>
                        <Badge tone={status === "출석" ? "green" : status === "노쇼" ? "red" : status === "취소" ? "amber" : "slate"}>{status}</Badge>
                        {row.note ? <Badge tone="amber">비고 있음</Badge> : null}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button onClick={() => setApplicationStatus(row, ATTENDANCE_VOTE.confirmed)} variant="outline" className="rounded-full">확정</Button>
                      <Button onClick={() => setApplicationStatus(row, ATTENDANCE_VOTE.waiting)} variant="outline" className="rounded-full">대기</Button>
                      <Button onClick={() => setApplicationStatus(row, ATTENDANCE_VOTE.cancelled)} variant="outline" className="rounded-full">취소</Button>
                      <Button onClick={() => setStatus(row, "출석")} disabled={row.type !== ATTENDANCE_VOTE.confirmed} className="rounded-full bg-baeruri-pink text-white disabled:opacity-40">현장 출석</Button>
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

function Summary({ label, value }) { return <div className="flex items-center gap-1.5"><dt className="text-baeruri-secondary">{label}</dt><dd className="font-bold tabular-nums text-baeruri-text">{value}명</dd></div>; }
