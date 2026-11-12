import { supabase } from "../lib/supabase";

const CHAT_TOPIC_SUFFIX = ":chat";
const CHAT_EVENT = "meeting_chat_changed";

async function rpc(name, args) {
  if (!supabase) throw new Error("MEETING_CHAT_CONNECTION_REQUIRED");
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data;
}

export async function fetchMeetingChatAccess(meetingId) {
  const data = await rpc("get_meeting_chat_access", { p_meeting_id: meetingId });
  if (!data || typeof data !== "object" || typeof data.can_read !== "boolean" || typeof data.can_write !== "boolean") {
    throw new Error("MEETING_CHAT_ACCESS_INVALID");
  }
  return data;
}

export async function fetchMeetingChatRooms() {
  const data = await rpc("list_meeting_chat_rooms", {});
  if (!Array.isArray(data)) throw new Error("MEETING_CHAT_ROOMS_INVALID");
  return data;
}

export async function fetchMeetingChatMessages({ meetingId, before = null, limit = 50 }) {
  const data = await rpc("list_meeting_chat_messages", {
    p_meeting_id: meetingId,
    p_before_created_at: before?.createdAt ?? null,
    p_before_id: before?.id ?? null,
    p_limit: limit,
  });
  if (!Array.isArray(data) || data.some((row) => !row?.id || row.meeting_id !== meetingId || !row.created_at)) {
    throw new Error("MEETING_CHAT_MESSAGES_INVALID");
  }
  return data;
}

export async function sendMeetingChatMessage({ meetingId, body, clientMessageId, messageKind = "message" }) {
  const data = await rpc("send_meeting_chat_message", {
    p_meeting_id: meetingId,
    p_body: body,
    p_client_message_id: clientMessageId,
    p_message_kind: messageKind,
  });
  if (!data?.id || !data?.created_at) throw new Error("MEETING_CHAT_SEND_INVALID");
  return data;
}

export async function markMeetingChatRead({ meetingId, lastReadAt }) {
  return rpc("mark_meeting_chat_read", { p_meeting_id: meetingId, p_last_read_at: lastReadAt });
}

export async function fetchMeetingChatUnreadCount(meetingId) {
  const data = await rpc("get_meeting_chat_unread_count", { p_meeting_id: meetingId });
  if (!Number.isInteger(data) || data < 0) throw new Error("MEETING_CHAT_UNREAD_INVALID");
  return data;
}

export async function deleteMeetingChatMessage({ meetingId, messageId }) {
  await rpc("delete_meeting_chat_message", { p_meeting_id: meetingId, p_message_id: messageId });
}

export function subscribeMeetingChat({ meetingId, onInvalidation, onStatus }) {
  if (!supabase || !meetingId) return { stop: async () => {} };
  const channel = supabase
    .channel(`meeting:${meetingId}${CHAT_TOPIC_SUFFIX}`, { config: { private: true } })
    .on("broadcast", { event: CHAT_EVENT }, onInvalidation)
    .subscribe(onStatus);
  let active = true;
  return {
    stop: async () => {
      if (!active) return;
      active = false;
      await supabase.removeChannel(channel);
    },
  };
}

export function isMeetingChatAccessLoss(error) {
  if (error?.code === "42501") return true;
  const message = String(error?.message || "");
  return message.includes("MEETING_CHAT_ACCESS_DENIED") || message.includes("MEETING_CHAT_EXPIRED");
}

export function isMeetingChatRetryable(error) {
  return error instanceof TypeError || !error?.code;
}

export function getMeetingChatErrorMessage(error) {
  if (isMeetingChatAccessLoss(error)) return "이 정모 채팅에 참여할 권한이 없거나 취소되었습니다.";
  if (error?.code === "PT429") return "메시지를 너무 빠르게 보냈어요. 잠시 후 다시 시도해주세요.";
  if (error?.code === "PT409") return "같은 전송 요청의 내용이 달라 저장하지 않았어요. 새 메시지로 다시 보내주세요.";
  if (error?.code === "55000") return "종료된 정모입니다. 채팅 기록만 확인할 수 있어요.";
  if (error?.code === "22023") return "메시지 또는 조회 요청을 다시 확인해주세요.";
  return "채팅을 처리하지 못했어요. 연결을 확인하고 다시 시도해주세요.";
}
