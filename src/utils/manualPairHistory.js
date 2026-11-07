// Same-meeting court history. Only completed matches count as games played.
// Pending, playing, cancelled and deleted test matches never inflate the totals.
const rosterOf = (match) => [1, 2, 3, 4].map((n) => String(match?.[`player${n}_member_id`] || ""));

export function getManualPairHistory(matches = [], players = []) {
  const ids = players.map((id) => String(id || ""));
  const completed = matches.filter((match) => match?.status === "finished")
    .sort((a, b) => new Date(a.finished_at || a.created_at || 0) - new Date(b.finished_at || b.created_at || 0));
  const countPair = (x, y) => {
    if (!x || !y || x === y) return 0;
    return completed.filter((match) => {
      const roster = rosterOf(match);
      return (roster[0] === x && roster[1] === y) || (roster[0] === y && roster[1] === x)
        || (roster[2] === x && roster[3] === y) || (roster[2] === y && roster[3] === x);
    }).length;
  };
  const a = countPair(ids[0], ids[1]);
  const b = countPair(ids[2], ids[3]);
  const lastFor = (id) => [...completed].reverse().find((match) => rosterOf(match).includes(id));
  const lastSamePair = (x, y) => {
    if (!x || !y || x === y) return false;
    const first = lastFor(x), second = lastFor(y);
    return Boolean(first && second && first.id === second.id && (
      [rosterOf(first)[0], rosterOf(first)[1]].includes(x) && [rosterOf(first)[0], rosterOf(first)[1]].includes(y)
      || [rosterOf(first)[2], rosterOf(first)[3]].includes(x) && [rosterOf(first)[2], rosterOf(first)[3]].includes(y)
    ));
  };
  const full = ids.length === 4 && ids.every(Boolean) && new Set(ids).size === 4;
  const quartetCount = full ? completed.filter((match) => {
    const roster = rosterOf(match);
    return ids.every((id) => roster.includes(id));
  }).length : 0;
  const latestQuartet = full ? [...completed].reverse().find((match) => ids.every((id) => rosterOf(match).includes(id))) : null;
  const recentQuartet = Boolean(latestQuartet && completed.slice(-3).some((match) => match.id === latestQuartet.id));
  const sameOpponents = full ? completed.filter((match) => {
    const roster = rosterOf(match);
    return ids.every((id) => roster.includes(id))
      && [ids[0], ids[1]].every((id) => roster.slice(0, 2).includes(id) || roster.slice(2).every((name) => name !== id) === false);
  }).length : 0;
  const warnings = [];
  if (lastSamePair(ids[0], ids[1])) warnings.push("A팀 두 선수는 직전 출전 경기에서도 파트너였어요.");
  if (lastSamePair(ids[2], ids[3])) warnings.push("B팀 두 선수는 직전 출전 경기에서도 파트너였어요.");
  if (recentQuartet) warnings.push(`같은 네 명이 최근 3경기 안에 함께 뛰었어요. (오늘 총 ${quartetCount}경기)`);
  return { teamA: a, teamB: b, quartetCount, recentQuartet, warnings, complete: full };
}
