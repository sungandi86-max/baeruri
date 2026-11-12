import React, { useEffect, useRef } from "react";
import { isPastOperatorMeeting, partitionOperatorMeetings, resolveOperatorMeetingId } from "../../utils/operatorMeetingSelection";

function MeetingInfo({ meeting, now, selected = false }) {
  const date = meeting.date || meeting.meeting_date || "날짜 미정";
  const time = [meeting.start || meeting.start_time, meeting.end || meeting.end_time].filter(Boolean).map((value) => String(value).slice(0, 5)).join("~") || "시간 미정";
  const place = meeting.place || meeting.location || "장소 미정";
  const past = isPastOperatorMeeting(meeting, now);
  const status = past ? "지난 정모 · 조회 전용" : ["completed", "finished", "closed"].includes(meeting.status) ? "운영 종료" : ["in_progress", "playing", "open"].includes(meeting.status) ? "운영 중" : "예정";
  return (
    <span className="block min-w-0 flex-1">
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="break-keep text-sm font-semibold leading-6 text-baeruri-text">{meeting.title || `${date} 정모`}</span>
        {selected ? <span className="rounded-full bg-baeruri-pink-soft px-2 py-0.5 text-xs font-semibold text-baeruri-pink">{status}</span> : null}
      </span>
      <span className="mt-0.5 block text-sm leading-6 text-baeruri-secondary">{date.replaceAll("-", ".")} · {time}</span>
      <span className="block break-keep text-sm leading-6 text-baeruri-secondary">{place}{!selected ? ` · ${status}` : ""}</span>
    </span>
  );
}

function MeetingButton({ meeting, selected, onSelect, now }) {
  return (
    <button type="button" onClick={() => onSelect(meeting.id)} aria-pressed={selected} className={`flex min-h-12 w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink ${selected ? "border-baeruri-pink bg-baeruri-pink-soft" : "border-baeruri-border bg-white"}`}>
      <MeetingInfo meeting={meeting} now={now} />
      {selected ? <span className="shrink-0 text-xs font-semibold text-baeruri-pink">선택됨</span> : null}
    </button>
  );
}

export function OperatorMeetingSelector({ meetings = [], selectedMeetingId = "", onChange, now = new Date(), label = "운영 정모 선택" }) {
  const pickerRef = useRef(null);
  const summaryRef = useRef(null);
  const pastRef = useRef(null);
  const groups = partitionOperatorMeetings(meetings, now);
  const today = [...groups.currentToday, ...groups.remainingToday];
  const resolvedId = resolveOperatorMeetingId(meetings, selectedMeetingId, now);
  const selected = [...today, ...groups.upcoming, ...groups.past].find((meeting) => String(meeting.id) === String(resolvedId));
  useEffect(() => {
    if (pickerRef.current) pickerRef.current.open = false;
    if (pastRef.current) pastRef.current.open = false;
  }, [selectedMeetingId]);
  const close = () => {
    if (pickerRef.current) pickerRef.current.open = false;
    if (pastRef.current) pastRef.current.open = false;
    summaryRef.current?.focus();
  };
  const select = (id) => {
    close();
    onChange?.(id);
  };
  if (!selected) {
    return <div className="rounded-2xl border border-dashed border-baeruri-border bg-white px-4 py-5 text-sm text-baeruri-secondary"><b className="block text-baeruri-text">운영할 정모가 없습니다</b><span className="mt-1 block">일정 관리에서 다음 정모를 등록하거나 새로고침해주세요.</span></div>;
  }
  const list = (rows) => rows.map((meeting) => <MeetingButton key={meeting.id} meeting={meeting} selected={String(meeting.id) === String(resolvedId)} onSelect={select} now={now} />);
  return (
    <section aria-label={label}>
      <details ref={pickerRef} className="group/meeting-picker rounded-2xl border border-baeruri-border bg-white" onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); close(); } }}>
        <summary ref={summaryRef} className="flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-2xl px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink [&::-webkit-details-marker]:hidden">
          <MeetingInfo meeting={selected} now={now} selected />
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5 shrink-0 text-baeruri-pink transition-transform group-open/meeting-picker:rotate-180"><path d="m6 9 6 6 6-6" /></svg>
          <span className="sr-only">다른 정모 선택</span>
        </summary>
        <div className="space-y-4 border-t border-baeruri-border p-3">
          {today.length ? <div className="space-y-2"><p className="px-1 text-sm font-semibold text-baeruri-secondary">오늘 정모</p>{list(today)}</div> : null}
          {groups.upcoming.length ? <div className="space-y-2"><p className="px-1 text-sm font-semibold text-baeruri-secondary">가장 가까운 예정 정모</p>{list(groups.upcoming.slice(0, 1))}</div> : null}
          {groups.upcoming.length > 1 ? <div className="space-y-2"><p className="px-1 text-sm font-semibold text-baeruri-secondary">그 밖의 예정 정모</p>{list(groups.upcoming.slice(1))}</div> : null}
          {groups.past.length ? <details ref={pastRef} className="rounded-2xl border border-baeruri-border bg-baeruri-background">
            <summary className="flex min-h-12 cursor-pointer items-center px-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">지난 정모 보기 · {groups.past.length}개</summary>
            <div className="space-y-2 border-t border-baeruri-border p-3">{list(groups.past)}</div>
          </details> : null}
        </div>
      </details>
    </section>
  );
}
