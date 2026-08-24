import { getDayName } from "../utils/date";

export const MEETING_SELECT = "id, meeting_date, title, place, start_time, end_time, court_count, capacity, status, note, meeting_type, creation_source, created_at, updated_at";

export function adaptSaturdayMeeting(row) {
  if (!row) return null;
  const meetingType = normalizeMeetingType(row.meeting_type);
  return {
    id: row.id,
    title: row.title,
    date: row.meeting_date,
    day: getDayName(row.meeting_date),
    start: normalizeTime(row.start_time),
    end: normalizeTime(row.end_time),
    place: row.place || "",
    cost: "없음",
    capacity: row.capacity,
    matchType: meetingType === "mixed" ? "혼복데이" : "여복",
    meetingType,
    creationSource: normalizeCreationSource(row.creation_source),
    memo: row.note || "",
    courtCount: row.court_count,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    supabaseMeeting: row,
  };
}

export function toSaturdayMeetingPayload(event, { creating = false } = {}) {
  const capacity = Number(event.capacity);
  const courtCount = Number(event.courtCount);
  const payload = {
    meeting_date: event.date,
    title: event.title,
    place: event.place?.trim() || null,
    start_time: event.start || null,
    end_time: event.end || null,
    capacity: Number.isInteger(capacity) && capacity > 0 ? capacity : null,
    note: event.memo?.trim() || null,
  };
  if (Number.isInteger(courtCount) && courtCount >= 1 && courtCount <= 3) payload.court_count = courtCount;
  const meetingType = normalizeMeetingType(event.meetingType || (event.matchType === "혼복데이" || event.matchType === "혼복" ? "mixed" : "regular"));
  payload.meeting_type = meetingType;
  if (event.status) payload.status = event.status;
  else if (creating) payload.status = "scheduled";
  return payload;
}

function normalizeTime(value) {
  return value ? String(value).slice(0, 5) : "";
}

function normalizeMeetingType(value) {
  return value === "mixed" ? "mixed" : "regular";
}

function normalizeCreationSource(value) {
  return value === "automatic" ? "automatic" : "manual";
}
