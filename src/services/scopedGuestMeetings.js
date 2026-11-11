import { supabase } from '../lib/supabase';

async function rpc(name, args = {}) {
  if (!supabase) throw new Error('SCOPED_GUEST_CONNECTION_REQUIRED');
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data;
}

export function normalizeScopedGuestAdmission(row) {
  if (!row || typeof row !== 'object') return null;
  const meetingId = String(row.meeting_id || row.meeting?.id || '');
  if (!meetingId) return null;
  return {
    ...row,
    meeting_id: meetingId,
    status: row.approval_revoked_at ? 'revoked' : String(row.status || row.application_status || row.admission_status || 'pending').toLowerCase(),
    title: row.title || row.meeting_title || row.meeting?.title || '정모',
    meeting_date: row.meeting_date || row.date || row.meeting?.meeting_date || row.meeting?.date || null,
    start_time: row.start_time || row.meeting_start_time || row.meeting?.start_time || null,
    end_time: row.end_time || row.meeting_end_time || row.meeting?.end_time || null,
    place: row.place || row.location || row.meeting_location || row.meeting?.place || '',
  };
}

export async function listScopedGuestMeetings() {
  const data = await rpc('list_my_meeting_guest_admissions');
  if (!Array.isArray(data)) throw new Error('SCOPED_GUEST_MEETINGS_INVALID');
  const rows = data.map(normalizeScopedGuestAdmission);
  if (rows.some((row) => !row)) throw new Error('SCOPED_GUEST_MEETINGS_INVALID');
  return rows;
}

export async function getScopedGuestMeeting(meetingId) {
  const data = await rpc('get_my_meeting_guest_admission', { p_meeting_id: meetingId });
  if (!Array.isArray(data) || data.length !== 1) throw new Error('SCOPED_GUEST_MEETING_INVALID');
  const row = normalizeScopedGuestAdmission(data[0]);
  if (!row) throw new Error('SCOPED_GUEST_MEETING_INVALID');
  if (row.meeting_id !== meetingId) throw new Error('SCOPED_GUEST_MEETING_MISMATCH');
  return row;
}

export function scopedGuestErrorMessage(error) {
  if (error?.code === '42501') return '이 정모에 접근할 수 없거나 참가 승인이 취소되었습니다.';
  return '정모 참가 상태를 확인하지 못했어요. 잠시 후 다시 시도해주세요.';
}
