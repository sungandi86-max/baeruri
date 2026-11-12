import { supabase } from '../lib/supabase';

let participationChannelSequence = 0;

export async function fetchParticipation(meetingId) {
  if (!supabase) throw new Error('PARTICIPATION_UNAVAILABLE');
  const { data, error } = await supabase.rpc('get_meeting_participation', { target_meeting_id: meetingId });
  if (error) throw error;
  if (!Array.isArray(data) || data.some((row) => !row.member_id || !['ACTIVE', 'RESTING', 'FINISHED_TODAY'].includes(row.state) || typeof row.checked_in !== 'boolean')) throw new Error('PARTICIPATION_INVALID_CONTEXT');
  return data;
}

export async function saveParticipation({ meetingId, state, version }) {
  if (!supabase) throw new Error('PARTICIPATION_UNAVAILABLE');
  const { data, error } = await supabase.rpc('set_my_meeting_participation', { target_meeting_id: meetingId, target_state: state, expected_version: version });
  if (error) throw error;
  return data;
}

export async function approveParticipationReturn({ meetingId, memberId, version }) {
  if (!supabase) throw new Error('PARTICIPATION_UNAVAILABLE');
  const { data, error } = await supabase.rpc('approve_meeting_participation_return', { target_meeting_id: meetingId, target_member_id: memberId, expected_version: version });
  if (error) throw error;
  return data;
}

export function subscribeParticipation(meetingId, onChange, onStatus) {
  if (!supabase) return () => {};
  participationChannelSequence += 1;
  let channel = supabase.channel(`participation:${meetingId}:${participationChannelSequence}`);
  for (const table of ['meeting_participation', 'attendance', 'guest_applications', 'court_matches']) {
    channel = channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `meeting_id=eq.${meetingId}` }, onChange);
  }
  channel.subscribe(onStatus);
  return () => { supabase.removeChannel(channel); };
}

export function participationError(error) {
  const code = String(error?.message || '');
  if (code.includes('PARTICIPATION_ASSIGNED')) return '진행 중 또는 확정된 경기가 있습니다. 운영진에게 교체·취소를 요청해주세요.';
  if (code.includes('PARTICIPATION_CHECKIN_REQUIRED')) return '현장 출석 확인 후 변경할 수 있습니다.';
  if (code.includes('PARTICIPATION_VERSION_CONFLICT')) return '다른 화면에서 상태가 변경됐습니다. 최신 상태를 확인해주세요.';
  if (code.includes('PARTICIPATION_CLOSED')) return '오늘 진행하는 정모에서만 변경할 수 있습니다.';
  if (['40P01', '40001'].includes(error?.code)) return '다른 운영 변경과 충돌해 저장되지 않았습니다. 최신 상태를 확인해주세요.';
  return '상태 저장을 확인하지 못했습니다. 현재 상태를 다시 확인해주세요.';
}
