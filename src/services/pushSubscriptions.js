import { supabase } from "../lib/supabase";

const DEFAULT_VAPID_PUBLIC_KEY = "BHVMuHSQMVqvn_HcWhOZxK-siH33xHpdR9IYJgPxQzPJkMmUb36XnLt3xdB-x1KTs5HBMI-reZJXv2V3dsgItvk";
const VAPID_PUBLIC_KEY = String(import.meta.env.VITE_VAPID_PUBLIC_KEY || DEFAULT_VAPID_PUBLIC_KEY).trim();

export class PushSubscriptionError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "PushSubscriptionError";
    this.code = code;
  }
}

export function getPushCapability() {
  if (typeof window === "undefined") return { supported: false, iPhone: false, standalone: false };
  const iPhone = /iphone|ipad|ipod/i.test(window.navigator.userAgent);
  const standalone = window.matchMedia("(display-mode: standalone)").matches
    || window.navigator.standalone === true;
  const supported = "Notification" in window
    && "serviceWorker" in window.navigator
    && "PushManager" in window;
  return { supported, iPhone, standalone };
}

export function getNotificationPermission() {
  return typeof Notification === "undefined" ? "unsupported" : Notification.permission;
}

export async function registerPushServiceWorker() {
  if (!("serviceWorker" in window.navigator)) {
    throw new PushSubscriptionError("unsupported", "이 브라우저는 휴대폰 알림을 지원하지 않아요.");
  }
  await window.navigator.serviceWorker.register("/sw.js", { scope: "/" });
  return window.navigator.serviceWorker.ready;
}

export async function getCurrentPushSubscription() {
  const capability = getPushCapability();
  if (!capability.supported) return null;
  const registration = await registerPushServiceWorker();
  return registration.pushManager.getSubscription();
}

export async function fetchCurrentDevicePushState(memberId) {
  const client = requirePushClient(memberId);
  const subscription = await getCurrentPushSubscription();
  if (!subscription) return { active: false, subscription: null };
  const { data, error } = await client.from("push_subscriptions")
    .select("id, is_active")
    .eq("member_id", memberId)
    .eq("endpoint", subscription.endpoint)
    .maybeSingle();
  if (error) throw error;
  return { active: Boolean(data?.is_active), subscription };
}

export async function enablePushForCurrentDevice(memberId) {
  const client = requirePushClient(memberId);
  const capability = getPushCapability();
  if (!capability.supported) throw new PushSubscriptionError("unsupported", "이 브라우저는 휴대폰 알림을 지원하지 않아요.");
  if (capability.iPhone && !capability.standalone) {
    throw new PushSubscriptionError("ios_install_required", "iPhone에서는 홈 화면에 추가한 뒤 알림을 켤 수 있어요.");
  }
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new PushSubscriptionError(permission === "denied" ? "denied" : "dismissed", "브라우저 알림 권한이 필요해요.");
  }
  if (!VAPID_PUBLIC_KEY) throw new PushSubscriptionError("configuration", "휴대폰 알림 설정이 아직 완료되지 않았어요.");

  const registration = await registerPushServiceWorker();
  const existing = await registration.pushManager.getSubscription();
  const subscription = existing || await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
  });
  const serialized = subscription.toJSON();
  const p256dh = serialized.keys?.p256dh;
  const auth = serialized.keys?.auth;
  if (!p256dh || !auth) throw new PushSubscriptionError("invalid_subscription", "브라우저 구독 정보를 확인하지 못했어요.");

  const now = new Date().toISOString();
  const { data, error } = await client.from("push_subscriptions").upsert({
    member_id: memberId,
    endpoint: subscription.endpoint,
    p256dh,
    auth,
    user_agent: window.navigator.userAgent,
    device_label: getDeviceLabel(),
    is_active: true,
    updated_at: now,
  }, { onConflict: "endpoint" }).select("id, is_active").single();
  if (error) throw error;
  return { active: Boolean(data?.is_active), subscription };
}

export async function disablePushForCurrentDevice(memberId) {
  const client = requirePushClient(memberId);
  const subscription = await getCurrentPushSubscription();
  if (!subscription) return { active: false, subscription: null };
  const { error } = await client.from("push_subscriptions").update({
    is_active: false,
    updated_at: new Date().toISOString(),
  }).eq("member_id", memberId).eq("endpoint", subscription.endpoint);
  if (error) throw error;
  await subscription.unsubscribe();
  return { active: false, subscription: null };
}

function requirePushClient(memberId) {
  if (!supabase) throw new PushSubscriptionError("configuration", "Supabase 연결이 설정되지 않았어요.");
  if (!memberId) throw new PushSubscriptionError("identity", "로그인 회원 정보를 확인하지 못했어요.");
  return supabase;
}

function getDeviceLabel() {
  const agent = window.navigator.userAgent;
  if (/iphone|ipad|ipod/i.test(agent)) return "iPhone Safari";
  if (/android/i.test(agent)) return "Android";
  if (/windows/i.test(agent)) return "Windows";
  if (/macintosh/i.test(agent)) return "Mac";
  return "Web browser";
}

function urlBase64ToUint8Array(value) {
  const padding = "=".repeat((4 - value.length % 4) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const bytes = window.atob(base64);
  return Uint8Array.from(bytes, (character) => character.charCodeAt(0));
}
