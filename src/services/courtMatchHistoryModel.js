const RESULT_LABELS = Object.freeze({
  team_a: "A팀 승",
  team_b: "B팀 승",
  no_record: "무기록",
});

const LEGACY_RESULT_CODES = Object.freeze({
  "A팀 승": "team_a",
  "B팀 승": "team_b",
  "무기록": "no_record",
});

const PLAYER_SLOTS = [1, 2, 3, 4];

export function getCourtMatchResultLabel(resultCode) {
  return RESULT_LABELS[resultCode] || "결과 미기록";
}

export function buildServerCourtMatchReadModels(matches = [], { meetingIds = [] } = {}) {
  const allowedMeetingIds = new Set(meetingIds.map(String).filter(Boolean));
  return matches
    .filter((match) => allowedMeetingIds.size === 0 || allowedMeetingIds.has(String(match?.meeting_id || "")))
    .map(toServerCourtMatchReadModel);
}

export function buildLegacyCourtMatchReadModels(gameResults = []) {
  return gameResults.map((game) => {
    const resultCode = LEGACY_RESULT_CODES[game?.winner] || null;
    return {
      id: String(game?.id || ""),
      source: "legacy",
      meetingId: String(game?.eventId || game?.meetingId || ""),
      matchNumber: game?.matchNumber ?? null,
      courtNumber: game?.courtNumber ?? null,
      court: game?.court || "코트",
      status: "finished",
      resultCode,
      resultLabel: game?.winner || getCourtMatchResultLabel(resultCode),
      winner: game?.winner || getCourtMatchResultLabel(resultCode),
      a: [...(game?.a || [])],
      b: [...(game?.b || [])],
      teamAIds: [...(game?.a || [])].map(String),
      teamBIds: [...(game?.b || [])].map(String),
      startedAt: game?.startedAt || "",
      endedAt: game?.endedAt || "",
      endedAtLabel: game?.endedAt || "",
      mutationVersion: null,
      matchType: game?.matchType || "",
      scoreA: game?.scoreA,
      scoreB: game?.scoreB,
    };
  });
}

export function selectCompletedCourtMatchHistory(matches = []) {
  return matches
    .filter((match) => match?.status === "finished")
    .sort((a, b) => compareDescending(a?.endedAt || a?.startedAt, b?.endedAt || b?.startedAt)
      || Number(b?.matchNumber || 0) - Number(a?.matchNumber || 0)
      || String(a?.id || "").localeCompare(String(b?.id || "")));
}

export function selectCourtMatchSource({ source, serverMatches = [], legacyMatches = [] }) {
  return source === "server" ? serverMatches : legacyMatches;
}

export function summarizeCourtMatchHistory(matches = []) {
  return selectCompletedCourtMatchHistory(matches).reduce((summary, match) => {
    summary.games += 1;
    summary.playerGames += match.teamAIds.length + match.teamBIds.length;
    if (match.resultCode === "team_a" || match.resultCode === "team_b") {
      summary.decidedGames += 1;
      summary.wins += match.resultCode === "team_a" ? match.teamAIds.length : match.teamBIds.length;
      summary.losses += match.resultCode === "team_a" ? match.teamBIds.length : match.teamAIds.length;
    } else {
      summary.noRecordGames += 1;
    }
    return summary;
  }, { games: 0, decidedGames: 0, noRecordGames: 0, playerGames: 0, wins: 0, losses: 0 });
}

export function summarizeMemberCourtMatches(matches = [], memberId) {
  const targetId = String(memberId || "");
  return selectCompletedCourtMatchHistory(matches).reduce((summary, match) => {
    const inTeamA = match.teamAIds.some((id) => String(id) === targetId);
    const inTeamB = match.teamBIds.some((id) => String(id) === targetId);
    if (!targetId || (!inTeamA && !inTeamB)) return summary;
    summary.games += 1;
    if (match.resultCode === "team_a") {
      if (inTeamA) summary.wins += 1;
      else summary.losses += 1;
    } else if (match.resultCode === "team_b") {
      if (inTeamB) summary.wins += 1;
      else summary.losses += 1;
    } else {
      summary.noRecord += 1;
    }
    return summary;
  }, { games: 0, wins: 0, losses: 0, noRecord: 0 });
}

function toServerCourtMatchReadModel(match) {
  const players = PLAYER_SLOTS.map((slot) => ({
    id: String(match?.[`player${slot}_member_id`] || ""),
    name: String(match?.[`player${slot}`]?.name || "").trim() || "선수 정보 없음",
    displayName: formatSnapshotPlayer(match, slot),
  }));
  const resultCode = RESULT_LABELS[match?.result_code] ? match.result_code : null;
  const resultLabel = getCourtMatchResultLabel(resultCode);
  return {
    id: String(match?.id || ""),
    source: "server",
    meetingId: String(match?.meeting_id || ""),
    matchNumber: match?.match_number ?? null,
    courtNumber: match?.court_number ?? null,
    court: match?.court_number ? `${match.court_number}코트` : "코트 미기록",
    status: match?.status || "",
    resultCode,
    resultLabel,
    winner: resultLabel,
    a: players.slice(0, 2).map((player) => player.name),
    b: players.slice(2).map((player) => player.name),
    aDisplay: players.slice(0, 2).map((player) => player.displayName),
    bDisplay: players.slice(2).map((player) => player.displayName),
    teamAIds: players.slice(0, 2).map((player) => player.id),
    teamBIds: players.slice(2).map((player) => player.id),
    startedAt: match?.started_at || "",
    endedAt: match?.finished_at || "",
    endedAtLabel: formatDateTime(match?.finished_at),
    mutationVersion: match?.mutation_version ?? null,
    matchType: "",
    scoreA: undefined,
    scoreB: undefined,
    raw: match,
  };
}

function compareDescending(a, b) {
  return String(b || "").localeCompare(String(a || ""));
}

function formatDateTime(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString("ko-KR", { dateStyle: "short", timeStyle: "short" });
}


function formatSnapshotPlayer(match, slot) {
  const player = match?.[`player${slot}`];
  const name = String(player?.name || "").trim() || "선수 정보 없음";
  const level = match?.participant_levels?.[String(match?.[`player${slot}_member_id`])];
  if (!level) return name;
  const birthYear = Number(player?.birth_year);
  const year = new Date(match.started_at || match.created_at).getFullYear();
  const age = player?.guest_age_group || (birthYear && Number.isFinite(year) ? `${Math.floor((year - birthYear) / 10) * 10}` : "");
  return `${name} ${String(age).replace("대", "")}${level}`;
}
