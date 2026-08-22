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

function requireSupabase() {
  if (!supabase) throw new Error("SUPABASE_NOT_CONFIGURED");
  return supabase;
}
