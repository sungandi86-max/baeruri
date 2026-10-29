import { getMemberDisplayName } from "../../utils/identity.js";
import { getCourtMatchResultLabel } from "../../services/courtMatchHistoryModel.js";

const PLAYER_SLOTS = [1, 2, 3, 4];
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function resolveMemberExerciseRows({ member, events = [], members = [], gameResults = [], courtMatches = [], remote = { source: "legacy", matches: [] } }) {
  const effectiveCourtMatches = remote.source === "server" ? remote.matches : remote.source === "legacy" ? courtMatches : [];
  const effectiveGameResults = remote.source === "server" ? [] : remote.source === "legacy" ? gameResults : [];
  return buildMemberExerciseRows({ member, events, members, gameResults: effectiveGameResults, courtMatches: effectiveCourtMatches });
}

export function buildMemberExerciseRows({ member, events = [], members = [], gameResults = [], courtMatches = [] }) {
  const memberId = String(member?.supabaseMember?.id || member?.id || "");
  const memberNames = new Set([member?.name, member?.nick].map((value) => String(value || "").trim()).filter(Boolean));
  const eventById = new Map(events.map((event) => [String(event.id), event]));
  const memberById = buildMemberDirectory(members);

  const legacyRows = gameResults
    .filter((game) => [...(game.a || []), ...(game.b || [])].some((player) => String(player) === memberId || memberNames.has(String(player).trim())))
    .map((game) => {
      const event = eventById.get(String(game.eventId || game.meetingId || ""));
      const teamA = formatLegacyPlayers(game.a, memberById);
      const teamB = formatLegacyPlayers(game.b, memberById);
      const inTeamA = (game.a || []).some((player) => String(player) === memberId || memberNames.has(String(player).trim()));
      const outcome = resolveMemberOutcome({ resultCode: legacyResultCode(game.winner), inTeamA, inTeamB: !inTeamA });
      return {
        id: `legacy-${game.id}`,
        title: event?.title || "정모 경기",
        date: event?.date || game.date || "",
        court: game.court || "코트",
        status: "종료",
        summary: `A팀 ${teamA} vs B팀 ${teamB}`,
        result: game.winner || "",
        outcome,
        endedAt: game.endedAt || "",
      };
    });

  const remoteRows = courtMatches
    .filter((match) => match.status !== "cancelled")
    .filter((match) => PLAYER_SLOTS.some((index) => String(match[`player${index}_member_id`]) === memberId))
    .map((match) => {
      const event = eventById.get(String(match.meeting_id || match.meetingId || ""));
      const playerNames = PLAYER_SLOTS.map((index) => resolveMatchPlayerName(match, index, memberById));
      const inTeamA = [1, 2].some((index) => String(match[`player${index}_member_id`]) === memberId);
      const inTeamB = [3, 4].some((index) => String(match[`player${index}_member_id`]) === memberId);
      return {
        id: `remote-${match.id}`,
        title: event?.title || "정모 경기",
        date: event?.date || "",
        court: `${match.court_number || "-"}코트`,
        status: match.status || "",
        summary: `${playerNames[0]} + ${playerNames[1]} vs ${playerNames[2]} + ${playerNames[3]}`,
        result: match.status === "finished" ? getCourtMatchResultLabel(match.result_code) : match.status === "playing" ? "진행중" : "대기",
        outcome: match.status === "finished" ? resolveMemberOutcome({ resultCode: match.result_code, inTeamA, inTeamB }) : "",
        endedAt: match.finished_at || match.started_at || match.created_at || "",
      };
    });

  return [...remoteRows, ...legacyRows].sort((a, b) => String(b.endedAt || b.date).localeCompare(String(a.endedAt || a.date)));
}

function legacyResultCode(winner) {
  if (winner === "A팀 승") return "team_a";
  if (winner === "B팀 승") return "team_b";
  if (winner === "무기록") return "no_record";
  return null;
}

function resolveMemberOutcome({ resultCode, inTeamA, inTeamB }) {
  if (resultCode === "team_a") return inTeamA ? "win" : inTeamB ? "loss" : "";
  if (resultCode === "team_b") return inTeamB ? "win" : inTeamA ? "loss" : "";
  return inTeamA || inTeamB ? "no_record" : "";
}

function buildMemberDirectory(members) {
  const entries = [];
  (members || []).forEach((member) => {
    [member?.id, member?.supabaseMember?.id].forEach((id) => {
      const key = String(id || "").trim();
      if (key) entries.push([key, member]);
    });
  });
  return new Map(entries);
}

function formatLegacyPlayers(players, memberById) {
  return (players || []).map((player) => resolvePlayerValue(player, memberById)).join(" + ");
}

function resolveMatchPlayerName(match, index, memberById) {
  const playerId = String(match?.[`player${index}_member_id`] || "").trim();
  const joinedName = getMemberDisplayName(match?.[`player${index}`], { fallback: "" });
  return resolvePlayerValue(playerId, memberById, joinedName);
}

function resolvePlayerValue(player, memberById, joinedName = "") {
  const playerId = String(player || "").trim();
  const directoryMember = memberById.get(playerId);
  if (directoryMember) return getMemberDisplayName(directoryMember, { fallback: "선수 정보 없음" });
  if (joinedName) return joinedName;
  if (!playerId || UUID_PATTERN.test(playerId)) return "선수 정보 없음";
  return playerId;
}
