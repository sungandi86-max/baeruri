import React from "react";
import { formatAnnouncementDate, getAnnouncementAuthorName } from "../../utils/announcements";
import { Icon } from "../ui/Icon";

export function PinnedAnnouncementCard({ announcement, canManage = false, onOpen, onCreate, onViewAll }) {
  if (!announcement && !canManage) return null;
  const preview = String(announcement?.content || "").replace(/\s+/g, " ").trim();
  return (
    <aside aria-label="Home 공지사항" className="mb-4 rounded-[18px] border border-baeruri-pink-soft bg-white px-3.5 py-3 shadow-sm">
      {announcement ? (
        <button type="button" onClick={() => onOpen(announcement.id)} className="flex w-full items-start gap-3 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">
          <AnnouncementIcon />
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-baeruri-pink">중요공지</span>
              <span className="text-[11px] text-baeruri-muted">{formatAnnouncementDate(announcement.published_at)}</span>
            </span>
            <span className="mt-1 block">
                <strong className="line-clamp-1 block break-keep text-sm text-baeruri-text">{announcement.title}</strong>
                {preview ? <span className="mt-0.5 line-clamp-1 block break-keep text-xs leading-5 text-baeruri-secondary">{preview}</span> : null}
                <span className="mt-1 flex items-center gap-1 text-xs font-semibold text-baeruri-pink">
                  {getAnnouncementAuthorName(announcement)} · 자세히 보기 <Icon name="chevronRight" size={13} />
                </span>
            </span>
          </span>
        </button>
      ) : (
        <div className="flex items-start gap-3">
          <AnnouncementIcon />
          <div className="min-w-0 flex-1">
            <strong className="block break-keep text-sm text-baeruri-text">아직 등록된 공지가 없어요.</strong>
            <p className="mt-1 break-keep text-xs leading-5 text-baeruri-secondary">운영 안내가 필요하면 첫 공지를 작성해보세요.</p>
          </div>
        </div>
      )}
      <div className="mt-2 flex items-center justify-end gap-1 border-t border-baeruri-border pt-1.5">
        {canManage ? (
          <button type="button" onClick={onCreate} className="flex min-h-12 items-center gap-1 rounded-xl px-3 text-xs font-semibold text-baeruri-pink transition-colors hover:bg-baeruri-pink-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">
            <Icon name="plus" size={15} />공지 작성
          </button>
        ) : null}
        {announcement ? (
          <button type="button" onClick={onViewAll} className="flex min-h-12 items-center gap-1 rounded-xl px-3 text-xs font-semibold text-baeruri-secondary transition-colors hover:bg-baeruri-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">
            전체 보기<Icon name="chevronRight" size={15} />
          </button>
        ) : null}
      </div>
    </aside>
  );
}

function AnnouncementIcon() {
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[14px] bg-baeruri-pink-soft text-baeruri-pink">
      <Icon name="megaphone" size={18} />
    </span>
  );
}
