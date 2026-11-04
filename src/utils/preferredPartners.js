const pairKey = (a, b) => [String(a), String(b)].sort().join('|');
const players = (game) => [game.player1_member_id, game.player2_member_id, game.player3_member_id, game.player4_member_id];

export function countPartnerGames(matches, meetingId, a, b) {
  const unique = new Map(matches.filter((game) => game.id).map((game) => [String(game.id), game]));
  return [...unique.values()].filter((game) => {
    if (String(game.meeting_id) !== String(meetingId) || !['waiting', 'playing', 'finished'].includes(game.status)) return false;
    const ids = players(game);
    return pairKey(ids[0], ids[1]) === pairKey(a, b) || pairKey(ids[2], ids[3]) === pairKey(a, b);
  }).length;
}

export function planPreferredPartners({ requests, matches, meetingId, eligibleIds, activeQueue }) {
  const eligible = new Set(eligibleIds.map(String));
  const queue = [...new Set(activeQueue.map(String))];
  const rows = requests.filter((row) => String(row.meeting_id) === String(meetingId) && row.requester_id && row.partner_id && row.requester_id !== row.partner_id);
  const counts = new Map();
  for (const game of matches.filter((item) => String(item.meeting_id) === String(meetingId) && ['playing', 'finished'].includes(item.status))) {
    for (const id of players(game)) counts.set(String(id), (counts.get(String(id)) || 0) + 1);
  }
  const pairs = new Map();
  const statuses = [];
  const forbiddenPairs = [];
  for (const row of rows.slice().sort((a, b) => String(a.requester_id).localeCompare(String(b.requester_id)))) {
    const a = String(row.requester_id), b = String(row.partner_id), key = pairKey(a, b);
    const games = countPartnerGames(matches, meetingId, a, b);
    const attending = [a, b].every((id) => eligible.has(id));
    const queued = [a, b].every((id) => queue.includes(id));
    const reason = games >= 3 ? 'max_reached' : !attending ? 'unavailable' : !queued ? 'not_waiting' : 'eligible';
    statuses.push({ ...row, games, reason });
    if (games >= 3 && !forbiddenPairs.some((pair) => pairKey(...pair) === key)) forbiddenPairs.push([a, b]);
    if (reason !== 'eligible' || pairs.has(key)) continue;
    const mutual = rows.some((other) => String(other.requester_id) === b && String(other.partner_id) === a);
    pairs.set(key, { a, b, key, mutual, eventId: meetingId, type: 'preferred', games,
      participation: (counts.get(a) || 0) + (counts.get(b) || 0), queueRank: queue.indexOf(a) + queue.indexOf(b) });
  }
  const planned = [...pairs.values()].sort((a, b) => Number(b.mutual) - Number(a.mutual) || a.participation - b.participation || a.queueRank - b.queueRank || a.key.localeCompare(b.key));
  return { requests: planned, forbiddenPairs, statuses };
}

export function preferredPartnerLabel(member, participants = []) {
  const id = String(member.id);
  let length = Math.min(8, id.length);
  while (length < id.length && participants.some((other) => String(other.id) !== id && String(other.id).slice(-length) === id.slice(-length))) length = Math.min(length + 4, id.length);
  const kind = member.member_type === 'guest' ? ' · 게스트' : '';
  return `#${id.slice(-length)} · ${member.name || '회원'} · ${member.level || '급수 미입력'}${kind}`;
}