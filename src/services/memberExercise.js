import { fetchCourtMatches } from "./courtMatches";

const PLAYER_SLOT_IDS = ["player1_member_id", "player2_member_id", "player3_member_id", "player4_member_id"];

export async function fetchMemberExerciseCourtMatches({ meetingIds, memberId }) {
  const visibleMeetingIds = [...new Set((meetingIds || []).map((id) => String(id || "")).filter(Boolean))];
  if (!memberId || !visibleMeetingIds.length) return [];
  const matchGroups = await Promise.all(visibleMeetingIds.map((meetingId) => fetchCourtMatches(meetingId)));
  return projectMemberCourtMatches({ matches: matchGroups.flat(), memberId });
}

export function projectMemberCourtMatches({ matches = [], memberId }) {
  const ownMemberId = String(memberId || "");
  if (!ownMemberId) return [];
  return matches.filter((match) => PLAYER_SLOT_IDS.some((slot) => String(match?.[slot] || "") === ownMemberId));
}
