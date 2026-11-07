import { supabase } from "../lib/supabase";

export async function fetchMeetingAttendance(meetingIds) {
  if (!supabase || !meetingIds.length) return [];
  const { data, error } = await supabase.rpc("get_meeting_attendance", {
    target_meeting_ids: meetingIds,
  });
  if (error) throw error;
  return data || [];
}

export async function submitMemberAttendance({ meetingId, attendanceType, absenceReason = null }) {
  if (!supabase) throw new Error("SUPABASE_NOT_CONFIGURED");
  const { data, error } = await supabase.rpc("submit_member_attendance", {
    target_meeting_id: meetingId,
    target_attendance_type: attendanceType,
    target_absence_reason: absenceReason,
  });
  if (error) throw error;
  return Array.isArray(data) ? data[0] : data;
}

export async function manageMemberAttendance({ meetingId, memberId, attendanceType, checkedIn = false }) {
  if (!supabase) throw new Error("SUPABASE_NOT_CONFIGURED");
  const { data, error } = await supabase.rpc("manage_member_attendance", {
    target_meeting_id: meetingId,
    target_member_id: memberId,
    target_attendance_type: attendanceType,
    target_checked_in: checkedIn,
  });
  if (error) throw error;
  return Array.isArray(data) ? data[0] : data;
}

export async function undoMemberCheckIn({ meetingId, memberId }) {
  if (!supabase) throw new Error("SUPABASE_NOT_CONFIGURED");
  const { data, error } = await supabase.rpc("undo_member_checkin", {
    target_meeting_id: meetingId,
    target_member_id: memberId,
  });
  if (error) throw error;
  return Array.isArray(data) ? data[0] : data;
}
