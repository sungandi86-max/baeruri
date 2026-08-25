import React from "react";
import { ANNOUNCEMENT_STATUS, formatAnnouncementDate, getAnnouncementAudienceLabel } from "../../utils/announcements";
import { Icon } from "../ui/Icon";

const STATUS_LABELS = Object.freeze({
  [ANNOUNCEMENT_STATUS.published]: "게시중",
  [ANNOUNCEMENT_STATUS.archived]: "보관됨",
});

export function AnnouncementList({ announcements, loading, canManage, filter, onFilterChange, onOpen, getAuthorName, getMeetingLabel }) {
  return (
    <section className="baeruri-panel overflow-hidden" aria-labelledby="announcement-list-title">
      <div className="flex flex-col gap-3 border-b border-baeruri-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <h2 id="announcement-list-title" className="font-baeruri-display text-[20px]">공지 목록</h2>
        {canManage ? <AnnouncementFilter value={filter} onChange={onFilterChange} /> : null}
      </div>
      {loading ? <p className="px-5 py-8 text-sm text-baeruri-secondary sm:px-6" role="status">공지사항을 불러오고 있어요.</p> : null}
      {!loading && announcements.length === 0 ? <AnnouncementEmpty /> : null}
      {!loading && announcements.length ? (
        <ul className="divide-y divide-baeruri-border">
          {announcements.map((announcement) => (
            <li key={announcement.id}>
              <button type="button" onClick={() => onOpen(announcement)} className="grid min-h-24 w-full grid-cols-[minmax(0,1fr)_auto] gap-4 px-5 py-4 text-left transition-colors hover:bg-baeruri-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-baeruri-pink sm:px-6">
                <span className="min-w-0">
                  <span className="mb-2 flex flex-wrap gap-2">
                    {announcement.is_pinned && announcement.status === ANNOUNCEMENT_STATUS.published ? <Badge tone="pink">중요</Badge> : null}
                    <Badge tone={announcement.status === ANNOUNCEMENT_STATUS.archived ? "gray" : "sky"}>{STATUS_LABELS[announcement.status] || announcement.status}</Badge>
                    <Badge tone="plain">{getAnnouncementAudienceLabel(announcement.audience)}</Badge>
                  </span>
                  <strong className="line-clamp-2 break-keep text-base leading-6 text-baeruri-text">{announcement.title}</strong>
                  <span className="mt-2 block truncate text-xs text-baeruri-muted">
                    {getAuthorName(announcement.author_member_id)} · {formatAnnouncementDate(announcement.published_at)}
                    {announcement.meeting_id ? ` · ${getMeetingLabel(announcement.meeting_id)}` : ""}
                  </span>
                </span>
                <Icon name="chevronRight" size={18} className="mt-8 shrink-0 text-baeruri-muted" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

function AnnouncementFilter({ value, onChange }) {
  return (
    <div className="flex rounded-full bg-baeruri-background p-1 text-xs font-semibold">
      {[["published", "게시중"], ["archived", "보관됨"], ["all", "전체"]].map(([filterValue, label]) => (
        <button key={filterValue} type="button" onClick={() => onChange(filterValue)} className={`min-h-10 rounded-full px-3 ${value === filterValue ? "bg-white text-baeruri-pink shadow-sm" : "text-baeruri-secondary"}`}>{label}</button>
      ))}
    </div>
  );
}

function AnnouncementEmpty() {
  return (
    <div className="px-5 py-10 sm:px-6">
      <div className="flex items-center gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-baeruri-pink-soft text-baeruri-pink"><Icon name="bell" /></span>
        <div>
          <h3 className="font-baeruri-display text-[19px]">등록된 공지가 없어요</h3>
          <p className="mt-1 break-keep text-sm leading-6 text-baeruri-secondary">새로운 공식 안내가 올라오면 이곳에서 <span className="whitespace-nowrap">확인할 수 있어요</span>.</p>
        </div>
      </div>
    </div>
  );
}

function Badge({ children, tone = "plain" }) {
  const classes = {
    pink: "bg-baeruri-pink-soft text-baeruri-pink",
    sky: "bg-baeruri-sky text-baeruri-secondary",
    gray: "bg-baeruri-background text-baeruri-muted",
    plain: "border border-baeruri-border bg-white text-baeruri-secondary",
  };
  return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-bold ${classes[tone] || classes.plain}`}>{children}</span>;
}
