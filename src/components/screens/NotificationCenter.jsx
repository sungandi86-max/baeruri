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
  "게임": "activity",
  "회비": "wallet",
  "가입·게스트": "users",
});

const ICON_BY_TYPE = Object.freeze({
  announcement_published: "megaphone",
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
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-baeruri-pink-strong">내 소식</p>
          <h1 id="notification-center-title" className="mt-1 font-baeruri-display text-[24px]">알림센터</h1>
          <p className="mt-2 break-keep text-sm leading-6 text-baeruri-secondary">정모와 게임, 회비 소식을 한곳에서 확인해요.</p>
        </div>
        <button
          type="button"
          onClick={markAll}
          disabled={!directory.unreadCount || directory.markingAllRead}
          className="flex min-h-12 items-center gap-2 rounded-2xl border border-baeruri-border bg-white px-4 text-sm font-semibold text-baeruri-secondary transition-colors hover:bg-baeruri-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Icon name="check" size={18} />
          {directory.markingAllRead ? "처리 중" : "모두 읽음"}
        </button>
      </div>

      <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="알림 카테고리">
        {NOTIFICATION_CATEGORIES.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setCategory(item)}
            aria-pressed={category === item}
            className={`min-h-12 rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink ${category === item ? "border-baeruri-pink bg-baeruri-pink-soft text-baeruri-pink-strong" : "border-baeruri-border bg-white text-baeruri-secondary hover:bg-baeruri-background"}`}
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

      <div className="mt-5 overflow-hidden rounded-[24px] border border-baeruri-border bg-white shadow-sm">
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
                    className={`flex min-h-24 w-full items-start gap-3 px-4 py-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-baeruri-pink sm:px-5 ${notification.read_at ? "bg-white hover:bg-baeruri-background" : "bg-baeruri-pink-soft/60 hover:bg-baeruri-pink-soft"}`}
                  >
                    <span className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${notification.read_at ? "bg-baeruri-background text-baeruri-muted" : "bg-white text-baeruri-pink-strong"}`}>
                      <Icon name={ICON_BY_TYPE[notification.type] || ICON_BY_CATEGORY[notificationCategory] || "bell"} size={19} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className={`break-words text-sm ${notification.read_at ? "font-semibold text-baeruri-text" : "font-bold text-baeruri-text"}`}>{notification.title}</span>
                        {!notification.read_at ? <span className="rounded-full bg-baeruri-pink-strong px-2 py-0.5 text-[11px] font-bold text-white">새 알림</span> : null}
                      </span>
                      {notification.message ? <span className="mt-1 block break-words text-sm leading-6 text-baeruri-secondary">{notification.message}</span> : null}
                      <span className="mt-2 flex items-center gap-1 text-xs text-baeruri-muted"><Icon name="clock" size={14} />{formatNotificationRelativeTime(notification.created_at)}</span>
                    </span>
                    {destination.route ? <Icon name="chevronRight" size={18} className="mt-3 shrink-0 text-baeruri-muted" /> : null}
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
      {[0, 1, 2].map((item) => <div key={item} className="flex min-h-24 items-start gap-3 px-4 py-4 sm:px-5"><span className="h-10 w-10 shrink-0 animate-pulse rounded-2xl bg-baeruri-background" /><span className="min-w-0 flex-1"><span className="block h-4 w-2/3 animate-pulse rounded bg-baeruri-background" /><span className="mt-3 block h-3 w-full animate-pulse rounded bg-baeruri-background" /><span className="mt-2 block h-3 w-20 animate-pulse rounded bg-baeruri-background" /></span></div>)}
    </div>
  );
}
