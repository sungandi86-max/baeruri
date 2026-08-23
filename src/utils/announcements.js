export const ANNOUNCEMENT_AUDIENCE = Object.freeze({
  all: "all",
  regular: "regular",
  guest: "guest",
});

export const ANNOUNCEMENT_STATUS = Object.freeze({
  published: "published",
  archived: "archived",
});

export const ANNOUNCEMENT_AUDIENCE_LABELS = Object.freeze({
  [ANNOUNCEMENT_AUDIENCE.all]: "전체",
  [ANNOUNCEMENT_AUDIENCE.regular]: "정회원",
  [ANNOUNCEMENT_AUDIENCE.guest]: "게스트",
});

export function getAnnouncementAudienceLabel(audience) {
  return ANNOUNCEMENT_AUDIENCE_LABELS[audience] || "전체";
}

export function getAnnouncementAuthorName(announcement) {
  const author = normalizeRelation(announcement?.author);
  return author?.name || author?.nickname || "운영진";
}

export function getAnnouncementMeetingLabel(announcement) {
  const meeting = normalizeRelation(announcement?.meeting);
  if (!meeting) return "";
  const dateLabel = formatAnnouncementDate(meeting.meeting_date);
  return [dateLabel, meeting.title || "정모", meeting.location || meeting.place].filter(Boolean).join(" · ");
}

export function formatAnnouncementDate(value, options = {}) {
  if (!value) return "";
  const date = new Date(String(value).includes("T") ? value : `${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString("ko-KR", {
    ...(options.includeYear ? { year: "numeric" } : {}),
    month: "long",
    day: "numeric",
    ...(options.weekday ? { weekday: "short" } : {}),
  });
}

export function normalizeRelation(value) {
  if (Array.isArray(value)) return value[0] || null;
  return value || null;
}

export function sortAnnouncements(announcements) {
  return [...announcements].sort((left, right) => {
    const pinned = Number(right.status === ANNOUNCEMENT_STATUS.published && right.is_pinned)
      - Number(left.status === ANNOUNCEMENT_STATUS.published && left.is_pinned);
    if (pinned) return pinned;
    const byPublished = String(right.published_at || "").localeCompare(String(left.published_at || ""));
    return byPublished || String(right.id || "").localeCompare(String(left.id || ""));
  });
}
