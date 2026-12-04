import React from "react";
import { formatAnnouncementDate } from "../../utils/announcements";
import { Icon } from "../ui/Icon";

export function PinnedAnnouncementCard({ announcement, canManage = false, onOpen, onCreate, onViewAll, operatorDesign = false, referenceDesign = false }) {
  if (!announcement && !canManage) return null;
  if (!announcement) {
    return (
      <aside aria-label="Home 공지사항" className="mb-2 flex min-h-12 items-center justify-between gap-3 rounded-[16px] border border-baeruri-border bg-white px-3">
        <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-baeruri-secondary">
          <Icon name="megaphone" size={17} className="shrink-0 text-baeruri-pink" />
          <span className="truncate">등록된 공지 없음</span>
        </span>
        <button type="button" onClick={onCreate} className="flex min-h-12 shrink-0 items-center gap-1 rounded-xl px-2 text-xs font-semibold text-baeruri-pink transition-colors hover:bg-baeruri-pink-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">
          <Icon name="plus" size={15} />공지 작성
        </button>
      </aside>
    );
  }

  if (referenceDesign && announcement) return (
    <aside aria-label="Home 공지사항" className="flex min-h-[57px] items-center gap-1 rounded-[14px] border border-[#EEEEEE] bg-white px-3 py-1 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
      <button type="button" onClick={() => onOpen(announcement.id)}
        className="flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6375]">
        <Icon name="volume2" size={17} className="shrink-0 text-[#A7A7A7]"/>
        <span className="min-w-0 flex-1">
          <span className="block text-[10px] font-semibold leading-4 text-[#FF6375]">공지</span>
          <strong className="block truncate text-[13px] font-semibold leading-5 text-[#191919]">{announcement.title}</strong>
        </span>
        <Icon name="chevronRight" size={16} className="shrink-0 text-[#9CA3AF]"/>
      </button>
      {canManage && onCreate ? <button type="button" onClick={onCreate} aria-label="공지 작성" className="flex h-9 w-8 shrink-0 items-center justify-center rounded-lg text-[#FF6375] focus-visible:ring-2 focus-visible:ring-[#FF6375]"><Icon name="plus" size={15}/></button> : null}
      {onViewAll ? <button type="button" onClick={onViewAll} aria-label="공지 전체 보기" className="flex h-9 w-8 shrink-0 items-center justify-center rounded-lg text-[#777] focus-visible:ring-2 focus-visible:ring-[#FF6375]"><Icon name="menu" size={15}/></button> : null}
    </aside>
  );
  if (operatorDesign) return (
    <aside aria-label="Home 공지사항" className="mb-1 flex min-h-[88px] items-center rounded-[22px] border border-[#DDDDDD] bg-white px-5 py-3">
      <button type="button" onClick={() => onOpen(announcement.id)} className="flex min-h-[64px] min-w-0 flex-1 items-center gap-4 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">
        <Icon name="volume2" size={24} className="shrink-0 text-[#A7A7A7]" />
        <span className="min-w-0 flex-1"><span className="block text-sm font-medium text-[#FF6375]">공지</span><strong className="mt-1 block truncate text-[17px] font-semibold text-[#191919]">{announcement.title}</strong></span>
        <Icon name="chevronRight" size={21} className="shrink-0 text-[#9CA3AF]" />
      </button>
      {canManage ? <button type="button" onClick={onCreate} aria-label="공지 작성" className="ml-1 flex h-10 w-9 shrink-0 items-center justify-center rounded-xl text-baeruri-pink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink"><Icon name="plus" size={17}/></button> : null}
      <button type="button" onClick={onViewAll} aria-label="공지 전체 보기" className="flex h-10 w-9 shrink-0 items-center justify-center rounded-xl text-baeruri-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink"><Icon name="menu" size={17}/></button>
    </aside>
  );
  return (
    <aside aria-label="Home 공지사항" className="mb-4 flex min-h-14 items-center gap-2 rounded-[18px] border border-baeruri-pink-soft bg-white px-3 py-1.5 shadow-sm">
      <button type="button" onClick={() => onOpen(announcement.id)} className="flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">
        <AnnouncementIcon />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="shrink-0 text-[11px] font-bold text-baeruri-pink">중요공지</span>
            <span className="shrink-0 text-[11px] text-baeruri-muted">{formatAnnouncementDate(announcement.published_at)}</span>
          </span>
          <strong className="block truncate text-sm text-baeruri-text">{announcement.title}</strong>
        </span>
        <Icon name="chevronRight" size={16} className="shrink-0 text-baeruri-muted" />
      </button>
      {canManage ? (
        <button type="button" onClick={onCreate} aria-label="공지 작성" title="공지 작성" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-baeruri-pink hover:bg-baeruri-pink-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">
          <Icon name="plus" size={18} />
        </button>
      ) : null}
      <button type="button" onClick={onViewAll} aria-label="공지 전체 보기" title="공지 전체 보기" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-baeruri-secondary hover:bg-baeruri-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">
        <Icon name="menu" size={18} />
      </button>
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
