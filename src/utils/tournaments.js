export const TOURNAMENT_EVENT_OPTIONS = Object.freeze([
  ["womens_doubles", "여복"], ["mens_doubles", "남복"], ["mixed_doubles", "혼복"], ["team", "단체전"],
]);

export const TOURNAMENT_FORMAT_OPTIONS = Object.freeze([
  ["group_league", "조별리그"], ["tournament", "토너먼트"], ["group_then_knockout", "조별 + 본선"],
]);

export const TOURNAMENT_STATUS_LABELS = Object.freeze({ draft: "준비", open: "접수", running: "진행 중", finished: "종료", cancelled: "취소" });
export const MATCH_STATUS_LABELS = Object.freeze({ waiting: "대기", playing: "진행 중", finished: "종료", cancelled: "취소" });

export function makeGroupCodes(count) {
  return Array.from({ length: Math.max(1, Number(count) || 1) }, (_, index) => String.fromCharCode(65 + index));
}

export function assignBalancedGroups(teams, groupCount) {
  const codes = makeGroupCodes(groupCount);
  const buckets = new Map(codes.map((code) => [code, []]));
  const sorted = [...teams].sort((a, b) => {
    const seedA = Number.isFinite(Number(a.seed)) ? Number(a.seed) : Number.MAX_SAFE_INTEGER;
    const seedB = Number.isFinite(Number(b.seed)) ? Number(b.seed) : Number.MAX_SAFE_INTEGER;
    return seedA - seedB || String(a.team_name).localeCompare(String(b.team_name), "ko");
  });
  sorted.forEach((team) => {
    const seed = Number.isFinite(Number(team.seed)) ? Number(team.seed) : null;
    const code = [...codes].sort((a, b) => {
      const groupA = buckets.get(a);
      const groupB = buckets.get(b);
      const sameSeedA = seed == null ? 0 : groupA.filter((item) => Number(item.seed) === seed).length;
      const sameSeedB = seed == null ? 0 : groupB.filter((item) => Number(item.seed) === seed).length;
      return groupA.length - groupB.length || sameSeedA - sameSeedB || a.localeCompare(b);
    })[0];
    buckets.get(code).push(team);
  });
  return sorted.map((team) => ({ ...team, group_code: [...buckets].find(([, items]) => items.some((item) => item.id === team.id))?.[0] || codes[0] }));
}

export function buildGroupRoundRobin(teams, courtCount) {
  const grouped = new Map();
  teams.filter((team) => team.group_code).forEach((team) => {
    const code = team.group_code;
    grouped.set(code, [...(grouped.get(code) || []), team]);
  });
  const matches = [];
  [...grouped.keys()].sort().forEach((groupCode) => {
    const groupTeams = grouped.get(groupCode);
    for (let a = 0; a < groupTeams.length; a += 1) {
      for (let b = a + 1; b < groupTeams.length; b += 1) {
        matches.push({
          group_code: groupCode,
          team_a_id: groupTeams[a].id,
          team_b_id: groupTeams[b].id,
          court_number: (matches.length % Math.max(1, Number(courtCount) || 1)) + 1,
        });
      }
    }
  });
  return matches;
}

export function buildKnockoutRound(teamIds, courtCount) {
  if (teamIds.length < 2 || teamIds.length % 2 !== 0) return [];
  return Array.from({ length: teamIds.length / 2 }, (_, index) => ({
    round_number: Math.max(1, Math.log2(teamIds.length)),
    bracket_position: index + 1,
    team_a_id: teamIds[index],
    team_b_id: teamIds[teamIds.length - 1 - index],
    court_number: (index % Math.max(1, Number(courtCount) || 1)) + 1,
  }));
}

export function calculateTournamentStandings(teams, matches) {
  const rows = new Map(teams.map((team) => [team.id, { team, played: 0, wins: 0, losses: 0, scored: 0, conceded: 0, difference: 0 }]));
  matches.filter((match) => match.status === "finished").forEach((match) => {
    const teamA = rows.get(match.team_a_id);
    const teamB = rows.get(match.team_b_id);
    if (!teamA || !teamB) return;
    const scoreA = Number(match.team_a_score) || 0;
    const scoreB = Number(match.team_b_score) || 0;
    teamA.played += 1; teamB.played += 1;
    teamA.scored += scoreA; teamA.conceded += scoreB;
    teamB.scored += scoreB; teamB.conceded += scoreA;
    if (match.winner_team_id === match.team_a_id) { teamA.wins += 1; teamB.losses += 1; }
    if (match.winner_team_id === match.team_b_id) { teamB.wins += 1; teamA.losses += 1; }
  });
  const sorted = [...rows.values()].map((row) => ({ ...row, difference: row.scored - row.conceded })).sort((a, b) => b.wins - a.wins || b.difference - a.difference || b.scored - a.scored || String(a.team.team_name).localeCompare(String(b.team.team_name), "ko"));
  let prior = null;
  return sorted.map((row, index) => {
    const tied = prior && prior.wins === row.wins && prior.difference === row.difference && prior.scored === row.scored;
    const rank = tied ? prior.rank : index + 1;
    prior = { ...row, rank };
    return { ...row, rank };
  });
}

export function groupStandings(teams, matches) {
  const codes = [...new Set(teams.map((team) => team.group_code).filter(Boolean))].sort();
  return codes.map((code) => ({ code, rows: calculateTournamentStandings(teams.filter((team) => team.group_code === code), matches.filter((match) => match.group_code === code)) }));
}

export function getTournamentStepAvailability(tournament, teams, matches) {
  const hasGroups = tournament?.format !== "tournament";
  return {
    settings: true,
    entries: Boolean(tournament),
    teams: Boolean(tournament),
    groups: Boolean(tournament && hasGroups && teams.length >= 2),
    schedule: Boolean(tournament && teams.length >= 2 && (!hasGroups || teams.every((team) => team.group_code))),
    operation: matches.length > 0,
    results: matches.some((match) => match.status === "finished"),
  };
}
