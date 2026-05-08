export const allTabs = [
  { name: "홈", roles: ["회원", "운영진", "일정담당", "회비담당", "대표운영진"] },
  { name: "참석투표", roles: ["회원", "운영진", "일정담당", "회비담당", "대표운영진"] },
  { name: "가입링크", roles: ["대표운영진"] },
  { name: "회원", roles: ["운영진", "대표운영진"] },
  { name: "가입신청", roles: ["운영진", "대표운영진"] },
  { name: "예약현황", roles: ["운영진", "일정담당", "대표운영진"] },
  { name: "일정등록", roles: ["운영진", "일정담당", "대표운영진"] },
  { name: "회비관리", roles: ["회비담당", "대표운영진"] },
  { name: "정산관리", roles: ["운영진", "회비담당", "대표운영진"] },
  { name: "카톡공유", roles: ["운영진", "일정담당", "회비담당", "대표운영진"] },
  { name: "참석관리", roles: ["운영진", "일정담당", "대표운영진"] },
  { name: "자동대진", roles: ["운영진", "일정담당", "대표운영진"] },
  { name: "현장모드", roles: ["운영진", "일정담당", "대표운영진"] },
  { name: "탈퇴관리", roles: ["대표운영진"] },
  { name: "통계", roles: ["운영진", "회비담당", "일정담당", "대표운영진"] },
  { name: "DB설계", roles: ["대표운영진"] },
  { name: "Supabase연결", roles: ["대표운영진"] },
  { name: "사용가이드", roles: ["회원", "운영진", "일정담당", "회비담당", "대표운영진"] },
  { name: "문의/요청", roles: ["회원", "운영진", "일정담당", "회비담당", "대표운영진"] },
];

export function hasRoleAccess(tabRoles, userRoles) {
  return tabRoles.some((role) => userRoles.includes(role));
}
