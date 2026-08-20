export const ATTENDANCE_VOTE = Object.freeze({
  applied: "신청",
  confirmed: "참석",
  waiting: "대기신청",
  cancelled: "불참",
});

export function getAttendanceLabel(vote, onsiteStatus) {
  if (onsiteStatus === "출석") return "현장 출석";
  if (vote === ATTENDANCE_VOTE.confirmed) return "확정";
  if (vote === ATTENDANCE_VOTE.waiting) return "대기";
  if (vote === ATTENDANCE_VOTE.cancelled) return "취소";
  if (vote === ATTENDANCE_VOTE.applied) return "신청";
  return "미신청";
}

export function isActiveApplication(vote) {
  return [ATTENDANCE_VOTE.applied, ATTENDANCE_VOTE.confirmed, ATTENDANCE_VOTE.waiting].includes(vote);
}

export function getGuestApplicationStatus(detail, eventId, vote) {
  const stored = detail?.applications?.[eventId]?.status || detail?.applicationStatus;
  if (stored) return stored;
  if (vote === ATTENDANCE_VOTE.confirmed) return "승인";
  if (vote === ATTENDANCE_VOTE.cancelled) return "거절";
  return vote === ATTENDANCE_VOTE.waiting ? "대기" : "승인대기";
}
