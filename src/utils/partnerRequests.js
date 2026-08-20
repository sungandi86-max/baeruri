export function isActivePartnerRequest(request) {
  if (!request || typeof request !== "object" || request.a == null || request.b == null || !String(request.a).trim() || !String(request.b).trim() || request.status === "completed") return false;
  if (request.type !== "tournament_practice") return true;
  return (Number(request.completedGames) || 0) < getTargetGames(request);
}

export function applyCompletedGameToPartnerRequests(requests, { eventId, game }) {
  return (Array.isArray(requests) ? requests : []).map((request) => {
    if (!isActivePartnerRequest(request) || request.type !== "tournament_practice" || (request.eventId && String(request.eventId) !== String(eventId))) return request;
    const sameTeam = (game.a.includes(request.a) && game.a.includes(request.b)) || (game.b.includes(request.a) && game.b.includes(request.b));
    if (!sameTeam) return request;
    const gameId = String(game.id || "").trim();
    const completedGameIds = Array.isArray(request.completedGameIds) ? request.completedGameIds.map(String) : [];
    if (!gameId || completedGameIds.includes(gameId)) return request;
    const targetGames = getTargetGames(request);
    const completedGames = Math.min((Number(request.completedGames) || 0) + 1, targetGames);
    return {
      ...request,
      targetGames,
      completedGames,
      completedGameIds: [...completedGameIds, gameId],
      status: completedGames >= targetGames ? "completed" : "active",
    };
  });
}

function getTargetGames(request) {
  return Math.min(Number(request?.targetGames) || 3, 3);
}
