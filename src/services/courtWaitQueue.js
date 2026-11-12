import { supabase } from "../lib/supabase";

let courtWaitQueueChannelSequence = 0;

const QUEUE_RPC = Object.freeze({
  get: "get_court_wait_queue",
  add: "add_court_wait_queue_member",
  remove: "remove_court_wait_queue_member",
  pause: "set_court_wait_queue_paused",
  move: "move_court_wait_queue_member",
  sync: "sync_court_wait_queue",
});

export async function fetchCourtWaitQueue(meetingId) {
  return callQueueRpc(QUEUE_RPC.get, { target_meeting_id: meetingId });
}

export async function addCourtWaitQueueMember(meetingId, memberId) {
  return callQueueRpc(QUEUE_RPC.add, {
    target_meeting_id: meetingId,
    target_member_id: memberId,
  });
}

export async function removeCourtWaitQueueMember(meetingId, memberId) {
  return callQueueRpc(QUEUE_RPC.remove, {
    target_meeting_id: meetingId,
    target_member_id: memberId,
  });
}

export async function setCourtWaitQueuePaused(meetingId, memberId, paused) {
  return callQueueRpc(QUEUE_RPC.pause, {
    target_meeting_id: meetingId,
    target_member_id: memberId,
    target_paused: paused,
  });
}

export async function moveCourtWaitQueueMember(meetingId, memberId, position) {
  return callQueueRpc(QUEUE_RPC.move, {
    target_meeting_id: meetingId,
    target_member_id: memberId,
    target_position: position,
  });
}

export async function syncCourtWaitQueue(meetingId, memberIds) {
  return callQueueRpc(QUEUE_RPC.sync, {
    target_meeting_id: meetingId,
    target_member_ids: memberIds,
  });
}

export function subscribeToCourtWaitQueue({ meetingId, onChange, onStatus }) {
  if (!supabase || !meetingId) return null;
  courtWaitQueueChannelSequence += 1;
  const channel = supabase.channel(`court-wait-queue:${meetingId}:${courtWaitQueueChannelSequence}`);
  channel.on(
    "postgres_changes",
    {
      event: "*",
      schema: "public",
      table: "court_wait_queue",
      filter: `meeting_id=eq.${meetingId}`,
    },
    onChange,
  );
  return channel.subscribe(onStatus);
}

export function removeCourtWaitQueueChannel(channel) {
  if (!supabase || !channel) return Promise.resolve();
  return supabase.removeChannel(channel);
}

export function normalizeCourtWaitQueueRows(rows) {
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((row) => row?.member_id && ["waiting", "paused"].includes(row.status))
    .map((row) => ({
      meeting_id: String(row.meeting_id),
      member_id: String(row.member_id),
      queue_position: Number(row.queue_position),
      status: row.status,
      joined_at: row.joined_at || null,
      updated_at: row.updated_at || null,
      member_name: row.member_name || "",
      member_level: row.member_level || "",
    }))
    .sort((a, b) => a.queue_position - b.queue_position || a.member_id.localeCompare(b.member_id));
}

export function resolveCanonicalQueueMemberId({ identity, members, approvedMembers }) {
  const identityId = String(identity || "");
  if (!isUuid(identityId)) return null;
  const member = members.find((item) => String(item.id) === identityId);
  const memberId = String(member?.supabaseMember?.id || member?.id || "");
  const isApprovedMember = approvedMembers.some((item) => String(item.id) === identityId);
  return memberId === identityId || isApprovedMember ? identityId : null;
}

async function callQueueRpc(name, args) {
  if (!supabase) throw new Error("Supabase client is not configured");
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return normalizeCourtWaitQueueRows(data);
}

function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(value || ""));
}
