import "@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "@supabase/supabase-js";
// @deno-types="npm:@types/web-push@3.6.4"
import webpush from "npm:web-push@3.6.7";

const PUSH_TYPES = new Set([
  "court_match_assigned",
  "court_match_player_added",
  "court_queue_top4",
  "announcement_published",
  "meeting_vote_reminder",
  "guest_waitlist_received",
  "guest_selected",
  "guest_not_selected",
  "guest_fee_due",
  "guest_fee_reminder",
  "guest_fee_confirmed",
]);

interface NotificationRow {
  id: string;
  recipient_member_id: string;
  type: string;
  title: string;
  message: string | null;
  target_type: string | null;
  target_id: string | null;
  target_route: string | null;
  metadata: unknown;
}

interface PushSubscriptionRow {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

interface DeliveryResult {
  subscriptionId: string;
  status: "sent" | "failed" | "expired" | "skipped";
}

Deno.serve(async (request) => {
  if (request.method !== "POST") return jsonResponse({ error: "method_not_allowed" }, 405);

  const body = await readJson(request);
  const notificationId = getNotificationId(body);
  if (!notificationId) return jsonResponse({ error: "invalid_notification_id" }, 400);

  const configuration = getConfiguration();
  if (!configuration.ok) return jsonResponse({ error: configuration.error }, 503);

  webpush.setVapidDetails(
    configuration.vapidSubject,
    configuration.vapidPublicKey,
    configuration.vapidPrivateKey,
  );

  const admin = createClient(configuration.supabaseUrl, configuration.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: notificationData, error: notificationError } = await admin
    .from("notifications")
    .select("id, recipient_member_id, type, title, message, target_type, target_id, target_route, metadata")
    .eq("id", notificationId)
    .maybeSingle();

  if (notificationError) return jsonResponse({ error: "notification_lookup_failed" }, 500);
  if (!notificationData) return jsonResponse({ error: "notification_not_found" }, 404);

  const notification = toNotificationRow(notificationData);
  if (!notification || !PUSH_TYPES.has(notification.type)) {
    return jsonResponse({ delivered: 0, skipped: true });
  }

  const { data: subscriptionData, error: subscriptionError } = await admin
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("member_id", notification.recipient_member_id)
    .eq("is_active", true);

  if (subscriptionError) return jsonResponse({ error: "subscription_lookup_failed" }, 500);
  const subscriptions = (subscriptionData || []).map(toPushSubscriptionRow).filter(isPushSubscriptionRow);
  const payload = JSON.stringify(buildPayload(notification));

  const results = await Promise.all(subscriptions.map((subscription) => (
    deliverPush(admin, notification, subscription, payload)
  )));

  return jsonResponse({
    notificationId: notification.id,
    delivered: results.filter(({ status }) => status === "sent").length,
    expired: results.filter(({ status }) => status === "expired").length,
    failed: results.filter(({ status }) => status === "failed").length,
    skipped: results.filter(({ status }) => status === "skipped").length,
  });
});

async function deliverPush(
  admin: ReturnType<typeof createClient>,
  notification: NotificationRow,
  subscription: PushSubscriptionRow,
  payload: string,
): Promise<DeliveryResult> {
  const { data: delivery, error: claimError } = await admin
    .from("push_delivery_log")
    .insert({ notification_id: notification.id, subscription_id: subscription.id, status: "processing" })
    .select("id")
    .maybeSingle();

  if (claimError?.code === "23505") return { subscriptionId: subscription.id, status: "skipped" };
  if (claimError || !delivery?.id) return { subscriptionId: subscription.id, status: "failed" };

  try {
    const response = await webpush.sendNotification({
      endpoint: subscription.endpoint,
      keys: { p256dh: subscription.p256dh, auth: subscription.auth },
    }, payload, { TTL: 60 * 60, urgency: "high" });

    const now = new Date().toISOString();
    await Promise.all([
      admin.from("push_delivery_log").update({
        status: "sent",
        provider_status: response.statusCode,
        delivered_at: now,
        updated_at: now,
      }).eq("id", delivery.id),
      admin.from("push_subscriptions").update({ last_used_at: now, updated_at: now }).eq("id", subscription.id),
    ]);
    return { subscriptionId: subscription.id, status: "sent" };
  } catch (error) {
    const providerStatus = getStatusCode(error);
    const expired = providerStatus === 404 || providerStatus === 410;
    const now = new Date().toISOString();
    await admin.from("push_delivery_log").update({
      status: expired ? "expired" : "failed",
      provider_status: providerStatus,
      error_code: getErrorCode(error),
      updated_at: now,
    }).eq("id", delivery.id);
    if (expired) {
      await admin.from("push_subscriptions").update({ is_active: false, updated_at: now }).eq("id", subscription.id);
    }
    return { subscriptionId: subscription.id, status: expired ? "expired" : "failed" };
  }
}

function buildPayload(notification: NotificationRow) {
  const metadata = toRecord(notification.metadata);
  return {
    title: getPushTitle(notification),
    body: notification.message || notification.title,
    icon: "/icons/push-icon-baeruri-192.png",
    badge: "/icons/push-badge-baeruri-96.png",
    tag: `baeruri:${notification.id}`,
    data: {
      route: notification.target_route,
      targetType: notification.target_type,
      targetId: notification.target_id,
      notificationId: notification.id,
      meetingId: stringValue(metadata.meeting_id),
      courtMatchId: stringValue(metadata.court_match_id),
      announcementId: stringValue(metadata.announcement_id),
    },
  };
}

function getPushTitle(notification: NotificationRow) {
  if (notification.type === "court_match_assigned") return "경기 입장 안내";
  if (notification.type === "court_match_player_added") return "경기 참가 안내";
  if (notification.type === "announcement_published") return "새 공지사항";
  return notification.title;
}

function getConfiguration() {
  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const serviceRoleKey = getServiceRoleKey();
  const vapidPublicKey = Deno.env.get("VAPID_PUBLIC_KEY") || "";
  const vapidPrivateKey = Deno.env.get("VAPID_PRIVATE_KEY") || "";
  const vapidSubject = Deno.env.get("VAPID_SUBJECT") || "";
  if (!supabaseUrl || !serviceRoleKey) return { ok: false, error: "supabase_server_configuration_missing" };
  if (!vapidPublicKey || !vapidPrivateKey || !vapidSubject) return { ok: false, error: "vapid_configuration_missing" };
  return { ok: true, supabaseUrl, serviceRoleKey, vapidPublicKey, vapidPrivateKey, vapidSubject };
}

function getServiceRoleKey() {
  const legacyKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (legacyKey) return legacyKey;
  const encodedKeys = Deno.env.get("SUPABASE_SECRET_KEYS") || "";
  if (!encodedKeys) return "";
  try {
    const values = toRecord(JSON.parse(encodedKeys));
    return stringValue(values.default);
  } catch {
    return "";
  }
}

async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

function getNotificationId(value: unknown) {
  const body = toRecord(value);
  const directId = stringValue(body.notification_id);
  if (isUuid(directId)) return directId;
  const record = toRecord(body.record);
  const webhookId = stringValue(record.id);
  return isUuid(webhookId) ? webhookId : "";
}

function toNotificationRow(value: unknown): NotificationRow | null {
  const row = toRecord(value);
  const id = stringValue(row.id);
  const recipientMemberId = stringValue(row.recipient_member_id);
  const type = stringValue(row.type);
  const title = stringValue(row.title);
  if (!id || !recipientMemberId || !type || !title) return null;
  return {
    id,
    recipient_member_id: recipientMemberId,
    type,
    title,
    message: nullableString(row.message),
    target_type: nullableString(row.target_type),
    target_id: nullableString(row.target_id),
    target_route: nullableString(row.target_route),
    metadata: row.metadata,
  };
}

function toPushSubscriptionRow(value: unknown): PushSubscriptionRow | null {
  const row = toRecord(value);
  const id = stringValue(row.id);
  const endpoint = stringValue(row.endpoint);
  const p256dh = stringValue(row.p256dh);
  const auth = stringValue(row.auth);
  return id && endpoint && p256dh && auth ? { id, endpoint, p256dh, auth } : null;
}

function isPushSubscriptionRow(value: PushSubscriptionRow | null): value is PushSubscriptionRow {
  return value !== null;
}

function toRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value));
}

function stringValue(value: unknown) {
  return typeof value === "string" ? value : "";
}

function nullableString(value: unknown) {
  return typeof value === "string" ? value : null;
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function getStatusCode(error: unknown) {
  if (typeof error !== "object" || error === null) return null;
  const value = Reflect.get(error, "statusCode");
  return typeof value === "number" ? value : null;
}

function getErrorCode(error: unknown) {
  if (typeof error !== "object" || error === null) return "push_delivery_failed";
  const value = Reflect.get(error, "code");
  return typeof value === "string" ? value.slice(0, 120) : "push_delivery_failed";
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
