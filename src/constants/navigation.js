import { ALL_ROLES, STAFF_ROLES, hasRoleAccess, isStaffRole } from "./roles";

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
  공지사항: "전체 메뉴",
};

export const OPERATIONS_MENU_GROUPS = [
  {
    id: "meeting",
    title: "정모 운영",
    icon: "calendar",
    description: "일정부터 토요일 게임과 기록까지",
    items: [
      { label: "정모 일정", targets: ["일정등록", "예약현황", "참석투표"] },
      { label: "참석 관리", targets: ["참석관리", "참석투표"] },
      { label: "게임 운영", targets: ["현장모드"] },
      { label: "기록 · 결과", targets: ["통계"] },
    ],
  },
  {
    id: "guest",
    title: "게스트",
    icon: "users",
    description: "모집, 승인과 회차별 게스트비",
    items: [
      { label: "게스트 모집", targets: ["게스트모집"] },
      { label: "신청자 관리", targets: ["게스트모집"] },
      { label: "게스트 정산", targets: ["정산관리", "회비관리"] },
    ],
  },
  {
    id: "members",
    title: "회원",
    icon: "users",
    description: "가입과 현재 회원 유형 관리",
    items: [
      { label: "회원 관리", targets: ["회원"] },
      { label: "가입 승인", targets: ["가입신청"] },
      { label: "회원 유형 관리", targets: ["회원"] },
      { label: "회원 상태 관리", targets: ["탈퇴관리", "회원"] },
    ],
  },
  {
    id: "fees",
    title: "회비",
    icon: "wallet",
    description: "정식 회원 월회비와 납부 현황",
    items: [
      { label: "월 회비 관리", targets: ["회비관리"] },
      { label: "납부 현황", targets: ["회비관리"] },
      { label: "회비 설정", targets: ["회비관리"] },
    ],
  },
  {
    id: "tournament",
    title: "자체대회",
    icon: "trophy",
    description: "별도 행사 준비와 당일 운영",
    items: [{ label: "자체대회 관리", targets: ["대회"] }],
  },
  {
    id: "operations",
    title: "운영 · 안내",
    icon: "book",
    description: "공유와 운영 안내",
    items: [
      { label: "공지사항", targets: ["공지사항"] },
      { label: "카톡 공유", targets: ["카톡공유"] },
      { label: "사용 가이드", targets: ["사용가이드"] },
      { label: "문의 / 요청", targets: ["문의/요청"] },
    ],
  },
];

export function getVisibleNavigationHubs(userRoles, surface) {
  return NAVIGATION_HUBS.filter((hub) => {
    if (surface && !hub[surface]) return false;
    return hasRoleAccess(hub.roles, userRoles);
  });
}

export function getMobileNavigationHubs(userRoles) {
  const visible = getVisibleNavigationHubs(userRoles, "mobile");
  const preferredIds = isStaffRole(userRoles)
    ? ["home", "meeting", "guest", "game", "all-menu"]
    : ["home", "meeting", "guest", "all-menu"];
  return preferredIds.map((id) => {
    const hub = visible.find((item) => item.id === id);
    if (id === "meeting" && hub && isStaffRole(userRoles)) return { ...hub, tab: "일정등록" };
    return hub;
  }).filter(Boolean);
}

export function isHubActive(hub, activeRoute) {
  return hub.routes.includes(activeRoute);
}
