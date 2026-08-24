export const REFERRAL_SOURCE_OPTIONS = [
  { value: "somoim", label: "소모임" },
  { value: "instagram", label: "인스타그램" },
  { value: "member_referral", label: "기존 회원 소개" },
  { value: "other", label: "기타" },
];

const REFERRAL_SOURCE_LABELS = Object.fromEntries(
  REFERRAL_SOURCE_OPTIONS.map((option) => [option.value, option.label]),
);

export function hasValidReferralSource(source, detail = "") {
  if (!REFERRAL_SOURCE_LABELS[source]) return false;
  const normalizedDetail = String(detail || "").trim();
  return source === "other" ? Boolean(normalizedDetail) : !normalizedDetail;
}

export function formatReferralSource(source, detail = "") {
  const label = REFERRAL_SOURCE_LABELS[source] || "미입력";
  const normalizedDetail = String(detail || "").trim();
  return source === "other" && normalizedDetail ? `${label} · ${normalizedDetail}` : label;
}
