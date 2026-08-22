import { supabase } from "../lib/supabase";

const COURT_MATCH_SELECT = `
  id, meeting_id, match_number, court_number,
  player1_member_id, player2_member_id, player3_member_id, player4_member_id,
  status, started_at, finished_at, created_at, updated_at,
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

export async function createCourtMatch({ meetingId, matchNumber, courtNumber, playerIds, status = COURT_MATCH_STATUS.playing }) {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("court_matches")
    .insert({
      meeting_id: meetingId,
      match_number: matchNumber,
      court_number: courtNumber,
      player1_member_id: playerIds[0],
      player2_member_id: playerIds[1],
      player3_member_id: playerIds[2],
      player4_member_id: playerIds[3],
      status,
      started_at: status === COURT_MATCH_STATUS.playing ? now : null,
      finished_at: null,
    })
    .select(COURT_MATCH_SELECT)
    .single();
  if (error) throw error;
  return data;
}

export async function startCourtMatch(matchId) {
  const { data, error } = await supabase
    .from("court_matches")
    .update({ status: COURT_MATCH_STATUS.playing, started_at: new Date().toISOString(), finished_at: null })
    .eq("id", matchId)
    .eq("status", COURT_MATCH_STATUS.waiting)
    .select(COURT_MATCH_SELECT)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

export async function finishCourtMatch(matchId) {
  const { data, error } = await supabase
    .from("court_matches")
    .update({ status: COURT_MATCH_STATUS.finished, finished_at: new Date().toISOString() })
    .eq("id", matchId)
    .eq("status", COURT_MATCH_STATUS.playing)
    .select(COURT_MATCH_SELECT)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

export async function updateCourtMatchPlayers(matchId, expectedPlayerIds, playerIds) {
  let query = supabase
    .from("court_matches")
    .update({
      player1_member_id: playerIds[0],
      player2_member_id: playerIds[1],
      player3_member_id: playerIds[2],
      player4_member_id: playerIds[3],
    })
    .eq("id", matchId)
    .eq("status", COURT_MATCH_STATUS.playing);
  expectedPlayerIds.forEach((playerId, index) => {
    query = query.eq(`player${index + 1}_member_id`, playerId);
  });
  const { data, error } = await query.select(COURT_MATCH_SELECT).maybeSingle();
  if (error) throw error;
  return data || null;
}

export function subscribeToCourtMatches({ meetingId, onChange, onStatus }) {
  if (!supabase || !meetingId) return null;
  return supabase
    .channel(`court-matches:${meetingId}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "court_matches", filter: `meeting_id=eq.${meetingId}` }, onChange)
    .subscribe(onStatus);
}

export function removeCourtMatchesChannel(channel) {
  if (!supabase || !channel) return Promise.resolve();
  return supabase.removeChannel(channel);
}

export function sortCourtMatches(matches) {
  return [...matches].sort((a, b) => Number(a.court_number) - Number(b.court_number) || Number(a.match_number) - Number(b.match_number) || String(a.created_at).localeCompare(String(b.created_at)));
}
