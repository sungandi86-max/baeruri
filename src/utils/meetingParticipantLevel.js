export function applyMeetingParticipantLevels(members, rows, meetingId) {
  const levels = new Map(rows.filter((row) => String(row.meeting_id) === String(meetingId))
    .map((row) => [String(row.member_id), row.participant_level]));
  return members.map((member) => ({ ...member, level: levels.get(String(member.id)) || member.level }));
}

export function retainQueuedRecommendation(previous, candidate, availableIds, scope, activeCourts) {
  const previousPlayers = [...(previous?.match?.a || []), ...(previous?.match?.b || [])];
  if (previous?.scope === scope && previousPlayers.length === 4 && new Set(previousPlayers).size === 4
      && previousPlayers.every((id) => availableIds.includes(id))) {
    return { ...previous.match, court: activeCourts.find((court) => court.status !== "경기중")?.name || "대기" };
  }
  return candidate;
}
