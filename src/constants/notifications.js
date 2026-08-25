export const NOTIFICATION_CATEGORIES = Object.freeze(["전체", "정모", "게임", "회비", "가입·게스트"]);

export const NOTIFICATION_TYPES = Object.freeze({
  joinRequestCreated: "join_request_created",
  memberApproved: "member_approved",
  guestApplicationCreated: "guest_application_created",
  guestApplicationApproved: "guest_application_approved",
  guestApplicationWaiting: "guest_application_waiting",
  guestApplicationRejected: "guest_application_rejected",
  guestWaitlistReceived: "guest_waitlist_received",
  guestSelected: "guest_selected",
  guestNotSelected: "guest_not_selected",
  guestFeeDue: "guest_fee_due",
  guestFeeConfirmationNeeded: "guest_fee_confirmation_needed",
  guestFeeReminder: "guest_fee_reminder",
  guestFeeConfirmed: "guest_fee_confirmed",
  membershipFeeDue: "membership_fee_due",
  membershipFeeOverdue: "membership_fee_overdue",
  membershipFeeConfirmed: "membership_fee_confirmed",
  courtQueueTop4: "court_queue_top4",
  courtMatchAssigned: "court_match_assigned",
  courtMatchPlayerAdded: "court_match_player_added",
  courtMatchFinished: "court_match_finished",
  announcementPublished: "announcement_published",
  meetingVoteReminder: "meeting_vote_reminder",
});

const CATEGORY_BY_TYPE = Object.freeze({
  [NOTIFICATION_TYPES.joinRequestCreated]: "가입·게스트",
  [NOTIFICATION_TYPES.memberApproved]: "가입·게스트",
  [NOTIFICATION_TYPES.guestApplicationCreated]: "가입·게스트",
  [NOTIFICATION_TYPES.guestApplicationApproved]: "가입·게스트",
  [NOTIFICATION_TYPES.guestApplicationWaiting]: "가입·게스트",
  [NOTIFICATION_TYPES.guestApplicationRejected]: "가입·게스트",
  [NOTIFICATION_TYPES.guestWaitlistReceived]: "가입·게스트",
  [NOTIFICATION_TYPES.guestSelected]: "가입·게스트",
  [NOTIFICATION_TYPES.guestNotSelected]: "가입·게스트",
  [NOTIFICATION_TYPES.guestFeeDue]: "회비",
  [NOTIFICATION_TYPES.guestFeeConfirmationNeeded]: "회비",
  [NOTIFICATION_TYPES.guestFeeReminder]: "회비",
  [NOTIFICATION_TYPES.guestFeeConfirmed]: "회비",
  [NOTIFICATION_TYPES.membershipFeeDue]: "회비",
  [NOTIFICATION_TYPES.membershipFeeOverdue]: "회비",
  [NOTIFICATION_TYPES.membershipFeeConfirmed]: "회비",
  [NOTIFICATION_TYPES.courtQueueTop4]: "게임",
  [NOTIFICATION_TYPES.courtMatchAssigned]: "게임",
  [NOTIFICATION_TYPES.courtMatchPlayerAdded]: "게임",
  [NOTIFICATION_TYPES.courtMatchFinished]: "게임",
  [NOTIFICATION_TYPES.meetingVoteReminder]: "정모",
});

const ROUTE_ALIASES = Object.freeze({
  "홈": "홈",
  "가입신청": "가입신청",
  "가입 신청 관리": "가입신청",
  join_requests: "가입신청",
  "게스트모집": "게스트모집",
  "게스트 모집": "게스트모집",
  guest_recruitment: "게스트모집",
  "회비관리": "회비관리",
  "회비 관리": "회비관리",
  fee_management: "회비관리",
  "현장모드": "현장모드",
  LiveCourt: "현장모드",
  live_court: "현장모드",
  "공지사항": "공지사항",
  announcements: "공지사항",
  announcement: "공지사항",
  "참석투표": "참석투표",
  "참석 투표": "참석투표",
  meeting_vote: "참석투표",
});

const FALLBACK_ROUTE_BY_TYPE = Object.freeze({
  [NOTIFICATION_TYPES.joinRequestCreated]: "가입신청",
  [NOTIFICATION_TYPES.memberApproved]: "홈",
  [NOTIFICATION_TYPES.guestApplicationCreated]: "게스트모집",
  [NOTIFICATION_TYPES.guestApplicationApproved]: "게스트모집",
  [NOTIFICATION_TYPES.guestApplicationWaiting]: "게스트모집",
  [NOTIFICATION_TYPES.guestApplicationRejected]: "게스트모집",
  [NOTIFICATION_TYPES.guestWaitlistReceived]: "게스트모집",
  [NOTIFICATION_TYPES.guestSelected]: "게스트모집",
  [NOTIFICATION_TYPES.guestNotSelected]: "게스트모집",
  [NOTIFICATION_TYPES.guestFeeDue]: "게스트모집",
  [NOTIFICATION_TYPES.guestFeeConfirmationNeeded]: "게스트모집",
  [NOTIFICATION_TYPES.guestFeeReminder]: "게스트모집",
  [NOTIFICATION_TYPES.guestFeeConfirmed]: "게스트모집",
  [NOTIFICATION_TYPES.membershipFeeDue]: "회비관리",
  [NOTIFICATION_TYPES.membershipFeeOverdue]: "회비관리",
  [NOTIFICATION_TYPES.membershipFeeConfirmed]: "회비관리",
  [NOTIFICATION_TYPES.courtQueueTop4]: "현장모드",
  [NOTIFICATION_TYPES.courtMatchAssigned]: "현장모드",
  [NOTIFICATION_TYPES.courtMatchPlayerAdded]: "현장모드",
  [NOTIFICATION_TYPES.courtMatchFinished]: "현장모드",
  [NOTIFICATION_TYPES.announcementPublished]: "공지사항",
  [NOTIFICATION_TYPES.meetingVoteReminder]: "참석투표",
});

const STAFF_ONLY_ROUTES = new Set(["가입신청"]);

export function getNotificationCategory(type) {
  return CATEGORY_BY_TYPE[type] || "전체";
}

export function getNotificationNavigation(notification, { isStaff = false } = {}) {
  const fallbackRoute = FALLBACK_ROUTE_BY_TYPE[notification?.type] || null;
  const requestedRoute = ROUTE_ALIASES[String(notification?.target_route || "").trim()] || fallbackRoute;
  const safeRoute = requestedRoute && (!STAFF_ONLY_ROUTES.has(requestedRoute) || isStaff)
    ? requestedRoute
    : fallbackRoute && (!STAFF_ONLY_ROUTES.has(fallbackRoute) || isStaff) ? fallbackRoute : null;
  const metadata = notification?.metadata && typeof notification.metadata === "object" ? notification.metadata : {};
  const targetId = notification?.target_id || null;
  const targetType = notification?.target_type || "";
  return {
    route: safeRoute,
    meetingId: metadata.meeting_id || (targetType === "meeting" ? targetId : null),
    guestApplicationId: metadata.guest_application_id || (targetType === "guest_application" ? targetId : null),
    courtMatchId: metadata.court_match_id || (targetType === "court_match" ? targetId : null),
    announcementId: metadata.announcement_id || (targetType === "announcement" ? targetId : null),
  };
}

export function formatNotificationRelativeTime(createdAt, now = new Date()) {
  const created = new Date(createdAt);
  if (Number.isNaN(created.getTime())) return "";
  const seconds = Math.max(0, Math.floor((now.getTime() - created.getTime()) / 1000));
  if (seconds < 60) return "방금 전";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}분 전`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}시간 전`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}일 전`;
  return new Intl.DateTimeFormat("ko-KR", {
    ...(created.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
    month: "long",
    day: "numeric",
  }).format(created);
}

export function mergeNotificationInsert(notifications, incoming) {
  if (!incoming?.id || notifications.some(({ id }) => id === incoming.id)) return notifications;
  return sortNotificationsLatestFirst([...notifications, incoming]);
}

export function sortNotificationsLatestFirst(notifications) {
  return [...notifications].sort((left, right) => {
    const byCreatedAt = String(right.created_at || "").localeCompare(String(left.created_at || ""));
    return byCreatedAt || String(right.id || "").localeCompare(String(left.id || ""));
  });
}
