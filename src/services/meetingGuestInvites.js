import { supabase } from '../lib/supabase';
async function rpc(name, args) {
  if (!supabase) throw new Error('GUEST_INVITE_CONNECTION_REQUIRED');
  const {data,error} = await supabase.rpc(name,args);
  if (error) throw error;
  return data;
}
export const meetingGuestInvites = {
  preview: (token) => rpc('preview_meeting_guest_invite',{p_token:token}),
  status: (token) => rpc('get_meeting_guest_invite_status',{p_token:token}),
  submit: (token, profile) => rpc('submit_meeting_guest_invite',{p_token:token,p_name:profile.name.trim(),p_gender:profile.gender,p_level:profile.level,p_age_group:profile.ageGroup}),
  cancel: (token) => rpc('cancel_meeting_guest_invite_application',{p_token:token}),
  list: (meetingId) => rpc('list_meeting_guest_invites',{p_meeting_id:meetingId}),
  create: (meetingId, replaceId = null) => rpc('create_meeting_guest_invite',{p_meeting_id:meetingId,p_replace_id:replaceId}),
  revoke: (inviteId) => rpc('revoke_meeting_guest_invite',{p_invite_id:inviteId}),
};
export function guestInviteError(error) {
  if (String(error?.message).includes('MEMBER_USE_APP')) return '기존 승인 회원은 앱의 정모·게스트 신청을 이용해주세요.';
  if (String(error?.message).includes('APPLICATION_CLOSED')) return '이 정모의 게스트 신청이 마감되었습니다.';
  return '초대가 만료·철회되었거나 신청할 수 없는 상태입니다. 운영진에게 확인해주세요.';
}
