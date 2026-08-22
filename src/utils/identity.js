export function getRealName(person) {
  return String(person?.name || "").trim();
}

export function getMemberDisplayName(person, { includeNickname = true, fallback = "이름 미확인" } = {}) {
  const realName = getRealName(person);
  const nickname = String(person?.nick || "").trim();
  if (!realName) return nickname || fallback;
  return includeNickname && nickname && nickname !== realName ? `${realName} (${nickname})` : realName;
}

export function hasRequiredMemberProfile(person, { requireExtended = false } = {}) {
  const birthYear = String(person?.birthYear || person?.birth || "").trim();
  const baseComplete = Boolean(
    getRealName(person)
    && isValidBirthYear(birthYear)
    && String(person?.level || "").trim()
    && String(person?.memberType || "").trim()
  );
  if (!requireExtended) return baseComplete;
  return baseComplete
    && isValidBirthDate(person?.birthDate || person?.birth_date)
    && ["female", "male", "여", "남"].includes(person?.gender || person?.genderCode);
}

export function isValidBirthYear(value, currentYear = new Date().getFullYear()) {
  const year = String(value || "").trim();
  return /^\d{4}$/.test(year) && Number(year) >= 1900 && Number(year) <= currentYear;
}

export function isValidBirthDate(value) {
  const date = String(value || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00`);
  const min = new Date("1900-01-01T00:00:00");
  const now = new Date();
  now.setHours(23, 59, 59, 999);
  return !Number.isNaN(parsed.getTime()) && parsed >= min && parsed <= now;
}
