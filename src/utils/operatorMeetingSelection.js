const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

function text(value) {
  return String(value ?? "").trim();
}

export function isOperatorMeetingSelectable(meeting) {
  if (!meeting || meeting.active === false || meeting.deleted === true || meeting.deleted_at || meeting.deletedAt) return false;
  return !["cancelled", "canceled", "deleted", "취소", "삭제"].includes(text(meeting.status).toLowerCase());
}

export function getOperatorMeetingTimes(meeting) {
  const date = text(meeting?.date || meeting?.meeting_date);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { startMs: Number.NaN, endMs: Number.NaN };
  const start = /^\d{2}:\d{2}/.test(text(meeting.start || meeting.start_time)) ? text(meeting.start || meeting.start_time).slice(0, 5) : "00:00";
  const end = /^\d{2}:\d{2}/.test(text(meeting.end || meeting.end_time)) ? text(meeting.end || meeting.end_time).slice(0, 5) : "23:59";
  const startMs = Date.parse(`${date}T${start}:00+09:00`);
  let endMs = Date.parse(`${date}T${end}:00+09:00`);
  if (endMs < startMs) endMs += 24 * 60 * 60 * 1000;
  return { startMs, endMs };
}

export function getKstDateKey(now = new Date()) {
  return new Date(now.getTime() + KST_OFFSET_MS).toISOString().slice(0, 10);
}

export function partitionOperatorMeetings(meetings, now = new Date()) {
  const nowMs = now.getTime();
  const today = getKstDateKey(now);
  const rows = (meetings || []).filter(isOperatorMeetingSelectable).map((meeting, index) => ({
    meeting,
    index,
    date: text(meeting.date || meeting.meeting_date),
    ...getOperatorMeetingTimes(meeting),
  })).filter((row) => Number.isFinite(row.startMs));
  const ascending = (a, b) => a.startMs - b.startMs || text(a.meeting.id).localeCompare(text(b.meeting.id)) || a.index - b.index;
  const descending = (a, b) => b.startMs - a.startMs || text(a.meeting.id).localeCompare(text(b.meeting.id)) || a.index - b.index;
  return {
    currentToday: rows.filter((row) => row.date === today && row.startMs <= nowMs && nowMs <= row.endMs).sort(ascending).map((row) => row.meeting),
    remainingToday: rows.filter((row) => row.date === today && row.startMs > nowMs).sort(ascending).map((row) => row.meeting),
    upcoming: rows.filter((row) => row.date > today).sort(ascending).map((row) => row.meeting),
    past: rows.filter((row) => row.date < today || (row.date === today && row.endMs < nowMs)).sort(descending).map((row) => row.meeting),
  };
}

export function resolveOperatorMeetingId(meetings, explicitId, now = new Date()) {
  const selectable = (meetings || []).filter(isOperatorMeetingSelectable);
  const explicit = selectable.find((meeting) => text(meeting.id) === text(explicitId));
  if (explicit) return explicit.id;
  const groups = partitionOperatorMeetings(selectable, now);
  return groups.currentToday[0]?.id ?? groups.remainingToday[0]?.id ?? groups.upcoming[0]?.id ?? groups.past[0]?.id ?? "";
}

export function isPastOperatorMeeting(meeting, now = new Date()) {
  const { endMs } = getOperatorMeetingTimes(meeting);
  return Number.isFinite(endMs) && endMs < now.getTime();
}
