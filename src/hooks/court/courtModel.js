const COURT_NAMES = ["직코", "1코트", "2코트", "3코트"];

export function normalizeCourt(court, index) {
  if (Array.isArray(court)) {
    return {
      name: COURT_NAMES[index] || `${index + 1}코트`,
      status: court.length > 0 ? "경기중" : "대기",
      a: court.slice(0, 2),
      b: court.slice(2, 4),
      startedAt: null,
    };
  }
  return {
    name: court?.name || COURT_NAMES[index] || `${index + 1}코트`,
    status: court?.status || "대기",
    a: Array.isArray(court?.a) ? court.a : [],
    b: Array.isArray(court?.b) ? court.b : [],
    startedAt: court?.startedAt || null,
    gameId: court?.gameId || null,
  };
}

export function buildSupabaseCourts(matches, courtCount) {
  const playing = matches.filter((match) => match.status === "playing");
  const visibleCount = Math.max(courtCount, ...playing.map((match) => Number(match.court_number)));
  return Array.from({ length: visibleCount }, (_, index) => {
    const courtNumber = index + 1;
    const match = playing.find((item) => Number(item.court_number) === courtNumber);
    if (!match) return { name: `${courtNumber}코트`, status: "대기", a: [], b: [], startedAt: null, gameId: null };
    return {
      name: `${courtNumber}코트`,
      status: "경기중",
      a: [match.player1_member_id, match.player2_member_id].filter(Boolean),
      b: [match.player3_member_id, match.player4_member_id].filter(Boolean),
      startedAt: match.started_at ? new Date(match.started_at).getTime() : null,
      gameId: match.id,
      participantLevels: match.participant_levels || {},
      legacyLevels: Object.fromEntries([1, 2, 3, 4].map((slot) => [String(match[`player${slot}_member_id`]), match[`player${slot}`]?.level || ""])),
    };
  });
}

export function toCourtRecommendation(match) {
  return {
    matchId: match.id,
    court: `${match.court_number}코트`,
    a: [match.player1_member_id, match.player2_member_id].filter(Boolean),
    b: [match.player3_member_id, match.player4_member_id].filter(Boolean),
  };
}

export function parseCourtNumber(courtName) {
  const courtNumber = Number.parseInt(String(courtName), 10);
  return Number.isFinite(courtNumber) && courtNumber > 0 ? courtNumber : 1;
}

export function combineRealtimeStatus(matchStatus, queueStatus) {
  if ([matchStatus, queueStatus].includes("error")) return "error";
  if ([matchStatus, queueStatus].includes("unavailable")) return "unavailable";
  if (matchStatus === "off" && queueStatus === "off") return "off";
  if (matchStatus === "connected" && queueStatus === "connected") return "connected";
  return "connecting";
}

export function resolveExternalCourtEventId(eventId, events) {
  return eventId || events[0]?.id || "";
}

// Keep in-flight games visible even if another screen changes the configured count.
export function selectActiveCourts(courts, count) {
  return courts.filter((court) => court.name !== "직코").filter((court, index) => index < count || court.status === "경기중");
}

export function canReduceCourtCount(courts, count) {
  return !courts.filter((court) => court.name !== "직코").slice(count).some((court) => court.status === "경기중");
}

export function resolveCourtQueueRows({ supabaseMode, source, remoteRows, legacyRows }) {
  if (!supabaseMode) return legacyRows;
  return source === "remote" ? remoteRows : [];
}

