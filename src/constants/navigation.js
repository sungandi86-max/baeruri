import { ALL_ROLES, STAFF_ROLES, hasRoleAccess, isStaffRole } from "./roles";
import { OPERATIONS_MENU_GROUPS } from "./operationsMenuGroups";

export { OPERATIONS_MENU_GROUPS };

// Visible TEAM BAERURI business hubs. Legacy route ids stay in `routes`
// only so saved links and internal dispatch keep working.
export const NAVIGATION_HUBS = [
  {
    id: "home",
    label: "홈",
    icon: "home",
    tab: "홈",
    routes: ["홈"],
    roles: ALL_ROLES,
    mobile: true,
    desktop: true,
    moreMenu: false,
    description: "이번 주 정모와 핵심 일정",
  },
  {
    id: "meeting",
    label: "정모 운영",
    mobileLabel: "정모",
    icon: "calendar",
    tab: "현장모드",
    routes: ["현장모드", "자동대진", "정모상세", "참석투표", "일정등록", "참석관리", "예약현황", "카톡공유"],
    roles: ALL_ROLES,
    mobile: true,
    desktop: true,
    moreMenu: true,
    description: "일정, 참석, 게임과 기록",
  },
  {
    id: "game",
    label: "게임 운영",
    mobileLabel: "게임",
    icon: "activity",
    tab: "현장모드",
    routes: ["현장모드", "자동대진"],
    roles: STAFF_ROLES,
    mobile: true,
    desktop: false,
    moreMenu: false,
    description: "현재 코트와 현장 대진 운영",
  },
  {
    id: "guest",
    label: "게스트 모집",
    mobileLabel: "게스트",
    icon: "users",
    tab: "게스트모집",
    routes: ["게스트모집"],
    roles: ALL_ROLES,
    mobile: true,
    desktop: true,
    moreMenu: true,
    description: "회차별 모집과 승인",
  },
  {
    id: "board",
    label: "게시판",
    icon: "book",
    tab: "게시판",
    routes: ["게시판", "공지사항"],
    roles: ALL_ROLES,
    mobile: true,
    desktop: true,
    memberNavigation: true,
    moreMenu: true,
    description: "공지와 팀 소식",
  },
  {
    id: "exercise",
    label: "운동",
    icon: "activity",
    tab: "운동",
    routes: ["운동"],
    roles: ALL_ROLES,
    mobile: true,
    desktop: true,
    memberNavigation: true,
    moreMenu: true,
    description: "내 정모 경기 기록",
  },
  {
    id: "profile",
    label: "마이페이지",
    icon: "heart",
    tab: "마이페이지",
    routes: ["마이페이지", "내정보"],
    roles: ALL_ROLES,
    mobile: true,
    desktop: true,
    memberNavigation: true,
    moreMenu: false,
    description: "내 프로필과 활동 요약",
  },
  {
    id: "fees",
    label: "회비 관리",
    mobileLabel: "회비",
    icon: "wallet",
    tab: "회비관리",
    routes: ["회비관리", "정산관리"],
    roles: STAFF_ROLES,
    mobile: true,
    desktop: true,
    moreMenu: true,
    description: "월회비와 납부 현황",
  },
  {
    id: "members",
    label: "회원 관리",
    icon: "users",
    tab: "회원",
    routes: ["회원", "가입신청", "가입링크", "탈퇴관리"],
    roles: STAFF_ROLES,
    mobile: false,
    desktop: true,
    moreMenu: true,
    description: "가입, 유형과 상태 관리",
  },
  {
    id: "tournament",
    label: "자체대회",
    icon: "trophy",
    tab: "대회",
    routes: ["대회"],
    roles: STAFF_ROLES,
    mobile: true,
    desktop: true,
    moreMenu: true,
    description: "별도 행사 운영",
  },
  {
    id: "stats",
    label: "기록 · 통계",
    icon: "chart",
    tab: "통계",
    routes: ["통계"],
    roles: STAFF_ROLES,
    mobile: false,
    desktop: true,
    moreMenu: true,
    description: "정모, 회원, 회비 요약",
  },
  {
    id: "all-menu",
    label: "전체 메뉴",
    mobileLabel: "전체",
    icon: "menu",
    tab: "더보기",
    routes: ["더보기", "내정보", "팀원", "공지사항", "사용가이드", "문의/요청", "DB설계", "Supabase연결"],
    roles: ALL_ROLES,
    mobile: true,
    desktop: true,
    moreMenu: false,
    description: "권한별 전체 진입점",
  },
];

export const LEGACY_ROUTE_REPLACEMENTS = {
  참석투표: "정모 운영",
  예약현황: "정모 운영",
  일정등록: "정모 운영",
  참석관리: "정모 운영",
  현장모드: "정모 운영",
  자동대진: "정모 운영",
  정산관리: "회비 관리",
  카톡공유: "정모 운영",
  탈퇴관리: "회원 관리",
  DB설계: "전체 메뉴",
  Supabase연결: "전체 메뉴",
  공지사항: "게시판",
  내정보: "마이페이지",
};

export function getVisibleNavigationHubs(userRoles, surface, currentMember = null) {
  const staff = isStaffRole(userRoles);
  return NAVIGATION_HUBS.filter((hub) => {
    if (surface && !hub[surface]) return false;
    if (surface === "desktop" && staff && hub.memberNavigation) return false;
    return hasRoleAccess(hub.roles, userRoles);
  });
}

export function getMobileNavigationHubs(userRoles, currentMember = null) {
  const visible = getVisibleNavigationHubs(userRoles, "mobile", currentMember);
  const preferredIds = isStaffRole(userRoles)
    ? ["home", "meeting", "guest", "game", "all-menu"]
    : getMemberNavigationIds(currentMember);
  return preferredIds.map((id) => {
    const hub = visible.find((item) => item.id === id);
    if (id === "meeting" && hub && isStaffRole(userRoles)) return { ...hub, tab: "일정등록" };
    return hub;
  }).filter(Boolean);
}

export function isHubActive(hub, activeRoute) {
  return hub.routes.includes(activeRoute);
}

function getMemberNavigationIds(currentMember) {
  return getCurrentMemberType(currentMember) === "guest"
    ? ["home", "guest", "board", "exercise", "profile"]
    : ["home", "board", "exercise", "profile"];
}

function getCurrentMemberType(currentMember) {
  const value = currentMember?.memberType || currentMember?.supabaseMember?.member_type || currentMember?.member_type || currentMember?.feeType || currentMember?.memberTypeLabel || "";
  if (["guest", "게스트"].includes(value)) return "guest";
  if (["non_sponsor", "미스폰"].includes(value)) return "non_sponsor";
  return "sponsor";
}
