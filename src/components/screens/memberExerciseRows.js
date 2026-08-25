import { getMemberDisplayName } from "../../utils/identity.js";

const PLAYER_SLOTS = [1, 2, 3, 4];
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function resolveMemberExerciseRows({ member, events = [], members = [], gameResults = [], courtMatches = [], remote = { source: "legacy", matches: [] } }) {
  const effectiveCourtMatches = remote.source === "remote" ? remote.matches : courtMatches;
  const effectiveGameResults = remote.source === "remote" ? [] : gameResults;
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
      return {
        id: `legacy-${game.id}`,
        title: event?.title || "정모 경기",
        date: event?.date || game.date || "",
        court: game.court || "코트",
        status: "종료",
        summary: `A팀 ${teamA} vs B팀 ${teamB}`,
        result: game.winner || "",
        endedAt: game.endedAt || "",
      };
    });

  const remoteRows = courtMatches
    .filter((match) => PLAYER_SLOTS.some((index) => String(match[`player${index}_member_id`]) === memberId))
    .map((match) => {
      const event = eventById.get(String(match.meeting_id || match.meetingId || ""));
      const playerNames = PLAYER_SLOTS.map((index) => resolveMatchPlayerName(match, index, memberById));
      return {
        id: `remote-${match.id}`,
        title: event?.title || "정모 경기",
        date: event?.date || "",
        court: `${match.court_number || "-"}코트`,
        status: match.status || "",
        summary: `${playerNames[0]} + ${playerNames[1]} vs ${playerNames[2]} + ${playerNames[3]}`,
        result: match.status === "finished" ? "종료" : match.status === "playing" ? "진행중" : "대기",
        endedAt: match.finished_at || match.started_at || match.created_at || "",
      };
    });

  return [...remoteRows, ...legacyRows].sort((a, b) => String(b.endedAt || b.date).localeCompare(String(a.endedAt || a.date)));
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
