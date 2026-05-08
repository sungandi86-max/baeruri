export function getGuestDisplayName(id, guestDetails) {
  const key = String(id);
  if (key.startsWith("게스트:")) return key;
  if (key.startsWith("guest-")) {
    const guest = guestDetails?.[key];
    return guest?.name ? `게스트:${guest.name}` : "게스트";
  }
  return key;
}
