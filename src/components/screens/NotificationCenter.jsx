import React, { useMemo, useState } from "react";
import {
  formatNotificationRelativeTime,
  getNotificationCategory,
  getNotificationNavigation,
  NOTIFICATION_CATEGORIES,
} from "../../constants/notifications";
import { Icon } from "../ui/Icon";

const ICON_BY_CATEGORY = Object.freeze({
  "정모": "calendar",
  "게임": "trophy",
  "회비": "wallet",
  "가입·게스트": "users",
});

const ICON_BY_TYPE = Object.freeze({
  announcement_published: "megaphone",
  join_request_created: "userPlus",
  member_approved: "userCheck",
  guest_application_created: "users",
  guest_application_approved: "userCheck",
  guest_application_waiting: "users",
  guest_application_rejected: "users",
  guest_waitlist_received: "users",
  guest_selected: "userCheck",
  guest_not_selected: "users",
  guest_fee_due: "wallet",
  guest_fee_confirmation_needed: "wallet",
  guest_fee_reminder: "wallet",
  guest_fee_confirmed: "wallet",
  membership_fee_due: "wallet",
  membership_fee_overdue: "wallet",
  membership_fee_confirmed: "wallet",
  court_queue_top4: "trophy",
  court_match_assigned: "trophy",
  court_match_player_added: "userPlus",
  court_match_finished: "trophy",
});

export function NotificationCenter({ directory, isStaff = false, onNavigate }) {
  const [category, setCategory] = useState("전체");
  const visibleNotifications = useMemo(() => (
    category === "전체"
      ? directory.notifications
      : directory.notifications.filter((notification) => getNotificationCategory(notification.type) === category)
  ), [category, directory.notifications]);

  const openNotification = (notification) => {
    const navigate = () => onNavigate(notification);
    return directory.markAsRead(notification.id).then(navigate, navigate);
  };

  const markAll = () => {
    void directory.markAllAsRead().then(() => undefined, () => undefined);
  };

  return (
    <section aria-labelledby="notification-center-title" className="mx-auto w-full max-w-4xl">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-baeruri-pink-strong">내 소식</p>
          <h1 id="notification-center-title" className="mt-0.5 font-baeruri-display text-[22px] leading-tight sm:text-[24px]">알림센터</h1>
          <p className="mt-1 break-keep text-[13px] leading-5 text-baeruri-secondary sm:text-sm">정모와 게임, 회비 소식을 한곳에서 확인해요.</p>
        </div>
        <button
          type="button"
          onClick={markAll}
          disabled={!directory.unreadCount || directory.markingAllRead}
          className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-2xl border border-baeruri-border bg-white px-3 text-[13px] font-semibold text-baeruri-secondary transition-colors hover:bg-baeruri-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink disabled:cursor-not-allowed disabled:bg-baeruri-background disabled:text-baeruri-muted"
        >
          <Icon name="check" size={16} />
          {directory.markingAllRead ? "처리 중" : "모두 읽음"}
        </button>
      </div>

      <div className="-mx-4 mt-4 flex flex-nowrap gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:px-0" role="group" aria-label="알림 카테고리">
        {NOTIFICATION_CATEGORIES.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setCategory(item)}
            aria-pressed={category === item}
            className={`min-h-11 shrink-0 whitespace-nowrap rounded-full border px-3.5 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink sm:px-4 sm:text-sm ${category === item ? "border-baeruri-pink bg-baeruri-pink-soft/80 text-baeruri-pink-strong" : "border-baeruri-border bg-white text-baeruri-secondary hover:bg-baeruri-background"}`}
          >
            {item}
          </button>
        ))}
      </div>

      {directory.errorMessage || directory.mutationErrorMessage ? (
        <div role="alert" className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
          <span className="break-keep">{directory.mutationErrorMessage || directory.errorMessage}</span>
          <button type="button" onClick={directory.refresh} className="min-h-12 rounded-2xl px-3 underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500">다시 시도</button>
        </div>
      ) : null}
      {directory.realtimeErrorMessage ? (
        <p role="status" className="mt-3 break-keep rounded-2xl bg-amber-50 px-4 py-3 text-sm font-semibold leading-6 text-amber-800">{directory.realtimeErrorMessage}</p>
      ) : null}

      <div className="mt-4 overflow-hidden rounded-[22px] border border-baeruri-border bg-white shadow-[0_8px_24px_rgba(25,25,25,0.04)]">
        {directory.loading ? <NotificationLoading /> : null}
        {!directory.loading && !directory.errorMessage && visibleNotifications.length === 0 ? (
          <div className="flex min-h-64 flex-col items-center justify-center px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-baeruri-pink-soft text-baeruri-pink-strong"><Icon name="bell" /></span>
            <p className="mt-4 font-bold text-baeruri-text">새로운 알림이 없어요</p>
            <p className="mt-2 break-keep text-sm leading-6 text-baeruri-secondary">새 소식이 도착하면 이곳에서 바로 알려드릴게요.</p>
          </div>
        ) : null}
        {!directory.loading && visibleNotifications.length > 0 ? (
          <ol className="divide-y divide-baeruri-border">
            {visibleNotifications.map((notification) => {
              const notificationCategory = getNotificationCategory(notification.type);
              const destination = getNotificationNavigation(notification, { isStaff });
              return (
                <li key={notification.id}>
                  <button
                    type="button"
                    onClick={() => openNotification(notification)}
                    className={`flex min-h-[88px] w-full items-start gap-2.5 px-3.5 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-baeruri-pink sm:gap-3 sm:px-4 sm:py-3.5 ${notification.read_at ? "bg-white hover:bg-baeruri-background" : "bg-baeruri-pink-soft/45 hover:bg-baeruri-pink-soft/70"}`}
                  >
                    <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[14px] ${notification.read_at ? "bg-baeruri-background text-baeruri-muted" : "bg-baeruri-pink-soft text-baeruri-pink-strong ring-1 ring-white/70"}`}>
                      <Icon name={ICON_BY_TYPE[notification.type] || ICON_BY_CATEGORY[notificationCategory] || "bell"} size={18} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-start justify-between gap-2">
                        <span className={`min-w-0 flex-1 break-words text-sm leading-5 ${notification.read_at ? "font-semibold text-baeruri-text/90" : "font-bold text-baeruri-text"}`}>{notification.title}</span>
                        {!notification.read_at ? <span className="mt-0.5 shrink-0 rounded-full bg-baeruri-pink-strong px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">새 알림</span> : null}
                      </span>
                      {notification.message ? <span className="mt-0.5 block break-words text-[13px] leading-5 text-baeruri-secondary">{notification.message}</span> : null}
                      <span className="mt-1.5 flex items-center gap-1 text-[11px] text-baeruri-muted"><Icon name="clock" size={13} />{formatNotificationRelativeTime(notification.created_at)}</span>
                    </span>
                    {destination.route ? <Icon name="chevronRight" size={17} className="mt-2 shrink-0 text-baeruri-muted" /> : null}
                  </button>
                </li>
              );
            })}
          </ol>
        ) : null}
      </div>
    </section>
  );
}

function NotificationLoading() {
  return (
    <div aria-label="알림을 불러오는 중" role="status" className="divide-y divide-baeruri-border">
      {[0, 1, 2].map((item) => <div key={item} className="flex min-h-[88px] items-start gap-2.5 px-3.5 py-3 sm:gap-3 sm:px-4 sm:py-3.5"><span className="h-9 w-9 shrink-0 animate-pulse rounded-[14px] bg-baeruri-background" /><span className="min-w-0 flex-1"><span className="block h-4 w-2/3 animate-pulse rounded bg-baeruri-background" /><span className="mt-2 block h-3 w-full animate-pulse rounded bg-baeruri-background" /><span className="mt-1.5 block h-3 w-20 animate-pulse rounded bg-baeruri-background" /></span></div>)}
    </div>
  );
}
