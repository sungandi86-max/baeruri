import { supabase } from "../lib/supabase";
import { ANNOUNCEMENT_STATUS, normalizeRelation, sortAnnouncements } from "../utils/announcements";

const ANNOUNCEMENT_SELECT = `
  id, title, content, audience, is_pinned, meeting_id, author_member_id,
  status, published_at, created_at, updated_at,
  author:members(id, name, nickname),
  meeting:saturday_meetings(id, meeting_date, title, location:place)
`;
const ANNOUNCEMENT_STATUS_LIMIT = 50;

export { sortAnnouncements };

export class AnnouncementError extends Error {
  constructor(message) {
    super(message);
    this.name = "AnnouncementError";
  }
}

export async function fetchAnnouncements({ includeArchived = false } = {}) {
  const statuses = includeArchived
    ? [ANNOUNCEMENT_STATUS.published, ANNOUNCEMENT_STATUS.archived]
    : [ANNOUNCEMENT_STATUS.published];
  const responses = await Promise.all(statuses.map(fetchAnnouncementStatus));
  const rows = responses.flatMap(({ data, error }) => {
    if (error) throw error;
    return data || [];
  });
  return sortAnnouncements(rows.map(normalizeAnnouncementRow));
}

export async function createAnnouncement({ title, content, audience, isPinned, meetingId, sendNotification }) {
  const { data, error } = await requireAnnouncementClient().rpc("create_announcement", {
    announcement_title: title,
    announcement_content: content,
    announcement_audience: audience,
    announcement_is_pinned: Boolean(isPinned),
    target_meeting_id: meetingId || null,
    send_notification: Boolean(sendNotification),
  });
  if (error) throw error;
  return normalizeAnnouncementRow(firstRow(data));
}

export async function updateAnnouncement(id, { title, content, audience, isPinned, meetingId }) {
  if (!id) throw new AnnouncementError("공지사항 ID가 필요해요.");
  const { data, error } = await requireAnnouncementClient().rpc("update_announcement", {
    target_announcement_id: id,
    announcement_title: title,
    announcement_content: content,
    announcement_audience: audience,
    announcement_is_pinned: Boolean(isPinned),
    target_meeting_id: meetingId || null,
  });
  if (error) throw error;
  return normalizeAnnouncementRow(firstRow(data));
}

export async function archiveAnnouncement(id) {
  if (!id) throw new AnnouncementError("공지사항 ID가 필요해요.");
  const { data, error } = await requireAnnouncementClient().rpc("archive_announcement", {
    target_announcement_id: id,
  });
  if (error) throw error;
  return normalizeAnnouncementRow(firstRow(data));
}

export async function deleteAnnouncement(id) {
  if (!id) throw new AnnouncementError("공지사항 ID가 필요해요.");
  const { data, error } = await requireAnnouncementClient().rpc("delete_announcement", {
    target_announcement_id: id,
  });
  if (error) throw error;
  const deletedId = firstRow(data);
  if (!deletedId) throw new AnnouncementError("삭제된 공지사항을 확인하지 못했어요.");
  return String(deletedId);
}

export function getPinnedAnnouncement(announcements) {
  return sortAnnouncements(announcements)
    .find((announcement) => announcement.status === ANNOUNCEMENT_STATUS.published && announcement.is_pinned) || null;
}

function normalizeAnnouncementRow(row) {
  if (!row) throw new AnnouncementError("공지사항 응답을 확인하지 못했어요.");
  return {
    ...row,
    author: normalizeRelation(row.author),
    meeting: normalizeRelation(row.meeting),
  };
}

function firstRow(data) {
  return Array.isArray(data) ? data[0] || null : data;
}

function fetchAnnouncementStatus(status) {
  return requireAnnouncementClient()
    .from("announcements")
    .select(ANNOUNCEMENT_SELECT)
    .eq("status", status)
    .order("is_pinned", { ascending: false })
    .order("published_at", { ascending: false })
    .limit(ANNOUNCEMENT_STATUS_LIMIT);
}

function requireAnnouncementClient() {
  if (!supabase) throw new AnnouncementError("Supabase 공지사항 연결이 설정되지 않았어요.");
  return supabase;
}
