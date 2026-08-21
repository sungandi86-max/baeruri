import { supabase } from "../lib/supabase";

const APPLICATION_SELECT = `
  id, meeting_id, member_id, status, note, applied_at, decided_at, created_at, updated_at,
  member:members!guest_applications_member_id_fkey(id, name, level, birth_year, avatar_path, member_type, approval_status, status)
`;

export const GUEST_APPLICATION_LABELS = Object.freeze({
  pending: "신청 확인 중",
  waiting: "대기",
  approved: "참가 확정",
  rejected: "승인되지 않음",
  cancelled: "신청 취소",
});

export async function resolveSupabaseMeeting(event) {
  if (!supabase || !event) return null;
  let query = supabase
    .from("saturday_meetings")
    .select("id, meeting_date, title, place, start_time, end_time, capacity, status")
    .limit(1);
  query = isUuid(event.id) ? query.eq("id", event.id) : query.eq("meeting_date", event.date);
  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  return data || null;
}

export async function fetchGuestApplications(meetingId) {
  if (!supabase || !meetingId) return [];
  const { data, error } = await supabase
    .from("guest_applications")
    .select(APPLICATION_SELECT)
    .eq("meeting_id", meetingId)
    .order("applied_at", { ascending: true });
  if (error) throw error;
  return data || [];
}

export async function submitGuestApplication({ meetingId, note = "" }) {
  const { data, error } = await supabase.rpc("submit_guest_application", {
    target_meeting_id: meetingId,
    application_note: note.trim() || null,
  });
  if (error) throw error;
  return Array.isArray(data) ? data[0] : data;
}

export async function cancelGuestApplication({ applicationId, memberId }) {
  const { data, error } = await supabase
    .from("guest_applications")
    .update({ status: "cancelled" })
    .eq("id", applicationId)
    .eq("member_id", memberId)
    .in("status", ["pending", "waiting"])
    .select(APPLICATION_SELECT)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("APPLICATION_NOT_CANCELLABLE");
  return data;
}

export async function setGuestApplicationStatus(applicationId, status) {
  const { data, error } = await supabase.rpc("set_guest_application_status", {
    target_application_id: applicationId,
    target_status: status,
  });
  if (error) throw error;
  return data;
}

export function isDuplicateApplicationError(error) {
  return error?.code === "23505" || String(error?.message || "").includes("application already exists");
}

function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || ""));
}
