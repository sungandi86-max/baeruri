import { supabase } from "../lib/supabase";
import { mergeNotificationInsert, sortNotificationsLatestFirst } from "../constants/notifications";

export { mergeNotificationInsert, sortNotificationsLatestFirst };

const NOTIFICATION_SELECT = `
  id, recipient_member_id, actor_member_id, type, title, message,
  target_type, target_id, target_route, metadata, dedupe_key, read_at, created_at
`;

let notificationsChannelSequence = 0;

export class NotificationMutationError extends Error {
  constructor(message) {
    super(message);
    this.name = "NotificationMutationError";
  }
}

export async function fetchNotifications(recipientMemberId) {
  const client = requireNotificationClient(recipientMemberId);
  const { data, error } = await client.from("notifications").select(NOTIFICATION_SELECT)
    .eq("recipient_member_id", recipientMemberId).order("created_at", { ascending: false });
  if (error) throw error;
  return sortNotificationsLatestFirst(data || []);
}

export async function markNotificationAsRead(notificationId, recipientMemberId) {
  const client = requireNotificationClient(recipientMemberId);
  if (!notificationId) throw new NotificationMutationError("알림 ID가 필요해요.");
  const { data, error } = await client.rpc("mark_notification_read", { target_notification_id: notificationId });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.id) throw new NotificationMutationError("읽음 처리할 알림을 찾지 못했어요.");
  return row;
}

export async function markAllNotificationsAsRead(recipientMemberId) {
  const client = requireNotificationClient(recipientMemberId);
  const { data, error } = await client.rpc("mark_all_notifications_read");
  if (error) throw error;
  return Number.isInteger(data) ? data : Number(data || 0);
}

export function subscribeToNotificationInserts({ recipientMemberId, onInsert, onStatus }) {
  const client = requireNotificationClient(recipientMemberId);
  notificationsChannelSequence += 1;
  const channel = client.channel(`notifications:${recipientMemberId}:${notificationsChannelSequence}`);
  channel.on("postgres_changes", {
    event: "INSERT",
    schema: "public",
    table: "notifications",
    filter: `recipient_member_id=eq.${recipientMemberId}`,
  }, ({ new: notification }) => onInsert(notification));
  return channel.subscribe(onStatus);
}

export function removeNotificationsChannel(channel) {
  if (!supabase || !channel) return Promise.resolve();
  return supabase.removeChannel(channel);
}

function requireNotificationClient(recipientMemberId) {
  if (!supabase) throw new NotificationMutationError("Supabase 알림 연결이 설정되지 않았어요.");
  if (!recipientMemberId) throw new NotificationMutationError("알림 수신 회원 ID가 필요해요.");
  return supabase;
}
