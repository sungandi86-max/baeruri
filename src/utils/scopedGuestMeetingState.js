const CONFIRMED = new Set(['approved', 'attended', 'confirmed']);
const BLOCKED = new Set(['rejected', 'revoked', 'cancelled', 'canceled']);

export function isConfirmedScopedGuest(status) {
  return CONFIRMED.has(String(status || '').toLowerCase());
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
  return Math.max(0, boundary - now);
}
