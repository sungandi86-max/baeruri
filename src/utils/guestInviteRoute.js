export function guestInviteToken(pathname) {
  return /^\/guest\/invite\/([0-9a-f]{64})\/?$/.exec(String(pathname || ''))?.[1] || '';
}

export function scopedGuestRoute(pathname) {
  const value = String(pathname || '');
  if (value === '/guest/meetings' || value === '/guest/meetings/') return { kind: 'list' };
  const match = /^\/guest\/meeting\/([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\/?$/i.exec(value);
  return match ? { kind: 'detail', meetingId: match[1].toLowerCase() } : null;
}

export function guestInviteRedirect(origin, returnPath) {
  const token = guestInviteToken(returnPath);
  const scoped = scopedGuestRoute(returnPath);
  const safePath = token ? `/guest/invite/${token}` : scoped?.kind === 'list' ? '/guest/meetings' : scoped?.kind === 'detail' ? `/guest/meeting/${scoped.meetingId}` : '/';
  return `${origin}${safePath}`;
}
