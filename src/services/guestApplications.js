import { supabase } from "../lib/supabase";

export const GUEST_APPLICATION_LABELS = Object.freeze({
  pending: "신청 확인 중",
  waiting: "대기",
  selected: "선정·입금대기",
  approved: "참가확정",
  attended: "참석완료",
  rejected: "미선정",
  cancelled: "취소",
});

export function getGuestApplicationLabel(application) {
  const status = typeof application === "string" ? application : application?.status;
  if (status === "selected" && application?.confirmed_at) return "입금완료/참석확정";
  return GUEST_APPLICATION_LABELS[status] || status || "상태 확인 중";
}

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
  const { data, error } = await supabase.rpc("submit_guest_waitlist_application", {
    target_meeting_id: meetingId,
    application_note: note.trim() || null,
  });
  if (error) throw error;
  return Array.isArray(data) ? data[0] : data;
}

export async function finalizeGuestSelection({ meetingId, applicationIds }) {
  const { data, error } = await supabase.rpc("finalize_guest_selection", {
    target_meeting_id: meetingId,
    selected_application_ids: applicationIds,
  });
  if (error) throw error;
  return data;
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
  if (!["waiting", "rejected"].includes(status)) {
    throw new Error("guest selection must use the batch selection flow");
  }
  const { data, error } = await supabase.rpc("set_guest_application_status", {
    target_application_id: applicationId,
    target_status: status,
  });
  if (error) throw error;
  return data;
}

export async function decideSharedGuestApplication({ applicationId, action, expectedVersion }) {
  if (!["approve", "reject", "revoke"].includes(action)) throw new Error("invalid shared guest decision");
  const { data, error } = await supabase.rpc("decide_meeting_guest_invite_application", {
    p_application_id: applicationId,
    p_action: action,
    p_expected_version: expectedVersion,
  });
  if (error) throw error;
  return Array.isArray(data) ? data[0] : data;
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
    application_source: row.application_source || "legacy",
    request_version: Number(row.request_version || 1),
    confirmation_basis: row.confirmation_basis || null,
    last_decision_action: row.last_decision_action || null,
    last_decision_at: row.last_decision_at || null,
    note: row.note,
    applied_at: row.applied_at,
    decided_at: row.decided_at,
    selected_at: row.selected_at,
    confirmed_at: row.confirmed_at,
    attended_at: row.attended_at,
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

export async function registerManualMeetingGuest({ meetingId, name, gender, level, ageGroup }) {
  const { data, error } = await supabase.rpc("register_manual_meeting_guest", {
    p_meeting_id: meetingId, p_name: name.trim(), p_gender: gender,
    p_level: level, p_age_group: ageGroup,
  });
  if (error) throw error;
  return data;
}

export async function restoreCancelledMeetingGuest({ applicationId, expectedVersion }) {
  const { data, error } = await supabase.rpc("restore_cancelled_meeting_guest", {
    p_application_id: applicationId, p_expected_version: expectedVersion,
  });
  if (error) throw error;
  return data;
}

export async function cancelManualMeetingGuest({ applicationId, expectedVersion }) {
  const { data, error } = await supabase.rpc("cancel_manual_meeting_guest", {
    p_application_id: applicationId, p_expected_version: expectedVersion,
  });
  if (error) throw error;
  return data;
}
