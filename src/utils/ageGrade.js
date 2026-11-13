// Display-only age/level label. Never infer an unrecorded guest's age.
export function formatAgeGrade(person) {
  if (!person) return "";
  const level = String(person.level || person.member_level || "").trim().replace(/급$/, "");
  let age = String(person.guestAgeGroup || person.guest_age_group || "").trim();
  if (!age) {
    const year = Number(person.birthYear || person.birth_year || String(person.birthDate || person.birth_date || "").slice(0, 4));
    const currentYear = new Date().getFullYear();
    if (Number.isInteger(year) && year >= 1900 && year <= currentYear) {
      age = `${Math.floor((currentYear - year) / 10) * 10}대`;
    }
  }
  const shortAge = age.replace(/^([0-9]+)대 이상$/, "$1+").replace(/대$/, "");
  return `${shortAge}${level}`;
}
