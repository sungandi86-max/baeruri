export const PARTICIPATION_LABELS = Object.freeze({ ACTIVE: '경기 참여 가능', RESTING: '휴식 중', FINISHED_TODAY: '오늘 운동 종료' });

export function eligibleParticipantIds(rows) {
  return rows.filter((row) => row.checked_in === true && row.state === 'ACTIVE').map((row) => row.member_id);
}

export function availableParticipantQueue(rows, queue, matches) {
  const eligible = new Set(eligibleParticipantIds(rows));
  const assigned = new Set(matches.filter((m) => ['waiting', 'playing'].includes(m.status)).flatMap((m) => [1, 2, 3, 4].map((n) => m[`player${n}_member_id`])));
  return [...new Set(queue)].filter((id) => eligible.has(id) && !assigned.has(id));
}

export function participationCounts(rows) {
  return rows.reduce((counts, row) => {
    if (!row.checked_in) counts.notCheckedIn++;
    else if (row.state === 'ACTIVE') counts.active++;
    else if (row.state === 'RESTING') counts.resting++;
    else if (row.state === 'FINISHED_TODAY') counts.finished++;
    return counts;
  }, { active: 0, resting: 0, finished: 0, notCheckedIn: 0 });
}

// A UI hint only. The RPC independently validates identity, version and reservations.
export function participationTransition(row, target) {
  if (!row?.checked_in) return { ok: false, code: 'PARTICIPATION_CHECKIN_REQUIRED' };
  if (row.assigned) return { ok: false, code: 'PARTICIPATION_ASSIGNED' };
  if (!Object.hasOwn(PARTICIPATION_LABELS, target)) return { ok: false, code: 'PARTICIPATION_INVALID_STATE' };
  if (row.state === 'FINISHED_TODAY' && target === 'ACTIVE') return { ok: true, returnRequested: true, state: 'FINISHED_TODAY' };
  if (row.state === 'FINISHED_TODAY' && target !== 'FINISHED_TODAY') return { ok: false, code: 'PARTICIPATION_INVALID_TRANSITION' };
  return { ok: true, returnRequested: false, state: target };
}
