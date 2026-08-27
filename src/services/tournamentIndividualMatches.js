import { supabase } from "../lib/supabase";
import { getTournamentErrorMessage } from "./tournaments";

const INDIVIDUAL_MATCH_SELECT = "id, tournament_id, match_number, player_a1_entry_id, player_a2_entry_id, player_b1_entry_id, player_b2_entry_id, court_number, team_a_score, team_b_score, status, started_at, finished_at, created_at, updated_at";

export async function fetchTournamentIndividualMatches(tournamentId) {
  const { data, error } = await supabase
    .from("tournament_individual_matches")
    .select(INDIVIDUAL_MATCH_SELECT)
    .eq("tournament_id", tournamentId)
    .order("match_number")
    .order("created_at");
  if (error) throw error;
  return data || [];
}

export async function replaceTournamentIndividualMatches(tournamentId, matches) {
  if (!Array.isArray(matches) || matches.length === 0) throw new Error("empty match payload");
  const { data, error } = await supabase.rpc("replace_tournament_individual_matches", {
    target_tournament_id: tournamentId,
    matches,
  });
  if (error) throw error;
  return data || [];
}

export async function setTournamentIndividualMatchState(matchId, status, scoreA = null, scoreB = null) {
  const { data, error } = await supabase.rpc("set_tournament_individual_match_state", {
    target_match_id: matchId,
    target_status: status,
    score_a: scoreA,
    score_b: scoreB,
  });
  if (error) throw error;
  return Array.isArray(data) ? data[0] : data;
}

export function getTournamentIndividualMatchErrorMessage(error) {
  const message = String(error?.message || "");
  if (message.includes("individual points tournament")) return "개인 점수전 대회에서만 사용할 수 있어요.";
  if (message.includes("duplicate player")) return "한 경기에는 서로 다른 참가자 네 명이 필요해요.";
  if (message.includes("not available")) return "취소 또는 거절된 참가자는 경기에 배정할 수 없어요.";
  return getTournamentErrorMessage(error);
}
