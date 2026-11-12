const ELIGIBLE_ATTENDANCE = new Set(['attending', 'waiting']);
const ELIGIBLE_GUEST = new Set(['selected', 'approved', 'attended']);

export function participantTypeLabel(participant) {
  if (participant?.member_type === 'guest') return '게스트';
  if (participant?.member_type === 'sponsor') return '스폰 회원';
  return '정식 회원';
}

export function participantStatusLabel(participant) {
  const status = participant?.member_type === 'guest'
    ? participant.application_status
    : participant?.attendance_type;
  return ({
    attending: '참석 확정', waiting: '대기', selected: '선정', approved: '승인', attended: '참석 완료',
    cancelled: '취소', declined: '불참', rejected: '거절',
  })[status] || '상태 확인 필요';
}

export function isEligibleOperatorPartner(participant) {
  if (!participant?.id) return false;
  if (participant.member_type === 'guest') return ELIGIBLE_GUEST.has(participant.application_status);
  return ELIGIBLE_ATTENDANCE.has(participant.attendance_type);
}

function opaqueParticipantCode(id) {
  let hash = 2166136261;
  for (const character of String(id)) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash >>> 0).toString(36).toUpperCase().padStart(4, '0').slice(-4);
}

export function buildOperatorPartnerCandidates(participants, requester, query) {
  const eligible = (participants || []).filter((participant) => participant.id !== requester?.id && isEligibleOperatorPartner(participant));
  const nameCounts = eligible.reduce((counts, participant) => counts.set(participant.name, (counts.get(participant.name) || 0) + 1), new Map());
  const normalized = String(query || '').trim().toLocaleLowerCase('ko');
  return eligible
    .map((participant) => ({
      ...participant,
      disambiguator: (nameCounts.get(participant.name) || 0) > 1 ? `참가자 ${opaqueParticipantCode(participant.id)}` : '',
    }))
    .filter((participant) => !normalized || [participant.name, participant.level, participantTypeLabel(participant)]
      .some((value) => String(value || '').toLocaleLowerCase('ko').includes(normalized)))
    .sort((left, right) => left.name.localeCompare(right.name, 'ko') || left.id.localeCompare(right.id));
}

export function getOperatorPartnerAction(currentPartnerId, selectedPartnerId) {
  if (!currentPartnerId && !selectedPartnerId) return 'none';
  if (currentPartnerId === selectedPartnerId) return 'unchanged';
  if (!selectedPartnerId) return 'cancel';
  return currentPartnerId ? 'change' : 'set';
}
