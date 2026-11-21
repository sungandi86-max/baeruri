import { supabase } from "../lib/supabase";

export async function fetchCourtManualPlans(meetingId) {
  if (!supabase || !meetingId) return [];
  const { data, error } = await supabase.rpc("get_court_manual_plans", { target_meeting_id: meetingId });
  if (error) throw error;
  return Array.isArray(data) ? data : [];
}

export async function manageCourtManualPlan({ operation, meetingId, players = null, planId = null, courtNumber = null }) {
  if (!supabase) throw new Error("SUPABASE_NOT_CONFIGURED");
  const { data, error } = await supabase.rpc("manage_court_manual_plan", {
    p_operation: operation, p_meeting_id: meetingId,
    p_players: players, p_plan_id: planId, p_court_number: courtNumber,
  });
  if (error) throw error;
  return data;
}

export async function reorderCourtManualPlans(meetingId, planIds) {
  if (!supabase) throw new Error("SUPABASE_NOT_CONFIGURED");
  const { error } = await supabase.rpc("reorder_court_manual_plans", { p_meeting_id: meetingId, p_plan_ids: planIds });
  if (error) throw error;
}
