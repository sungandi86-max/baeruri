export function hasRegisteredGuest(id, guestDetails = {}) {
  return Object.hasOwn(guestDetails, id) && Boolean(guestDetails[id]?.name)
    || typeof id === "string" && id.startsWith("게스트:") && Object.values(guestDetails).some((guest) => guest?.name === id.slice(4));
}

export function isRegisteredPlayer(id, members, guestDetails = {}) {
  if (typeof id !== "string" || !id.trim()) return false;
  return members.some((member) => String(member.id) === id && member.status !== "탈퇴")
    || hasRegisteredGuest(id, guestDetails);
}

export function validateDrawPlayers(players, { members, guestDetails, playing = [] }) {
  if (players.some((id) => !isRegisteredPlayer(id, members, guestDetails))) return "INVALID_PLAYER_ID";
  if (new Set(players).size !== players.length) return "DUPLICATE_PLAYER_ID";
  if (players.some((id) => playing.includes(id))) return "PLAYER_PLAYING";
  return null;
}

export function isAttendingPlayer(id, { members, guestDetails, eventId, votes, attendance, queue }) {
  if (!isRegisteredPlayer(id, members, guestDetails)) return false;
  const status = attendance[`${eventId}-${id}`];
  const vote = votes?.[eventId]?.[id];
  if (["취소", "노쇼"].includes(status) || vote === "불참") return false;
  return status === "출석" || vote === "참석"
    || hasRegisteredGuest(id, guestDetails) && queue.includes(id);
}
