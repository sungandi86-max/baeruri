import React from "react";
import { Icon } from "./Icon";

export function NotificationBell({ active = false, onClick, unreadCount = 0 }) {
  const badge = unreadCount > 9 ? "9+" : String(unreadCount);
  return (
    <button type="button" onClick={onClick} aria-label={unreadCount ? `알림센터, 읽지 않은 알림 ${unreadCount}개` : "알림센터"} aria-current={active ? "page" : undefined} className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl transition-colors hover:bg-baeruri-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">
      <span className={`flex h-9 w-9 items-center justify-center rounded-[14px] transition-colors ${active ? "bg-baeruri-pink-soft text-baeruri-pink-strong" : "bg-white text-baeruri-text"}`}>
        <Icon name="bell" size={21} />
      </span>
      {unreadCount > 0 ? <span className="absolute right-1 top-1 flex min-h-5 min-w-5 items-center justify-center rounded-full border-2 border-white bg-baeruri-pink-strong px-1 text-[10px] font-bold leading-none text-white tabular-nums shadow-sm">{badge}</span> : null}
    </button>
  );
}

export function NotificationMutationNotice({ message, onOpen }) {
  if (!message) return null;
  return (
    <button type="button" onClick={onOpen} className="fixed bottom-24 left-4 right-4 z-40 mx-auto min-h-12 max-w-md rounded-2xl bg-rose-700 px-4 py-3 text-left text-sm font-semibold text-white shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 min-[1200px]:bottom-6 min-[1200px]:left-auto min-[1200px]:right-6">
      {message} 알림센터에서 다시 시도해주세요.
    </button>
  );
}
