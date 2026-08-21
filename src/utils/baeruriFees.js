export const BAERURI_FEE_POLICY = {
  sponsor: 20000,
  nonSponsor: 25000,
  guest: 13000,
  dueDay: 25,
};

export function getBaeruriMemberType(member) {
  const value = String(member?.memberType || member?.feeType || "").trim();
  if (["게스트", "게스트 회원"].includes(value)) return "게스트";
  return ["스폰", "스폰 회원", "월비"].includes(value) ? "스폰" : "미스폰";
}

export function getMemberFee(member, policy = BAERURI_FEE_POLICY) {
  const type = getBaeruriMemberType(member);
  if (type === "게스트") return 0;
  return type === "스폰" ? Number(policy.sponsor) : Number(policy.nonSponsor);
}

export function getDefaultBillingMonth(date = new Date()) {
  const nextMonth = new Date(date.getFullYear(), date.getMonth() + 1, 1);
  return `${nextMonth.getFullYear()}-${String(nextMonth.getMonth() + 1).padStart(2, "0")}`;
}

export function getFeeDueDate(month, dueDay = 25) {
  const [year, monthNumber] = String(month).split("-").map(Number);
  if (!year || !monthNumber) return null;
  return new Date(year, monthNumber - 2, dueDay);
}

export function formatKoreanDate(date) {
  if (!date || Number.isNaN(date.getTime())) return "—";
  return `${date.getMonth() + 1}월 ${date.getDate()}일`;
}

export function formatWon(amount) {
  return `${Number(amount || 0).toLocaleString("ko-KR")}원`;
}

export function getMonthLabel(month) {
  const monthNumber = Number(String(month).split("-")[1]);
  return monthNumber ? `${monthNumber}월 회비` : "회비";
}

export function getMemberFeeRecord(records, month, memberId) {
  return records.find((record) => String(record.month) === String(month) && String(record.memberId) === String(memberId));
}

export function getFeeTypeLabel(value) {
  if (["게스트", "게스트 회원"].includes(value)) return "게스트";
  return ["월비", "스폰", "스폰 회원"].includes(value) ? "스폰" : "미스폰";
}

export function getPaymentCategoryLabel(value) {
  if (value === "게스트") return "게스트비";
  return value === "월비" ? "스폰 회원 월회비" : value === "일비" ? "미스폰 회원 월회비" : value;
}
