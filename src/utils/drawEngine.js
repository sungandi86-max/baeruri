import { validateDrawPlayers } from "./drawSafety";
import { isActivePartnerRequest } from "./partnerRequests";

export function makeNext({
  activeQueue,
  activeCourts,
  recentPairs,
  gameResults,
  partnerRequests,
  selectedEventId,
  members,
  guestDetails,
  queueJoinedAt,
  nowTick,
  matchType,
  supportBeginner,
  levelScores,
  forbiddenPartnerPairs = [],
}) {
  const playing = activeCourts
    .filter((court) => court.status === "경기중")
    .flatMap((court) => [
      ...(Array.isArray(court.a) ? court.a : []),
      ...(Array.isArray(court.b) ? court.b : []),
    ]);
  if (validateDrawPlayers(activeQueue, { members, guestDetails, playing })) return null;
  if (activeQueue.length < 4) return null;

  const findGuest = (name) => {
    const key = String(name);
    if (key.startsWith("guest-")) return guestDetails[key];
    if (key.startsWith("게스트:")) return guestDetails[key] || Object.values(guestDetails).find((item) => item?.name === key.replace("게스트:", ""));
    return null;
  };

  const getScore = (name) => {
    const guest = findGuest(name);
    if (guest) return levelScores[guest.level] || 2;
    const member = members.find((m) => String(m.id) === String(name) || m.nick === name || m.name === name);
    return levelScores[member?.level] || 3;
  };

  const getGender = (name) => {
    const guest = findGuest(name);
    if (guest) return guest.gender || "게스트";
    const member = members.find((m) => String(m.id) === String(name) || m.nick === name || m.name === name);
    return member?.gender || "";
  };

  const teamScore = (team) => team.reduce((sum, name) => sum + getScore(name), 0);

  const getWaitMinutes = (name) => {
    const joinedAt = queueJoinedAt[name];
    if (!joinedAt) return 0;
    return Math.max(Math.floor((nowTick - joinedAt) / 60000), 0);
  };

  const matchTypePenalty = (team) => {
    if (matchType === "성별무관") return 0;
    const genders = team.map(getGender);
    if (genders.includes("게스트")) return 0;
    if (matchType === "혼복") return genders.includes("남") && genders.includes("여") ? 0 : 6;
    if (matchType === "남복") return genders.every((g) => g === "남") ? 0 : 6;
    if (matchType === "여복") return genders.every((g) => g === "여") ? 0 : 6;
    return 0;
  };

  const beginnerSupportPenalty = (item) => {
    if (!supportBeginner) return 0;
    const allPlayers = [...item.a, ...item.b];
    const hasBeginner = allPlayers.some((name) => getScore(name) <= 2);
    if (!hasBeginner) return 0;

    const teamHasBeginner = (team) => team.some((name) => getScore(name) <= 2);
    const teamHasHelper = (team) => team.some((name) => getScore(name) >= 3);
    const teamHasStrongHelper = (team) => team.some((name) => getScore(name) >= 4);
    const beginnerOnlyTeam = (team) => team.every((name) => getScore(name) <= 2);

    const supportBonus = [item.a, item.b].reduce((sum, team) => {
      if (teamHasBeginner(team) && teamHasStrongHelper(team)) return sum - 14;
      if (teamHasBeginner(team) && teamHasHelper(team)) return sum - 8;
      return sum;
    }, 0);

    const beginnerOnlyPenalty = [item.a, item.b].some(beginnerOnlyTeam) ? 18 : 0;
    const strongVsBeginnerTeamPenalty =
      (teamHasBeginner(item.a) && !teamHasStrongHelper(item.a) && teamHasStrongHelper(item.b)) ||
      (teamHasBeginner(item.b) && !teamHasStrongHelper(item.b) && teamHasStrongHelper(item.a))
        ? 10
        : 0;
    const longWaitBeginnerBonus = allPlayers
      .filter((name) => getScore(name) <= 2)
      .reduce((sum, name) => sum + Math.min(getWaitMinutes(name), 30), 0) * -1.2;

    return supportBonus + beginnerOnlyPenalty + strongVsBeginnerTeamPenalty + longWaitBeginnerBonus;
  };

  const activePartnerRequests = partnerRequests.filter((request) => {
    return isActivePartnerRequest(request) && activeQueue.includes(request.a) && activeQueue.includes(request.b);
  });

  const recentGame = gameResults.find((game) => game.eventId === selectedEventId);
  const recentPlayers = recentGame ? [...(recentGame.a || []), ...(recentGame.b || [])] : [];
  const recentEventGames = gameResults.filter((game) => game.eventId === selectedEventId).slice(0, 5);

  const pairKey = (team) => [...team].sort().join("+");
  const groupKey = (players) => [...players].sort().join("+");
  const wereOpponents = (x, y, game) => {
    const inA = (game.a || []).includes(x);
    const inB = (game.b || []).includes(x);
    return (inA && (game.b || []).includes(y)) || (inB && (game.a || []).includes(y));
  };

  const combinations = [];
  const limit = Math.min(activeQueue.length, 10);
  for (let i = 0; i < limit - 3; i += 1) {
    for (let j = i + 1; j < limit - 2; j += 1) {
      for (let k = j + 1; k < limit - 1; k += 1) {
        for (let l = k + 1; l < limit; l += 1) {
          combinations.push([activeQueue[i], activeQueue[j], activeQueue[k], activeQueue[l]]);
        }
      }
    }
  }

  const candidates = combinations.flatMap((players) => [
    { a: [players[0], players[3]], b: [players[1], players[2]], players },
    { a: [players[0], players[2]], b: [players[1], players[3]], players },
    { a: [players[0], players[1]], b: [players[2], players[3]], players },
  ]).filter((item) => !forbiddenPartnerPairs.some(([a, b]) => [item.a, item.b].some((team) => team.includes(a) && team.includes(b))));

  if (!candidates.length) return null;

  const requestedPair = activePartnerRequests.some((request) => request.type === "preferred")
    ? activePartnerRequests.find((request) => request.type === "preferred" && candidates.some((item) => [item.a, item.b].some((team) => team.includes(request.a) && team.includes(request.b)))) || activePartnerRequests.find((request) => request.type !== "preferred")
    : activePartnerRequests[0];
  const requestCandidates = requestedPair
    ? candidates.filter((item) => {
        const includesBoth = item.players.includes(requestedPair.a) && item.players.includes(requestedPair.b);
        const sameTeam = (item.a.includes(requestedPair.a) && item.a.includes(requestedPair.b)) || (item.b.includes(requestedPair.a) && item.b.includes(requestedPair.b));
        return includesBoth && sameTeam;
      })
    : [];
  const candidatePool = requestCandidates.length > 0 ? requestCandidates : candidates;

  const scored = candidatePool.map((item) => {
    const balancePenalty = Math.abs(teamScore(item.a) - teamScore(item.b));
    const repeatedPairPenalty = (recentPairs.includes(pairKey(item.a)) ? 30 : 0) + (recentPairs.includes(pairKey(item.b)) ? 30 : 0);
    const justPlayedCount = item.players.filter((name) => recentPlayers.includes(name)).length;
    const consecutivePenalty = activeQueue.length >= 8 ? justPlayedCount * 50 : activeQueue.length >= 6 ? justPlayedCount * 15 : 0;
    const waitOrderPenalty = item.players.reduce((sum, name) => sum + activeQueue.indexOf(name), 0) * 0.1;
    const longWaitBonus = item.players.reduce((sum, name) => sum + Math.min(getWaitMinutes(name), 30), 0) * -0.8;
    const sameFourPenalty = recentEventGames.some((game) => groupKey([...(game.a || []), ...(game.b || [])]) === groupKey(item.players)) ? 45 : 0;
    const opponentRepeatPenalty = recentEventGames.reduce((sum, game, index) => {
      const weight = index === 0 ? 16 : 8;
      const pairs = [
        [item.a[0], item.b[0]], [item.a[0], item.b[1]],
        [item.a[1], item.b[0]], [item.a[1], item.b[1]],
      ];
      const repeats = pairs.filter(([x, y]) => wereOpponents(x, y, game)).length;
      return sum + repeats * weight;
    }, 0);
    return {
      ...item,
      requestedPairApplied: requestCandidates.length > 0,
      requestedPair,
      diff: balancePenalty + repeatedPairPenalty + consecutivePenalty + sameFourPenalty + opponentRepeatPenalty + matchTypePenalty(item.a) + matchTypePenalty(item.b) + beginnerSupportPenalty(item) + waitOrderPenalty + longWaitBonus,
    };
  });

  const best = scored.sort((x, y) => x.diff - y.diff)[0];
  const emptyCourt = activeCourts.find((court) => court.status === "대기");
  return { ...best, court: emptyCourt?.name || "대기" };
}
