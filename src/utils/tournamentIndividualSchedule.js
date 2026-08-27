const SLOT_KEYS = Object.freeze(["player_a1_entry_id", "player_a2_entry_id", "player_b1_entry_id", "player_b2_entry_id"]);

export function buildIndividualSchedule(entries, targetGames, courtCount) {
  const players = entries.filter((entry) => !["rejected", "cancelled"].includes(entry.status));
  const goal = Math.max(1, Number(targetGames) || 1);
  if (players.length < 4) return [];

  const appearances = new Map(players.map((player) => [player.id, 0]));
  const lastPlayed = new Map(players.map((player) => [player.id, -2]));
  const sharedMatchCounts = new Map();
  const partnerCounts = new Map();
  const opponentCounts = new Map();
  const matchCount = Math.floor((players.length * goal) / 4);
  const matches = [];

  for (let index = 0; index < matchCount; index += 1) {
    const selected = selectParticipants(players, { appearances, lastPlayed, sharedMatchCounts, matchIndex: index });
    if (selected.length < 4) break;
    const pairing = bestPairing(selected, partnerCounts, opponentCounts);
    const ids = pairing.flat().map((player) => player.id);
    ids.forEach((id) => {
      appearances.set(id, appearances.get(id) + 1);
      lastPlayed.set(id, index);
    });
    ids.forEach((left, leftIndex) => ids.slice(leftIndex + 1).forEach((right) => incrementPair(sharedMatchCounts, left, right)));
    incrementPair(partnerCounts, pairing[0][0].id, pairing[0][1].id);
    incrementPair(partnerCounts, pairing[1][0].id, pairing[1][1].id);
    pairing[0].forEach((teamA) => pairing[1].forEach((teamB) => incrementPair(opponentCounts, teamA.id, teamB.id)));
    matches.push({
      player_a1_entry_id: pairing[0][0].id,
      player_a2_entry_id: pairing[0][1].id,
      player_b1_entry_id: pairing[1][0].id,
      player_b2_entry_id: pairing[1][1].id,
      court_number: (index % Math.max(1, Number(courtCount) || 1)) + 1,
    });
  }
  return matches;
}

function selectParticipants(players, context) {
  const selected = [];
  while (selected.length < 4) {
    const next = players.filter((player) => !selected.includes(player)).sort((left, right) => {
      const leftShared = selected.reduce((sum, player) => sum + getPairCount(context.sharedMatchCounts, left.id, player.id), 0);
      const rightShared = selected.reduce((sum, player) => sum + getPairCount(context.sharedMatchCounts, right.id, player.id), 0);
      return context.appearances.get(left.id) - context.appearances.get(right.id)
        || leftShared - rightShared
        || participantPriority(left, right, context.appearances, context.lastPlayed, context.matchIndex);
    })[0];
    if (!next) break;
    selected.push(next);
  }
  return selected;
}

export function validateIndividualMatch(match) {
  const ids = SLOT_KEYS.map((key) => match[key]).filter(Boolean);
  return ids.length === 4 && new Set(ids).size === 4;
}

export function calculateIndividualStandings(entries, matches, winPoints = 3, lossPoints = 0) {
  const rows = new Map(entries.map((entry) => [entry.id, { entry, played: 0, wins: 0, losses: 0, points: 0, scored: 0, conceded: 0, difference: 0 }]));
  matches.filter((match) => match.status === "finished").forEach((match) => {
    const scoreA = Number(match.team_a_score) || 0;
    const scoreB = Number(match.team_b_score) || 0;
    const teamA = [match.player_a1_entry_id, match.player_a2_entry_id];
    const teamB = [match.player_b1_entry_id, match.player_b2_entry_id];
    applyResult(rows, teamA, scoreA, scoreB, scoreA > scoreB, winPoints, lossPoints);
    applyResult(rows, teamB, scoreB, scoreA, scoreB > scoreA, winPoints, lossPoints);
  });
  const sorted = [...rows.values()]
    .map((row) => ({ ...row, difference: row.scored - row.conceded }))
    .sort((a, b) => b.points - a.points || b.wins - a.wins || b.difference - a.difference || b.scored - a.scored || String(a.entry.name).localeCompare(String(b.entry.name), "ko"));
  let prior = null;
  return sorted.map((row, index) => {
    const tied = prior && prior.points === row.points && prior.wins === row.wins && prior.difference === row.difference && prior.scored === row.scored;
    const rank = tied ? prior.rank : index + 1;
    prior = { ...row, rank };
    return { ...row, rank };
  });
}

function participantPriority(left, right, appearances, lastPlayed, matchIndex) {
  const leftRest = lastPlayed.get(left.id) === matchIndex - 1 ? 1 : 0;
  const rightRest = lastPlayed.get(right.id) === matchIndex - 1 ? 1 : 0;
  return appearances.get(left.id) - appearances.get(right.id) || leftRest - rightRest || lastPlayed.get(left.id) - lastPlayed.get(right.id) || String(left.name).localeCompare(String(right.name), "ko");
}

function bestPairing(players, partnerCounts, opponentCounts) {
  const options = [
    [[players[0], players[1]], [players[2], players[3]]],
    [[players[0], players[2]], [players[1], players[3]]],
    [[players[0], players[3]], [players[1], players[2]]],
  ];
  return options.sort((left, right) => pairingCost(left, partnerCounts, opponentCounts) - pairingCost(right, partnerCounts, opponentCounts))[0];
}

function pairingCost(pairing, partnerCounts, opponentCounts) {
  const partnerCost = getPairCount(partnerCounts, pairing[0][0].id, pairing[0][1].id) + getPairCount(partnerCounts, pairing[1][0].id, pairing[1][1].id);
  let opponentCost = 0;
  pairing[0].forEach((teamA) => pairing[1].forEach((teamB) => { opponentCost += getPairCount(opponentCounts, teamA.id, teamB.id); }));
  return partnerCost * 10 + opponentCost;
}

function pairKey(left, right) {
  return [left, right].sort().join(":");
}

function getPairCount(map, left, right) {
  return map.get(pairKey(left, right)) || 0;
}

function incrementPair(map, left, right) {
  const key = pairKey(left, right);
  map.set(key, (map.get(key) || 0) + 1);
}

function applyResult(rows, ids, scored, conceded, won, winPoints, lossPoints) {
  ids.forEach((id) => {
    const row = rows.get(id);
    if (!row) return;
    row.played += 1;
    row.scored += scored;
    row.conceded += conceded;
    if (won) { row.wins += 1; row.points += Number(winPoints) || 0; }
    else { row.losses += 1; row.points += Number(lossPoints) || 0; }
  });
}
