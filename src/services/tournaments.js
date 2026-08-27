import { supabase } from "../lib/supabase";

const TOURNAMENT_SELECT = "id, name, event_type, format, competition_type, individual_win_points, individual_loss_points, court_count, game_point, group_count, status, held_on, note, created_at, updated_at";
const TEAM_SELECT = "id, tournament_id, team_name, player1, player2, level, note, group_code, seed, created_at, updated_at";
const MATCH_SELECT = "id, tournament_id, group_code, match_number, team_a_id, team_b_id, court_number, team_a_score, team_b_score, winner_team_id, status, started_at, finished_at, created_at, updated_at, stage, round_number, bracket_position";

export const TOURNAMENT_STATUS = Object.freeze({ draft: "draft", open: "open", running: "running", finished: "finished", cancelled: "cancelled" });
export const TOURNAMENT_MATCH_STATUS = Object.freeze({ waiting: "waiting", playing: "playing", finished: "finished", cancelled: "cancelled" });

export async function fetchTournaments() {
  const { data, error } = await supabase.from("tournaments").select(TOURNAMENT_SELECT).order("held_on", { ascending: false, nullsFirst: false }).order("created_at", { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function fetchTournament(tournamentId) {
  const { data, error } = await supabase.from("tournaments").select(TOURNAMENT_SELECT).eq("id", tournamentId).maybeSingle();
  if (error) throw error;
  return data || null;
}

export async function createTournament(values) {
  const { data, error } = await supabase.from("tournaments").insert(values).select(TOURNAMENT_SELECT).single();
  if (error) throw error;
  return data;
}

export async function updateTournament(tournamentId, values) {
  const { data, error } = await supabase.from("tournaments").update(values).eq("id", tournamentId).select(TOURNAMENT_SELECT).single();
  if (error) throw error;
  return data;
}

export async function deleteTournament(tournamentId) {
  const { error } = await supabase.from("tournaments").delete().eq("id", tournamentId);
  if (error) throw error;
}

export async function fetchTournamentTeams(tournamentId) {
  const { data, error } = await supabase.from("tournament_teams").select(TEAM_SELECT).eq("tournament_id", tournamentId).order("seed", { ascending: true, nullsFirst: false }).order("created_at");
  if (error) throw error;
  return data || [];
}

export async function createTournamentTeam(values) {
  const { data, error } = await supabase.from("tournament_teams").insert(values).select(TEAM_SELECT).single();
  if (error) throw error;
  return data;
}

export async function updateTournamentTeam(teamId, values) {
  const { data, error } = await supabase.from("tournament_teams").update(values).eq("id", teamId).select(TEAM_SELECT).single();
  if (error) throw error;
  return data;
}

export async function deleteTournamentTeam(teamId) {
  const { error } = await supabase.from("tournament_teams").delete().eq("id", teamId);
  if (error) throw error;
}

export async function fetchTournamentMatches(tournamentId) {
  const { data, error } = await supabase.from("tournament_matches").select(MATCH_SELECT).eq("tournament_id", tournamentId).order("match_number").order("created_at");
  if (error) throw error;
  return data || [];
}

export async function replaceTournamentGroupMatches(tournamentId, matches) {
  assertMatchPayload(matches);
  const { data, error } = await supabase.rpc("replace_tournament_group_matches", { target_tournament_id: tournamentId, matches });
  if (error) throw error;
  return data || [];
}

export async function replaceTournamentKnockoutMatches(tournamentId, matches) {
  assertMatchPayload(matches);
  const { data, error } = await supabase.rpc("replace_tournament_knockout_matches", { target_tournament_id: tournamentId, matches });
  if (error) throw error;
  return data || [];
}

export async function setTournamentMatchState(matchId, status, scoreA = null, scoreB = null) {
  const { data, error } = await supabase.rpc("set_tournament_match_state", { target_match_id: matchId, target_status: status, score_a: scoreA, score_b: scoreB });
  if (error) throw error;
  return Array.isArray(data) ? data[0] : data;
}

export function getTournamentErrorMessage(error) {
  const message = String(error?.message || "");
  if (error?.code === "23505" && message.includes("playing_per_court")) return "이 코트에서 이미 진행 중인 경기가 있습니다.";
  if (error?.code === "23505") return "같은 이름 또는 경기 위치가 이미 등록되어 있어요.";
  if (error?.code === "42501") return "현재 계정에는 이 작업 권한이 없습니다.";
  if (message.includes("already started or finished")) return "진행 또는 종료된 경기가 있어 경기표를 다시 만들 수 없어요.";
  if (message.includes("draw score")) return "동점은 입력할 수 없어요. 승패가 결정된 점수를 입력해주세요.";
  if (message.includes("valid scores")) return "0 이상의 올바른 점수를 입력해주세요.";
  if (message.includes("valid court")) return "사용 가능한 코트를 먼저 배정해주세요.";
  if (message.includes("empty match payload")) return "생성할 경기 대진을 먼저 준비해주세요.";
  if (message.includes("only waiting")) return "대기 중인 경기만 시작할 수 있어요.";
  if (message.includes("must be playing")) return "진행 중인 경기만 종료할 수 있어요.";
  if (message.includes("operator permission")) return "운영진만 자체대회를 변경할 수 있어요.";
  return "자체대회 정보를 처리하지 못했어요. 잠시 후 다시 시도해주세요.";
}

function assertMatchPayload(matches) {
  if (!Array.isArray(matches) || matches.length === 0) throw new Error("empty match payload");
}
