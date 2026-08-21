import { supabase } from "../lib/supabase";
import { getDayName } from "../utils/date";

export const MEETING_SELECT = "id, meeting_date, title, place, start_time, end_time, court_count, capacity, status, note, created_at, updated_at";

export async function fetchSaturdayMeetings() {
  const client = requireSupabase();
  const { data, error } = await client
    .from("saturday_meetings")
    .select(MEETING_SELECT)
    .order("meeting_date", { ascending: true });
  if (error) throw error;
  return (data || []).map(adaptSaturdayMeeting);
}

export async function createSaturdayMeeting(event) {
  const client = requireSupabase();
  const { data, error } = await client
    .from("saturday_meetings")
    .insert(toSaturdayMeetingPayload(event, { creating: true }))
    .select(MEETING_SELECT)
    .single();
  if (error) throw error;
  return adaptSaturdayMeeting(data);
}

export async function updateSaturdayMeeting(meetingId, event) {
  const client = requireSupabase();
  const { data, error } = await client
    .from("saturday_meetings")
    .update(toSaturdayMeetingPayload(event))
    .eq("id", meetingId)
    .select(MEETING_SELECT)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("MEETING_NOT_UPDATED");
  return adaptSaturdayMeeting(data);
}

export async function deleteSaturdayMeeting(meetingId) {
  const client = requireSupabase();
  const { data, error } = await client
    .from("saturday_meetings")
    .delete()
    .eq("id", meetingId)
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("MEETING_NOT_DELETED");
  return data.id;
}

export function adaptSaturdayMeeting(row) {
  if (!row) return null;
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
    matchType: "여복",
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
  if (Number.isInteger(courtCount) && courtCount > 0) payload.court_count = courtCount;
  if (event.status) payload.status = event.status;
  else if (creating) payload.status = "scheduled";
  return payload;
}

function requireSupabase() {
  if (!supabase) throw new Error("SUPABASE_NOT_CONFIGURED");
  return supabase;
}

function normalizeTime(value) {
  return value ? String(value).slice(0, 5) : "";
}
