import { supabase } from "../lib/supabase";
import { MEETING_SELECT, adaptSaturdayMeeting, toSaturdayMeetingPayload } from "../lib/meetingAdapter";

export async function fetchSaturdayMeetings() {
  const client = requireSupabase();
  const { data, error } = await client
    .from("saturday_meetings")
    .select(MEETING_SELECT)
    .neq("status", "cancelled")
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

export async function updateSaturdayMeetingCourtCount(meetingId, courtCount) {
  const client = requireSupabase();
  const { data, error } = await client
    .from("saturday_meetings")
    .update({ court_count: courtCount })
    .eq("id", meetingId)
    .select(MEETING_SELECT)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("MEETING_NOT_UPDATED");
  return adaptSaturdayMeeting(data);
}

export async function archiveSaturdayMeeting(meetingId) {
  const client = requireSupabase();
  const { data, error } = await client
    .from("saturday_meetings")
    .update({ status: "cancelled" })
    .eq("id", meetingId)
    .select("id, status")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("MEETING_NOT_ARCHIVED");
  return data.id;
}

export function subscribeToSaturdayMeetings({ onChange, onStatus }) {
  if (!supabase) return null;
  return supabase
    .channel("saturday-meetings")
    .on("postgres_changes", { event: "*", schema: "public", table: "saturday_meetings" }, onChange)
    .subscribe(onStatus);
}

export function removeSaturdayMeetingsChannel(channel) {
  if (!supabase || !channel) return Promise.resolve();
  return supabase.removeChannel(channel);
}

export function getMeetingMutationErrorMessage(error) {
  const activeCourtMessage = String(error?.message || "").match(/\d+번 코트 경기를 종료한 뒤 코트 수를 줄여주세요\./)?.[0];
  return activeCourtMessage || "정모 일정을 저장하지 못했어요. 권한과 연결 상태를 확인해주세요.";
}

function requireSupabase() {
  if (!supabase) throw new Error("SUPABASE_NOT_CONFIGURED");
  return supabase;
}
