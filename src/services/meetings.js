import { supabase } from "../lib/supabase";
import { MEETING_SELECT, adaptSaturdayMeeting, toSaturdayMeetingPayload } from "../lib/meetingAdapter";

let saturdayMeetingsChannelSequence = 0;

export async function fetchSaturdayMeetings({ includeCancelled = false } = {}) {
  const client = requireSupabase();
  let query = client
    .from("saturday_meetings")
    .select(MEETING_SELECT)
    .order("meeting_date", { ascending: true });
  if (!includeCancelled) query = query.neq("status", "cancelled");
  const { data, error } = await query;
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

export async function updateSaturdayMeetingType(meetingId, meetingType) {
  const client = requireSupabase();
  const { data, error } = await client
    .from("saturday_meetings")
    .update({ meeting_type: meetingType === "mixed" ? "mixed" : "regular" })
    .eq("id", meetingId)
    .select(MEETING_SELECT)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("MEETING_NOT_UPDATED");
  return adaptSaturdayMeeting(data);
}

export async function archiveSaturdayMeeting(meetingId) {
  return cancelSaturdayMeeting(meetingId);
}

export async function cancelSaturdayMeeting(meetingId) {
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

export async function restoreSaturdayMeeting(meetingId) {
  const client = requireSupabase();
  const { data, error } = await client
    .from("saturday_meetings")
    .update({ status: "scheduled" })
    .eq("id", meetingId)
    .select(MEETING_SELECT)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("MEETING_NOT_RESTORED");
  return adaptSaturdayMeeting(data);
}

export function subscribeToSaturdayMeetings({ onChange, onStatus }) {
  if (!supabase) return null;
  saturdayMeetingsChannelSequence += 1;
  const channel = supabase.channel(`saturday-meetings:${saturdayMeetingsChannelSequence}`);
  channel.on("postgres_changes", { event: "*", schema: "public", table: "saturday_meetings" }, onChange);
  return channel.subscribe(onStatus);
}

export function removeSaturdayMeetingsChannel(channel) {
  if (!supabase || !channel) return Promise.resolve();
  return supabase.removeChannel(channel);
}

export function getMeetingMutationErrorMessage(error) {
  const activeCourtMessage = String(error?.message || "").match(/\d+번 코트 경기를 종료한 뒤 코트 수를 줄여주세요\./)?.[0];
  const message = String(error?.message || "");
  if (error?.code === "23505" || message.includes("duplicate key") || message.includes("saturday_meetings_meeting_date_active_uidx")) {
    return "같은 날짜에 이미 열린 정모가 있어요. 기존 정모를 확인한 뒤 다시 열어주세요.";
  }
  return activeCourtMessage || "정모 일정을 저장하지 못했어요. 권한과 연결 상태를 확인해주세요.";
}

function requireSupabase() {
  if (!supabase) throw new Error("SUPABASE_NOT_CONFIGURED");
  return supabase;
}
