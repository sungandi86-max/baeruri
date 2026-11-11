const CONFIRMED = new Set(['approved', 'attended', 'confirmed']);
const BLOCKED = new Set(['rejected', 'revoked', 'cancelled', 'canceled']);
const ACCESS_RETRY_FLOOR_MS = 30_000;
const ACCESS_RETRY_CAP_MS = 15 * 60_000;

export function isConfirmedScopedGuest(status) {
  return CONFIRMED.has(String(status || '').toLowerCase());
}

export function scopedGuestAdmissionLabel(status) {
  const value = String(status || '').toLowerCase();
  if (BLOCKED.has(value)) return '참가 승인이 취소되었어요';
  if (CONFIRMED.has(value)) return '참석 확정';
  return '운영진 확인을 기다리고 있어요';
}

export function scopedGuestChatView(status, access) {
  const value = String(status || '').toLowerCase();
  if (BLOCKED.has(value)) return 'blocked';
  if (!CONFIRMED.has(value)) return 'waiting';
  if (access?.can_read === true) return 'chat';
  if (access?.reason === 'guest_window_not_open') return 'preopen';
  return 'unavailable';
}

export function scopedGuestAccessRefreshDelay(access, now = Date.now()) {
  if (access?.can_read || access?.reason !== 'guest_window_not_open') return null;
  const boundary = Date.parse(String(access.opens_at || ''));
  if (!Number.isFinite(boundary)) return null;
  const remaining = boundary - now;
  if (remaining <= 0) return ACCESS_RETRY_FLOOR_MS;
  return Math.min(remaining, ACCESS_RETRY_CAP_MS);
}
