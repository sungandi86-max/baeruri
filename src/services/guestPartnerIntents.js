import { supabase } from '../lib/supabase';

function requireClient() {
  if (!supabase) throw new Error('PARTNER_UNAVAILABLE');
  return supabase;
}

export async function fetchGuestPartnerIntents(meetingId) {
  const { data, error } = await requireClient().rpc('get_meeting_guest_partner_intents', { target_meeting_id: meetingId });
  if (error) throw error;
  if (!Array.isArray(data)) throw new Error('PARTNER_GUEST_INTENTS_INVALID');
  return data;
}

export async function setGuestPartnerIntent({ meetingId, guestName, version }) {
  const { data, error } = await requireClient().rpc('set_meeting_guest_partner_intent', {
    target_meeting_id: meetingId,
    target_guest_name: guestName || null,
    expected_version: version,
  });
  if (error) throw error;
  return data;
}

export async function resolveGuestPartnerIntent({ meetingId, requesterId, guestId, intentVersion, partnerVersion }) {
  const { data, error } = await requireClient().rpc('resolve_meeting_guest_partner_intent', {
    target_meeting_id: meetingId,
    target_requester_id: requesterId,
    target_guest_member_id: guestId,
    expected_intent_version: intentVersion,
    expected_partner_version: partnerVersion,
  });
  if (error) throw error;
  return data;
}

export async function dismissGuestPartnerIntent({ meetingId, requesterId, intentVersion }) {
  const { data, error } = await requireClient().rpc('dismiss_meeting_guest_partner_intent', {
    target_meeting_id: meetingId,
    target_requester_id: requesterId,
    expected_intent_version: intentVersion,
  });
  if (error) throw error;
  return data;
}
