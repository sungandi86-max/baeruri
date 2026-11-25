const AVATAR_TONES = [
  "bg-rose-100 text-rose-700",
  "bg-sky-100 text-sky-700",
  "bg-violet-100 text-violet-700",
  "bg-amber-100 text-amber-800",
  "bg-emerald-100 text-emerald-700",
  "bg-pink-100 text-pink-700",
];

// Stable per-person color; never randomize between renders.
export function getProfileAvatarTone(member) {
  const value = String(member?.id || member?.name || "배루리");
  const hash = [...value].reduce((total, char) => (total * 31 + char.charCodeAt(0)) >>> 0, 0);
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}
