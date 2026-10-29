import { supabase } from "../lib/supabase";

const COURT_MATCH_SELECT = `
  id, meeting_id, match_number, court_number,
  player1_member_id, player2_member_id, player3_member_id, player4_member_id,
  status, result_code, mutation_version, started_at, finished_at, created_at, updated_at,
  player1:members!court_matches_player1_member_id_fkey(id, name, level, gender),
  player2:members!court_matches_player2_member_id_fkey(id, name, level, gender),
  player3:members!court_matches_player3_member_id_fkey(id, name, level, gender),
  player4:members!court_matches_player4_member_id_fkey(id, name, level, gender)
`;

export const COURT_MATCH_STATUS = Object.freeze({
  waiting: "waiting",
  playing: "playing",
  finished: "finished",
  cancelled: "cancelled",
});

export async function fetchCourtMatches(meetingId) {
  if (!supabase || !meetingId) return [];
  const { data, error } = await supabase
    .from("court_matches")
    .select(COURT_MATCH_SELECT)
    .eq("meeting_id", meetingId)
    .order("court_number")
    .order("match_number")
    .order("created_at");
  if (error) throw error;
  return sortCourtMatches(data || []);
}

export async function fetchApprovedCourtMembers() {
  const { data, error } = await supabase
    .from("members")
    .select("id, name, level, gender")
    .eq("approval_status", "approved")
    .eq("status", "active")
    .order("name");
  if (error) throw error;
  return data || [];
}

export async function createCourtMatch({ meetingId, matchNumber, courtNumber, playerIds }) {
  return mutateCourtMatch({ operation: "create", meetingId, matchNumber, courtNumber, playerIds });
}

export async function startCourtMatch({ meetingId, matchId, expectedVersion }) {
  return mutateCourtMatch({ operation: "start", meetingId, matchId, expectedVersion });
}

export async function finishCourtMatch({ meetingId, matchId, expectedVersion, resultCode }) {
  if (!["team_a", "team_b", "no_record"].includes(resultCode)) {
    const invalid = new Error("COURT_MATCH_RESULT_REQUIRED");
    invalid.code = "22023";
    throw invalid;
  }
  return mutateCourtMatch({ operation: "finish", meetingId, matchId, expectedVersion, resultCode });
}

export async function updateCourtMatchPlayers({ meetingId, matchId, expectedVersion, playerIds }) {
  return mutateCourtMatch({ operation: "replace", meetingId, matchId, expectedVersion, playerIds });
}

export async function cancelCourtMatch({ meetingId, matchId, expectedVersion }) {
  return mutateCourtMatch({ operation: "cancel", meetingId, matchId, expectedVersion });
}

async function mutateCourtMatch({ operation, meetingId, matchId = null, expectedVersion = null, matchNumber = null, courtNumber = null, playerIds = null, resultCode = null }) {
  const payload = {
    p_operation: operation,
    p_meeting_id: meetingId,
    p_match_id: matchId,
    p_expected_version: expectedVersion,
    p_match_number: matchNumber,
    p_court_number: courtNumber,
    p_player_ids: playerIds,
  };
  if (operation === "finish") payload.p_result_code = resultCode;
  const { data, error } = await supabase.rpc("mutate_court_match", payload);
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.id) {
    const missing = new Error("Court match mutation returned no row");
    missing.code = "P0002";
    throw missing;
  }
  const { data: joined, error: fetchError } = await supabase.from("court_matches").select(COURT_MATCH_SELECT).eq("id", row.id).single();
  if (fetchError) throw fetchError;
  return joined;
}

export function getCourtMatchMutationErrorMessage(error) {
  if (error?.code === "22023" && String(error?.message || "").includes("RESULT")) {
    return "경기 결과를 다시 선택해주세요.";
  }
  const messages = {
    "40001": "다른 운영진이 먼저 변경했어요. 최신 상태를 불러왔습니다.",
    "42501": "운영진 권한을 다시 확인해주세요.",
    "23505": "이미 사용 중인 선수 또는 코트가 있어요. 최신 상태를 확인해주세요.",
    "23514": "참석 상태와 경기 구성을 다시 확인해주세요.",
    "55000": "현재 경기 상태에서는 요청을 처리할 수 없어요.",
    "22023": "경기 요청 정보를 다시 확인해주세요.",
    P0002: "경기를 찾지 못했어요. 최신 상태를 불러와주세요.",
  };
  return messages[error?.code] || "경기 변경을 저장하지 못했어요. 잠시 후 다시 시도해주세요.";
}

export function subscribeToCourtMatches({ meetingId, onChange, onStatus }) {
  if (!supabase || !meetingId) return null;
  return supabase
    .channel(`court-matches:${meetingId}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "court_matches", filter: `meeting_id=eq.${meetingId}` }, onChange)
    .subscribe(onStatus);
}

export function subscribeToCourtMatchHistory({ channelKey, onChange, onStatus }) {
  if (!supabase) return null;
  return supabase
    .channel(`court-match-history:${channelKey || "all"}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "court_matches" }, onChange)
    .subscribe(onStatus);
}

export function removeCourtMatchesChannel(channel) {
  if (!supabase || !channel) return Promise.resolve();
  return supabase.removeChannel(channel);
}

export function sortCourtMatches(matches) {
  return [...matches].sort((a, b) => Number(a.court_number) - Number(b.court_number) || Number(a.match_number) - Number(b.match_number) || String(a.created_at).localeCompare(String(b.created_at)));
}
