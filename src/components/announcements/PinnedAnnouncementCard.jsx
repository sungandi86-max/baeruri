import React from "react";
import { formatAnnouncementDate, getAnnouncementAuthorName } from "../../utils/announcements";
import { Icon } from "../ui/Icon";

export function PinnedAnnouncementCard({ announcement, onOpen }) {
  if (!announcement) return null;
  const preview = String(announcement.content || "").replace(/\s+/g, " ").trim();
  return (
    <button
      type="button"
      onClick={() => onOpen(announcement.id)}
      className="mb-5 flex min-h-24 w-full items-start gap-3 rounded-[20px] border border-baeruri-pink-soft bg-white px-4 py-4 text-left shadow-sm transition-colors hover:bg-baeruri-pink-soft/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-baeruri-pink-soft text-baeruri-pink">
        <Icon name="megaphone" size={20} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-baeruri-pink-soft px-2.5 py-1 text-[11px] font-bold text-baeruri-pink">중요 공지</span>
          <span className="text-xs text-baeruri-muted">{formatAnnouncementDate(announcement.published_at)}</span>
        </span>
        <strong className="mt-2 line-clamp-1 block break-keep text-sm text-baeruri-text">{announcement.title}</strong>
        {preview ? <span className="mt-1 line-clamp-2 block break-keep text-xs leading-5 text-baeruri-secondary">{preview}</span> : null}
        <span className="mt-2 flex items-center gap-1 text-xs font-semibold text-baeruri-pink">
          {getAnnouncementAuthorName(announcement)} · 자세히 보기 <Icon name="chevronRight" size={14} />
        </span>
      </span>
    </button>
  );
}
