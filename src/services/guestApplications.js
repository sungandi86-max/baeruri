import { supabase } from "../lib/supabase";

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
  const { data, error } = await supabase.rpc("get_guest_applications", {
    target_meeting_id: meetingId,
  });
  if (error) throw error;
  return (data || []).map(adaptGuestApplication);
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
  const { data, error } = await supabase.rpc("cancel_guest_application", {
    target_application_id: applicationId,
    target_member_id: memberId,
  });
  if (error) throw error;
  return Array.isArray(data) ? data[0] : data;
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

function adaptGuestApplication(row) {
  return {
    id: row.id,
    meeting_id: row.meeting_id,
    member_id: row.member_id,
    status: row.status,
    note: row.note,
    applied_at: row.applied_at,
    decided_at: row.decided_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
    member: {
      id: row.member_id,
      name: row.member_name,
      level: row.member_level,
      birth_date: row.member_birth_date,
      birth_year: row.member_birth_year,
      gender: row.member_gender,
      avatar_path: row.member_avatar_path,
      member_type: row.member_type,
      approval_status: row.member_approval_status,
      status: row.member_status,
    },
  };
}
