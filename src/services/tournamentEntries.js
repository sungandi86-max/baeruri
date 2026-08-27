import { supabase } from "../lib/supabase";

const ENTRY_SELECT = "id, tournament_id, name, level, phone, note, status, team_id, created_at, updated_at";

export async function submitTournamentEntry(tournamentId, values) {
  const { data, error } = await supabase.rpc("submit_tournament_entry", {
    target_tournament_id: tournamentId,
    participant_name: values.name,
    participant_level: values.level || null,
    participant_phone: values.phone || null,
    participant_note: values.note || null,
  });
  if (error) throw error;
  return Array.isArray(data) ? data[0] : data;
}

export async function fetchTournamentEntries(tournamentId) {
  const { data, error } = await supabase
    .from("tournament_entries")
    .select(ENTRY_SELECT)
    .eq("tournament_id", tournamentId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data || [];
}

export async function pairTournamentEntries(tournamentId, entryIds, values) {
  const { data, error } = await supabase.rpc("pair_tournament_entries", {
    target_tournament_id: tournamentId,
    entry_a_id: entryIds[0],
    entry_b_id: entryIds[1],
    target_team_name: values.teamName,
    target_level: values.level || null,
    target_note: values.note || null,
  });
  if (error) throw error;
  return data;
}

export async function unpairTournamentTeam(teamId) {
  const { error } = await supabase.rpc("unpair_tournament_team", { target_team_id: teamId });
  if (error) throw error;
}

export async function setTournamentEntryStatus(entryId, status) {
  const { data, error } = await supabase.rpc("set_tournament_entry_status", {
    target_entry_id: entryId,
    target_status: status,
  });
  if (error) throw error;
  return data;
}

export function getTournamentEntryErrorMessage(error) {
  const message = String(error?.message || "");
  if (error?.code === "23505" || message.includes("already exists for this phone")) return "이미 신청했거나 신청 정보를 처리할 수 없어요.";
  if (error?.code === "P0002" || message.includes("tournament not found")) return "존재하지 않는 대회예요.";
  if (message.includes("entry is not open")) return "현재 참가 신청 기간이 아니에요.";
  if (message.includes("participant name is required")) return "이름을 입력해주세요.";
  if (message.includes("two different entries")) return "서로 다른 참가자 두 명을 선택해주세요.";
  if (message.includes("entries must be pending")) return "대기 상태인 참가자만 팀으로 만들 수 있어요.";
  if (message.includes("team cannot be unpaired")) return "경기표가 이미 생성된 팀은 매칭을 해제할 수 없습니다.";
  if (message.includes("paired entry must be unpaired")) return "팀 배정 완료 참가자는 먼저 파트너 매칭을 해제해주세요.";
  if (error?.code === "42501" || message.includes("operator permission")) return "실제 운영진 권한이 필요한 작업이에요.";
  return "참가 신청 정보를 처리하지 못했어요. 잠시 후 다시 시도해주세요.";
}

export function buildTournamentApplicationUrl(tournament) {
  const url = new URL(`/tournament/${tournament.id}/apply`, window.location.origin);
  url.searchParams.set("name", tournament.name || "TEAM BAERURI 자체대회");
  if (tournament.held_on) url.searchParams.set("date", tournament.held_on);
  if (tournament.event_type) url.searchParams.set("event", tournament.event_type);
  if (tournament.status) url.searchParams.set("status", tournament.status);
  return url.toString();
}
