import React from "react";
import { ANNOUNCEMENT_STATUS, formatAnnouncementDate, getAnnouncementAudienceLabel } from "../../utils/announcements";
import { Icon } from "../ui/Icon";

const STATUS_LABELS = Object.freeze({
  [ANNOUNCEMENT_STATUS.published]: "게시중",
  [ANNOUNCEMENT_STATUS.archived]: "보관됨",
});

export function AnnouncementDetail({ announcement, canManage, saving, onEdit, onArchive, onDelete, getAuthorName, getMeetingLabel }) {
  return (
    <article className="baeruri-panel overflow-hidden">
      <div className="border-b border-baeruri-border px-5 py-5 sm:px-6">
        <div className="flex flex-wrap gap-2">
          {announcement.is_pinned && announcement.status === ANNOUNCEMENT_STATUS.published ? <Badge tone="pink">중요공지</Badge> : null}
          <Badge tone={announcement.status === ANNOUNCEMENT_STATUS.archived ? "gray" : "sky"}>{STATUS_LABELS[announcement.status] || announcement.status}</Badge>
          <Badge tone="plain">{getAnnouncementAudienceLabel(announcement.audience)}</Badge>
        </div>
        <h2 className="font-baeruri-display mt-4 break-keep text-[24px] leading-8">{announcement.title}</h2>
        <p className="mt-3 break-keep text-sm leading-6 text-baeruri-secondary">
          {getAuthorName(announcement.author_member_id)} · {formatAnnouncementDate(announcement.published_at, { includeYear: true, weekday: true })}
          {announcement.meeting_id ? ` · ${getMeetingLabel(announcement.meeting_id)}` : ""}
        </p>
      </div>
      <div className="whitespace-pre-wrap break-keep px-5 py-6 text-sm leading-7 text-baeruri-text sm:px-6">{announcement.content}</div>
      {canManage ? (
        <div className="flex flex-col gap-2 border-t border-baeruri-border px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
          <button type="button" onClick={onEdit} disabled={saving} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-baeruri-border bg-white px-4 text-sm font-semibold text-baeruri-secondary disabled:opacity-50"><Icon name="edit" size={18} />수정</button>
          {announcement.status !== ANNOUNCEMENT_STATUS.archived ? (
            <button type="button" onClick={onArchive} disabled={saving} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-baeruri-text px-4 text-sm font-semibold text-white disabled:opacity-50"><Icon name="archive" size={18} />보관 처리</button>
          ) : null}
          <button type="button" onClick={onDelete} disabled={saving} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-white px-4 text-sm font-semibold text-rose-700 disabled:opacity-50"><Icon name="trash" size={18} />삭제</button>
        </div>
      ) : null}
    </article>
  );
}

export function UnavailableAnnouncement({ canManage, onBack, onHome }) {
  return (
    <section className="baeruri-panel p-6">
      <div className="flex items-center gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-baeruri-background text-baeruri-muted"><Icon name="bell" /></span>
        <div className="min-w-0">
          <h2 className="font-baeruri-display text-[20px]">{canManage ? "공지사항을 찾지 못했어요" : "더 이상 게시되지 않는 공지입니다"}</h2>
          <p className="mt-1 break-keep text-sm leading-6 text-baeruri-secondary">목록에서 현재 볼 수 있는 공지를 다시 선택해주세요.</p>
        </div>
      </div>
      <div className="mt-5 flex gap-2">
        <button type="button" onClick={onBack} className="min-h-12 rounded-2xl bg-baeruri-pink px-4 text-sm font-semibold text-white">공지 목록</button>
        {onHome ? <button type="button" onClick={onHome} className="min-h-12 rounded-2xl border border-baeruri-border bg-white px-4 text-sm font-semibold text-baeruri-secondary">홈으로</button> : null}
      </div>
    </section>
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
