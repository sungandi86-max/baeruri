import { supabase } from '../lib/supabase';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
let meetingPartnersChannelSequence = 0;

export async function fetchMeetingPartnerContext(meetingId) {
  if (!supabase) throw new Error('PARTNER_UNAVAILABLE');
  const { data, error } = await supabase.rpc('get_meeting_partner_context', { target_meeting_id: meetingId });
  if (error) throw error;
  if (!data || !Array.isArray(data.requests) || !Array.isArray(data.participants) || !/^[a-f0-9]{32}$/.test(data.revision)) throw new Error('PARTNER_CONTEXT_INVALID');
  return data;
}

export async function saveMeetingPartnerRequest({ meetingId, partnerId, version }) {
  if (!supabase) throw new Error('PARTNER_UNAVAILABLE');
  const { data, error } = await supabase.rpc('set_meeting_partner_request', {
    target_meeting_id: meetingId, target_partner_id: partnerId || null, expected_version: version,
  });
  if (error) throw error;
  return Array.isArray(data) ? data[0] : data;
}

function normalizeOperatorParticipant(participant) {
  if (!participant || typeof participant !== 'object' || !UUID_PATTERN.test(participant.id) || !participant.name) throw new Error('PARTNER_CONTEXT_INVALID');
  return {
    id: String(participant?.id || ''),
    name: String(participant?.name || ''),
    level: participant?.level == null ? null : String(participant.level),
    member_type: participant?.member_type == null ? null : String(participant.member_type),
    attendance_type: participant?.attendance_type == null ? null : String(participant.attendance_type),
    application_status: participant?.application_status == null ? null : String(participant.application_status),
    guest_note: participant?.guest_note == null ? null : String(participant.guest_note),
  };
}

function normalizeOperatorRequest(request) {
  const version = Number(request?.request_version);
  const games = Number(request?.games);
  if (!request || typeof request !== 'object'
    || !UUID_PATTERN.test(request.meeting_id) || !UUID_PATTERN.test(request.requester_id)
    || (request.partner_id != null && !UUID_PATTERN.test(request.partner_id))
    || !Number.isInteger(version) || version < 1
    || !Number.isInteger(games) || games < 0) throw new Error('PARTNER_CONTEXT_INVALID');
  return {
    meeting_id: String(request?.meeting_id || ''),
    requester_id: String(request?.requester_id || ''),
    partner_id: request?.partner_id == null ? null : String(request.partner_id),
    request_version: version,
    games,
    created_at: request?.created_at == null ? null : String(request.created_at),
    updated_at: request?.updated_at == null ? null : String(request.updated_at),
  };
}

export async function fetchOperatorMeetingPartnerContext(meetingId) {
  if (!supabase) throw new Error('PARTNER_UNAVAILABLE');
  const { data, error } = await supabase.rpc('get_operator_meeting_partner_context', { target_meeting_id: meetingId });
  if (error) throw error;
  if (!data || !Array.isArray(data.requests) || !Array.isArray(data.participants) || !/^[a-f0-9]{32}$/.test(data.revision)) throw new Error('PARTNER_CONTEXT_INVALID');
  return {
    revision: data.revision,
    requests: data.requests.map(normalizeOperatorRequest),
    participants: data.participants.map(normalizeOperatorParticipant),
  };
}

export async function saveOperatorMeetingPartnerRequest({ meetingId, requesterId, currentPartnerId, partnerId, version }) {
  if (!supabase) throw new Error('PARTNER_UNAVAILABLE');
  const { data, error } = await supabase.rpc('manage_meeting_partner_request', {
    target_meeting_id: meetingId,
    target_requester_id: requesterId,
    target_partner_id: partnerId || null,
    expected_version: version,
  });
  if (error) throw error;
  const result = Array.isArray(data) ? data[0] : data;
  if (result == null) {
    if (!partnerId && version === 0) return null;
    throw new Error('PARTNER_RESPONSE_INVALID');
  }
  const resultVersion = Number(result.request_version);
  const expectedPartnerId = partnerId || null;
  const samePartnerNoOp = currentPartnerId !== undefined && (currentPartnerId || null) === expectedPartnerId;
  const versionMatches = version === 0
    ? resultVersion === 1
    : samePartnerNoOp ? resultVersion === version : resultVersion === version + 1;
  if (typeof result !== 'object'
    || !UUID_PATTERN.test(result.meeting_id) || !UUID_PATTERN.test(result.requester_id)
    || (result.partner_id != null && !UUID_PATTERN.test(result.partner_id))
    || result.meeting_id !== meetingId || result.requester_id !== requesterId
    || (result.partner_id ?? null) !== expectedPartnerId
    || !Number.isInteger(resultVersion) || !versionMatches) throw new Error('PARTNER_RESPONSE_INVALID');
  return { ...result, request_version: resultVersion, partner_id: result.partner_id ?? null };
}

export async function createPreferredPartnerMatch({ meetingId, courtNumber, playerIds, revision }) {
  if (!supabase) throw new Error('PARTNER_UNAVAILABLE');
  const { data, error } = await supabase.rpc('create_preferred_partner_match', {
    target_meeting_id: meetingId, target_court_number: courtNumber, target_player_ids: playerIds, expected_partner_revision: revision,
  });
  if (error) throw error;
  return Array.isArray(data) ? data[0] : data;
}

export function subscribeMeetingPartners(meetingId, onChange) {
  if (!supabase) return () => {};
  meetingPartnersChannelSequence += 1;
  let channel = supabase.channel(`meeting-partners:${meetingId}:${meetingPartnersChannelSequence}`);
  for (const table of ['meeting_partner_requests', 'attendance', 'court_matches']) {
    channel = channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `meeting_id=eq.${meetingId}` }, onChange);
  }
  channel = channel.on('postgres_changes', { event: '*', schema: 'public', table: 'members' }, onChange);
  channel.subscribe();
  return () => { supabase.removeChannel(channel); };
}

export function partnerErrorMessage(error) {
  const code = String(error?.message || '');
  if (code.includes('PARTICIPATION_PLAYER_UNAVAILABLE')) return '현장 출석·휴식·종료 상태가 변경된 선수가 있습니다. 최신 상태를 확인해주세요.';
  if (['40P01', '40001'].includes(error?.code)) return '다른 운영 변경과 충돌해 저장하지 않았습니다. 최신 상태를 확인한 후 다시 시도해주세요.';
  if (code.includes('PARTNER_QUEUE_CHANGED') || code.includes('PARTNER_ACTIVE_MATCH_CONFLICT')) return '선수 또는 코트 상태가 변경됐습니다. 최신 대진을 다시 확인해주세요.';
  if (code.includes('PARTNER_OPERATOR_REQUIRED')) return '현재 경기 운영 권한이 없습니다.';
  if (code.includes('PARTNER_PLAYER_INVALID')) return '현재 참가할 수 없는 회원이 포함되어 있습니다.';
  if (code.includes('PARTNER_VERSION_CONFLICT')) return '다른 화면에서 요청이 변경됐습니다. 최신 요청을 확인 후 다시 저장해주세요.';
  if (code.includes('PARTNER_MEETING_CLOSED')) return '신청이 마감된 정모입니다. 다른 정모를 선택해주세요.';
  if (code.includes('PARTNER_SELF_REJECTED')) return '본인은 희망 파트너로 선택할 수 없습니다.';
  if (code.includes('PARTNER_REQUESTER_NOT_PARTICIPATING')) return '대상 참가자의 참석 상태가 변경됐습니다. 명단을 다시 확인해주세요.';
  if (code.includes('PARTNER_RESPONSE_INVALID') || code.includes('PARTNER_REFRESH_UNCONFIRMED')) return '저장 결과를 확인하지 못했습니다. 최신 목록을 다시 확인해주세요.';
  if (code.includes('PARTNER_NOT_PARTICIPATING') || code.includes('PARTNER_ATTENDANCE_CHANGED')) return '파트너의 참석 상태가 변경됐습니다. 명단을 다시 확인해주세요.';
  if (code.includes('PARTNER_APPLICATION_REQUIRED')) return '참석 신청 후 희망 파트너 요청을 저장해주세요.';
  if (code.includes('PARTNER_LIMIT_REACHED')) return '최대 3게임에 도달했습니다. 최신 대진을 다시 확인해주세요.';
  return '희망 파트너 서버 연결을 확인할 수 없습니다. 요청은 저장되지 않았습니다.';
}
