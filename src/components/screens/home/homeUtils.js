import { ATTENDANCE_VOTE, getAttendanceLabel, getGuestApplicationStatus } from "../../../utils/attendance";
import { getBaeruriMemberType } from "../../../utils/baeruriFees";
import { getGuestApplicationLabel } from "../../../services/guestApplications";
import { getGuestRecruitmentPhase } from "../../../utils/guestRecruitmentPhase";

export function getHomeEvents(events) {
  const sorted = [...events].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const today = getLocalDateKey();
  const upcoming = sorted.filter((event) => event.date >= today);
  return (upcoming.length ? upcoming : sorted.slice(-3).reverse()).slice(0, 3);
}

export function getMobileSchedule(events) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const weekEnd = new Date(today);
  weekEnd.setDate(weekEnd.getDate() + ((7 - weekEnd.getDay()) % 7));
  const upcoming = [...events]
    .filter((event) => {
      const date = new Date(`${event.date}T00:00:00`);
      return !Number.isNaN(date.getTime()) && date >= today;
    })
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const weeklyEvent = upcoming.find((event) => new Date(`${event.date}T00:00:00`) <= weekEnd) || null;
  const nextEvent = upcoming.find((event) => String(event.id) !== String(weeklyEvent?.id)) || null;
  return { weeklyEvent, nextEvent };
}

export function getThreeWeekMeetingSlots(events, referenceDate = new Date()) {
  const start = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  start.setDate(start.getDate() - start.getDay()); // Sunday start; Saturday meeting is the end of each week.
  const active = [...events].filter((event) => event?.date && event.status !== "cancelled");
  return ["이번 주", "다음 주", "다다음 주"].map((label, index) => {
    const weekStart = new Date(start);
    weekStart.setDate(start.getDate() + index * 7);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 7);
    const event = active.filter((candidate) => {
      const day = new Date(`${candidate.date}T00:00:00`);
      return !Number.isNaN(day.getTime()) && day >= weekStart && day < weekEnd;
    }).sort((a,b) => String(a.date).localeCompare(String(b.date)))[0] || null;
    return { label, event };
  });
}

export function formatMeetingDate(event, includeYear = false) {
  if (!event?.date) return "";
  const date = new Date(`${event.date}T00:00:00`);
  if (Number.isNaN(date.getTime())) return event.date;
  if (includeYear) return date.toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric", weekday: "short" });
  return `${date.getMonth() + 1}.${date.getDate()}(${date.toLocaleDateString("ko-KR", { weekday: "short" }).replace("요일", "")})`;
}

export function formatMeetingDateLong(event) {
  if (!event?.date) return "날짜 확인 중";
  const date = new Date(`${event.date}T00:00:00`);
  if (Number.isNaN(date.getTime())) return event.date;
  return date.toLocaleDateString("ko-KR", { month: "long", day: "numeric", weekday: "long" });
}

export function getDday(dateValue) {
  if (!dateValue) return "일정";
  const target = new Date(`${dateValue}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = Math.ceil((target.getTime() - today.getTime()) / 86400000);
  if (diff === 0) return "D-DAY";
  return diff > 0 ? `D-${diff}` : `D+${Math.abs(diff)}`;
}

export function getEventSummary(event, votes, guestDetails, members = []) {
  const entries = Object.entries(votes[event?.id] || {});
  const joinedIds = entries.filter(([, type]) => type === ATTENDANCE_VOTE.confirmed).map(([id]) => id);
  const occupiedIds = entries.filter(([, type]) => [ATTENDANCE_VOTE.applied, ATTENDANCE_VOTE.confirmed].includes(type)).map(([id]) => id);
  const applicationIds = entries.filter(([, type]) => [ATTENDANCE_VOTE.applied, ATTENDANCE_VOTE.confirmed, ATTENDANCE_VOTE.waiting].includes(type)).map(([id]) => id);
  const waiting = entries.filter(([, type]) => type === ATTENDANCE_VOTE.waiting).length;
  const waitingIds = entries.filter(([, type]) => type === ATTENDANCE_VOTE.waiting).map(([id]) => id);
  const guests = joinedIds.filter((id) => {
    const member = members.find((item) => String(item.id) === String(id));
    return getBaeruriMemberType(member) === "게스트" || String(id).startsWith("guest-") || guestDetails[id];
  }).length;
  const remaining = Math.max((event?.capacity || 0) - occupiedIds.length, 0);
  return { joinedIds, applicationIds, waiting, waitingIds, guests, remaining, recruitment: getGuestRecruitmentPhase(event, remaining) };
}

export function getSessionViewerMemberId(viewerMemberId) {
  if (viewerMemberId != null) return viewerMemberId;
  try { return sessionStorage.getItem("baeruri-current-member-id") || null; }
  catch (error) {
    if (error instanceof Error || (error && typeof error === "object")) return null;
    throw error;
  }
}

export function getHomeAttendanceLabel(vote, onsiteStatus, attendanceType = null) {
  if (attendanceType === "absent") return "불참";
  if (attendanceType === "cancelled") return "참석 취소";
  const label = getAttendanceLabel(vote, onsiteStatus);
  if (label === "확정") return "참석중";
  if (label === "신청") return "신청중";
  return label;
}

export function getHomeGuestStatus(detail, eventId, vote, application = null, supabaseGuest = false) {
  if (supabaseGuest) return application ? getGuestApplicationLabel(application) : "미신청";
  const storedStatus = detail?.applications?.[eventId]?.status || detail?.applicationStatus;
  if (!storedStatus && !vote) return "미신청";
  return getGuestApplicationStatus(detail, eventId, vote);
}

export function isViewerInPartnerRequest(request, member, members) {
  return [request.a, request.b].some((value) => {
    const exactIdMatch = members.find((candidate) => String(candidate.id) === String(value));
    if (exactIdMatch) return String(exactIdMatch.id) === String(member.id);
    const legacyMatches = members.filter((candidate) => candidate.name === value || candidate.nick === value);
    return legacyMatches.length === 1 && String(legacyMatches[0].id) === String(member.id);
  });
}

function getLocalDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
