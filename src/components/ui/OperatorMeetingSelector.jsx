import React from "react";
import { partitionOperatorMeetings } from "../../utils/operatorMeetingSelection";

function MeetingButton({ meeting, selected, onSelect }) {
  const date = meeting.date || meeting.meeting_date || "날짜 미정";
  const time = [meeting.start || meeting.start_time, meeting.end || meeting.end_time].filter(Boolean).join("~") || "시간 미정";
  const place = meeting.place || meeting.location || "장소 미정";
  const status = meeting.status === "completed" ? "종료" : meeting.status === "in_progress" ? "진행 중" : "운영 가능";
  return (
    <button type="button" onClick={() => onSelect(meeting.id)} aria-pressed={selected} className={`min-h-12 w-full rounded-2xl border px-4 py-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink ${selected ? "border-baeruri-pink bg-baeruri-pink-soft" : "border-baeruri-border bg-white"}`}>
      <span className="block break-keep text-sm font-semibold">{meeting.title || `${date} 정모`}</span>
      <span className="mt-1 block break-keep text-xs leading-5 text-baeruri-secondary">{date} · {time} · {place} · {status}</span>
    </button>
  );
}

export function OperatorMeetingSelector({ meetings = [], selectedMeetingId = "", onChange, now = new Date(), label = "운영 정모 선택" }) {
  const groups = partitionOperatorMeetings(meetings, now);
  const primary = [...groups.currentToday, ...groups.remainingToday, ...groups.upcoming];
  if (!primary.length && !groups.past.length) {
    return <div className="rounded-2xl border border-dashed border-baeruri-border bg-white px-4 py-5 text-sm text-baeruri-secondary"><b className="block text-baeruri-text">운영할 정모가 없습니다</b><span className="mt-1 block">일정 관리에서 다음 정모를 등록하거나 새로고침해주세요.</span></div>;
  }
  return (
    <section aria-label={label} className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-2">
        {primary.map((meeting) => <MeetingButton key={meeting.id} meeting={meeting} selected={String(meeting.id) === String(selectedMeetingId)} onSelect={onChange} />)}
      </div>
      {groups.past.length ? (
        <details className="rounded-2xl border border-baeruri-border bg-baeruri-background">
          <summary className="flex min-h-12 cursor-pointer items-center px-4 text-sm font-semibold">지난 정모 {groups.past.length}개</summary>
          <div className="grid gap-2 border-t border-baeruri-border p-3 sm:grid-cols-2">
            {groups.past.map((meeting) => <MeetingButton key={meeting.id} meeting={meeting} selected={String(meeting.id) === String(selectedMeetingId)} onSelect={onChange} />)}
          </div>
        </details>
      ) : null}
    </section>
  );
}
