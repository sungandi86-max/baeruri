import { supabase } from "../lib/supabase";

export const MEMBER_DIRECTORY_SELECT = "id, auth_user_id, name, nickname, level, guest_age_group, guest_meeting_id, birth_date, birth_year, gender, avatar_path, member_type, sponsor_type, role, approval_status, status, approved_at, withdrawn_at, created_at, updated_at";

export async function fetchApprovedMembers({ managementMode = false } = {}) {
  if (!supabase) return [];
  if (!managementMode) {
    const [{ data, error }, ageGroups] = await Promise.all([
      supabase.rpc("get_member_directory"),
      supabase.rpc("get_visible_guest_age_groups"),
    ]);
    if (error) throw error;
    if (ageGroups.error) throw ageGroups.error;
    const ageById = new Map((ageGroups.data || []).map((row) => [String(row.member_id), row.age_group]));
    return (data || []).map((member) => ({
      ...member,
      guest_age_group: ageById.get(String(member.id)) || null,
    }));
  }
  const { data, error } = await supabase
    .from("members")
    .select(MEMBER_DIRECTORY_SELECT)
    .eq("approval_status", "approved")
    .order("name");
  if (error) throw error;
  return data || [];
}

export async function updateApprovedMemberType(memberId, memberType) {
  if (!supabase) throw new Error("SUPABASE_NOT_CONFIGURED");
  const { data, error } = await supabase.rpc("update_member_type", {
    target_member_id: memberId,
    target_member_type: memberType,
  });
  if (error) throw error;
  return data;
}

export async function updateApprovedMemberRole(memberId, role) {
  if (!supabase) throw new Error("SUPABASE_NOT_CONFIGURED");
  const { data, error } = await supabase.rpc("update_member_role", {
    target_member_id: memberId,
    target_role: role,
  });
  if (error) throw error;
  return data;
}

export async function transferClubLeader(memberId) {
  if (!supabase) throw new Error("SUPABASE_NOT_CONFIGURED");
  const { data, error } = await supabase.rpc("transfer_club_leader", {
    target_member_id: memberId,
  });
  if (error) throw error;
  return data;
}

export async function updateApprovedGuestAgeGroup(memberId, ageGroup) {
  if (!supabase) throw new Error("SUPABASE_NOT_CONFIGURED");
  if (!["20대", "30대", "40대"].includes(ageGroup)) throw new Error("INVALID_GUEST_AGE_GROUP");
  const { data, error } = await supabase.rpc("update_guest_age_group", {
    p_member_id: memberId,
    p_age_group: ageGroup,
  });
  if (error) throw error;
  return data;
}

export async function updateParticipantLevel(memberId, level) {
  if (!supabase) throw new Error("SUPABASE_NOT_CONFIGURED");
  if (!["S","A","B","C","D","E","F"].includes(level)) throw new Error("INVALID_LEVEL");
  const { data, error } = await supabase.rpc("update_participant_level", {
    p_member_id: memberId,
    p_level: level,
  });
  if (error) throw error;
  return data;
}
