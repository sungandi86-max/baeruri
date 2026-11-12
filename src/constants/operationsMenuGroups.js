export const OPERATIONS_MENU_GROUPS = [
  {
    id: "meeting",
    title: "정모 운영",
    icon: "calendar",
    description: "일정부터 토요일 게임과 기록까지",
    items: [
      { label: "정모 일정", targets: ["일정등록", "예약현황", "참석투표"] },
      { label: "참석 관리", targets: ["참석관리", "참석투표"], permission: "attendanceManage" },
      { label: "게임 운영", targets: ["현장모드"] },
      { label: "기록 · 결과", targets: ["통계"] },
    ],
  },
  {
    id: "guest",
    title: "게스트",
    icon: "users",
    description: "공유 초대와 참가 확인 요청 관리",
    items: [
      { label: "공유 초대 관리", targets: ["게스트모집"] },
      { label: "참가 확인 요청", targets: ["게스트모집"] },
      { label: "게스트 정산", targets: ["정산관리", "회비관리"], permission: "feeManage" },
    ],
  },
  {
    id: "members",
    title: "회원",
    icon: "users",
    description: "가입과 현재 회원 유형 관리",
    items: [
      { label: "회원 관리", targets: ["회원"], permission: "memberManage" },
      { label: "가입 승인", targets: ["가입신청"], permission: "memberManage" },
      { label: "회원 유형 관리", targets: ["회원"], permission: "memberManage" },
      { label: "회원 상태 관리", targets: ["탈퇴관리", "회원"], permission: "memberManage" },
    ],
  },
  {
    id: "fees",
    title: "회비",
    icon: "wallet",
    description: "정식 회원 월회비와 납부 현황",
    items: [
      { label: "월 회비 관리", targets: ["회비관리"], permission: "feeManage" },
      { label: "납부 현황", targets: ["회비관리"] },
      { label: "회비 설정", targets: ["회비관리"], permission: "feeManage" },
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
