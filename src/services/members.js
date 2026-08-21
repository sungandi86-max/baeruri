import { supabase } from "../lib/supabase";

export const MEMBER_DIRECTORY_SELECT = "id, auth_user_id, name, nickname, level, birth_year, avatar_path, member_type, sponsor_type, role, approval_status, status, approved_at, withdrawn_at, created_at, updated_at";

export async function fetchApprovedMembers() {
  if (!supabase) return [];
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
