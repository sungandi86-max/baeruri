export function guestInviteToken(pathname) {
  return /^\/guest\/invite\/([0-9a-f]{64})\/?$/.exec(String(pathname || ''))?.[1] || '';
}
export function guestInviteRedirect(origin, returnPath) {
  const token = guestInviteToken(returnPath);
  return `${origin}${token ? `/guest/invite/${token}` : '/'}`;
}
