import React, { useMemo, useState } from "react";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

export function getPersonalAttendanceStatus(event, record, todayKey) {
  if (!event) return null;
  if (record?.checked_in) return { label: "현장 출석", tone: "attended" };
  if (record?.attendance_type === "attending") return { label: "참석 신청", tone: "applied" };
  if (record?.attendance_type === "waiting") return { label: "대기 신청", tone: "waiting" };
  if (record?.attendance_type === "absent") return { label: "불참", tone: "muted" };
  if (record?.attendance_type === "cancelled") return { label: "신청 취소", tone: "muted" };
  return String(event.date) >= todayKey
    ? { label: "정모 예정", tone: "scheduled" }
    : { label: "미참석", tone: "muted" };
}

function monthKey(year, month) {
  return `${year}-${String(month + 1).padStart(2, "0")}`;
}

function buildCalendarDays(year, month) {
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0).getDate();
  const grid = Array(first.getDay()).fill(null);
  for (let day = 1; day <= last; day += 1) grid.push(day);
  return grid;
}

const TONES = {
  attended: "border-baeruri-pink bg-baeruri-pink-soft text-baeruri-pink",
  applied: "border-baeruri-border bg-white text-baeruri-text",
  waiting: "border-amber-200 bg-amber-50 text-amber-800",
  scheduled: "border-baeruri-border bg-white text-baeruri-secondary",
  muted: "border-baeruri-border bg-baeruri-background text-baeruri-muted",
};

export function MemberAttendanceCalendar({ events = [], attendanceRows = [], memberId, onOpenEvent }) {
  const todayKey = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
  const [year, setYear] = useState(() => Number(todayKey.slice(0, 4)));
  const [month, setMonth] = useState(() => Number(todayKey.slice(5, 7)) - 1);
  const [selectedDate, setSelectedDate] = useState(null);
  const monthPrefix = monthKey(year, month);

  const meetingByDate = useMemo(() => new Map(
    events.filter((event) => event?.date && event?.status !== "cancelled")
      .map((event) => [String(event.date), event]),
  ), [events]);
  const attendanceByMeeting = useMemo(() => new Map(
    attendanceRows.filter((row) => String(row.member_id) === String(memberId))
      .map((row) => [String(row.meeting_id), row]),
  ), [attendanceRows, memberId]);
  const days = useMemo(() => buildCalendarDays(year, month), [year, month]);
  const monthMeetings = events.filter((event) => event?.date?.startsWith(monthPrefix) && event.status !== "cancelled");
  const checkedInCount = monthMeetings.filter((event) => attendanceByMeeting.get(String(event.id))?.checked_in).length;
  const appliedCount = monthMeetings.filter((event) => ["attending", "waiting"].includes(attendanceByMeeting.get(String(event.id))?.attendance_type)).length;
  const selectedEvent = selectedDate ? meetingByDate.get(selectedDate) : null;
  const selectedAttendance = selectedEvent ? attendanceByMeeting.get(String(selectedEvent.id)) : null;
  const selectedStatus = getPersonalAttendanceStatus(selectedEvent, selectedAttendance, todayKey);

  const changeMonth = (offset) => {
    const date = new Date(year, month + offset, 1);
    setYear(date.getFullYear());
    setMonth(date.getMonth());
    setSelectedDate(null);
  };

  return (
    <section className="baeruri-panel p-4 sm:p-6" aria-labelledby="personal-attendance-calendar-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-baeruri-pink">내 출석 기록</p>
          <h2 id="personal-attendance-calendar-title" className="font-baeruri-display mt-1 text-[21px]">정모 캘린더</h2>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => changeMonth(-1)} aria-label="이전 달" className="flex h-11 w-11 items-center justify-center rounded-xl border border-baeruri-border text-lg">〈</button>
          <strong className="min-w-[92px] text-center text-sm tabular-nums">{year}년 {month + 1}월</strong>
          <button type="button" onClick={() => changeMonth(1)} aria-label="다음 달" className="flex h-11 w-11 items-center justify-center rounded-xl border border-baeruri-border text-lg">〉</button>
        </div>
      </div>
      <p className="mt-3 text-xs leading-5 text-baeruri-secondary">정모 날짜를 누르면 내 참석 상태를 볼 수 있어요. 현장 출석과 단순 참석 신청을 구분해 표시해요.</p>
      <div className="mt-4 grid grid-cols-2 gap-2 text-center text-xs sm:grid-cols-3">
        <div className="rounded-xl bg-baeruri-pink-soft p-3"><span className="text-baeruri-secondary">이번 달 현장 출석</span><strong className="mt-1 block text-lg tabular-nums">{checkedInCount}회</strong></div>
        <div className="rounded-xl bg-baeruri-background p-3"><span className="text-baeruri-secondary">이번 달 참석·대기 신청</span><strong className="mt-1 block text-lg tabular-nums">{appliedCount}건</strong></div>
      </div>

      <div className="mt-4 grid grid-cols-7 gap-1 text-center text-xs font-semibold text-baeruri-secondary">
        {WEEKDAYS.map((day) => <div key={day} className="py-2">{day}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-1" aria-label={`${year}년 ${month + 1}월 정모 일정`}>
        {days.map((day, index) => {
          if (day == null) return <div key={`empty-${index}`} aria-hidden="true" />;
          const date = `${monthPrefix}-${String(day).padStart(2, "0")}`;
          const event = meetingByDate.get(date);
          const status = event ? getPersonalAttendanceStatus(event, attendanceByMeeting.get(String(event.id)), todayKey) : null;
          const selected = date === selectedDate;
          return event ? <button key={date} type="button" onClick={() => setSelectedDate(date)}
            aria-label={`${month + 1}월 ${day}일 정모, ${status.label}`} aria-pressed={selected}
            className={`flex min-h-[60px] min-w-0 flex-col items-center justify-start rounded-xl border px-0.5 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink ${TONES[status.tone]} ${selected ? "ring-2 ring-baeruri-pink" : ""}`}>
            <span className="text-sm font-bold tabular-nums">{day}</span>
            <span className="mt-1 break-keep text-[9px] leading-3">{status.label}</span>
          </button> : <div key={date} className={`flex min-h-[60px] items-start justify-center pt-2 text-sm tabular-nums ${date === todayKey ? "font-bold text-baeruri-pink" : "text-baeruri-muted"}`}>{day}</div>;
        })}
      </div>

      {selectedEvent ? <div className="mt-4 rounded-2xl border border-baeruri-border bg-baeruri-background p-4" role="status">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <strong className="break-keep text-sm">{selectedEvent.title || `${selectedDate} 정모`}</strong>
          <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold">{selectedStatus.label}</span>
        </div>
        <p className="mt-2 text-xs text-baeruri-secondary">{selectedEvent.start || "시간 확인 중"} ~ {selectedEvent.end || "시간 확인 중"} · {selectedEvent.place || "장소 확인 중"}</p>
        <p className="mt-2 text-xs text-baeruri-secondary">참가급수: {selectedAttendance?.participant_level || "기록 없음"}</p>
        {onOpenEvent ? <button type="button" onClick={() => onOpenEvent(selectedEvent.id, "운동정보")} className="mt-3 min-h-11 w-full rounded-xl bg-baeruri-pink px-4 text-sm font-bold text-white">정모 상세 보기</button> : null}
      </div> : null}
      {!monthMeetings.length ? <p className="mt-4 text-center text-xs text-baeruri-secondary">이 달에 등록된 정모 일정이 없어요.</p> : null}
    </section>
  );
}
