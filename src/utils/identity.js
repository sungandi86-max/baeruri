export function getRealName(person) {
  return String(person?.name || "").trim();
}

export function getMemberDisplayName(person, { includeNickname = true, fallback = "이름 미확인" } = {}) {
  const realName = getRealName(person);
  const nickname = String(person?.nick || "").trim();
  if (!realName) return nickname || fallback;
  return includeNickname && nickname && nickname !== realName ? `${realName} (${nickname})` : realName;
}

export function hasRequiredMemberProfile(person) {
  return Boolean(
    getRealName(person)
    && String(person?.gender || "").trim()
    && String(person?.birth || "").trim()
    && String(person?.level || "").trim()
    && String(person?.memberType || "").trim()
  );
}
