export const MEMBER_ROLE = "회원";
export const OPERATOR_ROLE = "운영진";
export const CLUB_LEADER_ROLE = "모임장";
export const ALL_ROLES = [MEMBER_ROLE, OPERATOR_ROLE];
export const STAFF_ROLES = [OPERATOR_ROLE];

const REPRESENTATIVE_OPERATOR_ROLES = new Set([CLUB_LEADER_ROLE, "대표운영진", "representative_operator"]);
const OPERATOR_ROLES = new Set([OPERATOR_ROLE, "일정담당", "회비담당", "operator", ...REPRESENTATIVE_OPERATOR_ROLES]);

export const allTabs = [
  { name: "홈", roles: ALL_ROLES },
  { name: "내정보", roles: ALL_ROLES },
  { name: "마이페이지", roles: ALL_ROLES },
  { name: "팀원", roles: ALL_ROLES },
  { name: "참석투표", roles: ALL_ROLES },
  { name: "게스트모집", roles: ALL_ROLES },
  { name: "공지사항", roles: ALL_ROLES },
  { name: "게시판", roles: ALL_ROLES },
  { name: "운동", roles: ALL_ROLES },
  { name: "가입링크", roles: STAFF_ROLES },
  { name: "회원", roles: STAFF_ROLES },
  { name: "가입신청", roles: STAFF_ROLES },
  { name: "예약현황", roles: STAFF_ROLES },
  { name: "일정등록", roles: STAFF_ROLES },
  { name: "회비관리", roles: ALL_ROLES },
  { name: "정산관리", roles: STAFF_ROLES },
  { name: "카톡공유", roles: STAFF_ROLES },
  { name: "참석관리", roles: STAFF_ROLES },
  { name: "자동대진", roles: STAFF_ROLES },
  { name: "대회", roles: STAFF_ROLES },
  { name: "현장모드", roles: ALL_ROLES },
  { name: "정모채팅", roles: ALL_ROLES, hidden: true },
  { name: "탈퇴관리", roles: STAFF_ROLES },
  { name: "통계", roles: STAFF_ROLES },
  { name: "DB설계", roles: STAFF_ROLES },
  { name: "Supabase연결", roles: STAFF_ROLES },
  { name: "사용가이드", roles: ALL_ROLES },
  { name: "문의/요청", roles: ALL_ROLES },
];

export function normalizeUserRoles(userRoles) {
  const roles = Array.isArray(userRoles) ? userRoles : [userRoles];
  return roles.some((role) => OPERATOR_ROLES.has(role)) ? [OPERATOR_ROLE] : [MEMBER_ROLE];
}

export function isStaffRole(userRoles) {
  return normalizeUserRoles(userRoles).some((role) => STAFF_ROLES.includes(role));
}

export function isRepresentativeOperatorRole(userRoles) {
  const roles = Array.isArray(userRoles) ? userRoles : [userRoles];
  return roles.some((role) => REPRESENTATIVE_OPERATOR_ROLES.has(role));
}

export function hasRoleAccess(tabRoles, userRoles) {
  const normalizedUserRoles = normalizeUserRoles(userRoles);
  return tabRoles.some((role) => {
    const normalizedRole = normalizeRequiredRole(role);
    return normalizedRole !== null && normalizedUserRoles.includes(normalizedRole);
  });
}

function normalizeRequiredRole(role) {
  if (OPERATOR_ROLES.has(role)) return OPERATOR_ROLE;
  if (role === MEMBER_ROLE || role === "member") return MEMBER_ROLE;
  return null;
}
