self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  const payload = readPushPayload(event.data);
  event.waitUntil(self.registration.showNotification(payload.title, {
    body: payload.body,
    icon: payload.icon || "/icons/push-icon-baeruri-192.png",
    badge: payload.badge || "/icons/push-badge-baeruri-96.png",
    tag: payload.tag,
    data: payload.data,
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const notificationId = stringValue(event.notification.data?.notificationId);
  const targetUrl = new URL("/", self.location.origin);
  if (notificationId) targetUrl.searchParams.set("pushNotificationId", notificationId);
  event.waitUntil(openOrFocusApp(targetUrl.href));
});

async function openOrFocusApp(targetUrl) {
  const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  const appWindow = windows.find((client) => new URL(client.url).origin === self.location.origin);
  if (appWindow) {
    await appWindow.navigate(targetUrl);
    return appWindow.focus();
  }
  return self.clients.openWindow(targetUrl);
}

function readPushPayload(data) {
  if (!data) return { title: "TEAM BAERURI", body: "새 알림이 도착했어요.", data: {} };
  try {
    const value = data.json();
    if (typeof value === "object" && value !== null) return value;
  } catch {
    return { title: "TEAM BAERURI", body: data.text(), data: {} };
  }
  return { title: "TEAM BAERURI", body: "새 알림이 도착했어요.", data: {} };
}

function stringValue(value) {
  return typeof value === "string" ? value : "";
}
