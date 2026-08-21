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
  const birthYear = String(person?.birthYear || person?.birth || "").trim();
  return Boolean(
    getRealName(person)
    && isValidBirthYear(birthYear)
    && String(person?.level || "").trim()
    && String(person?.memberType || "").trim()
  );
}

export function isValidBirthYear(value, currentYear = new Date().getFullYear()) {
  const year = String(value || "").trim();
  return /^\d{4}$/.test(year) && Number(year) >= 1900 && Number(year) <= currentYear;
}
