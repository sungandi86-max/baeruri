export function getGuestRecruitmentPhase(event, remaining, now = new Date()) {
  if (!event?.date) return { label: "모집 일정 확인 중", detail: "", canApply: false, actionLabel: "일정 확인 중" };
  const eventDate = new Date(`${event.date}T00:00:00`);
  const memberClose = new Date(eventDate);
  memberClose.setDate(memberClose.getDate() - 2);
  memberClose.setHours(13, 0, 0, 0);
  const guestClose = new Date(eventDate);
  guestClose.setDate(guestClose.getDate() - 1);
  guestClose.setHours(18, 0, 0, 0);
  const eventStart = new Date(`${event.date}T${event.start || "00:00"}:00`);
  const eventEnd = new Date(`${event.date}T${event.end || event.start || "23:59"}:00`);

  if (now < memberClose) return { label: "회원 신청 중", detail: "목요일 13:00 마감", canApply: false, actionLabel: "회원 신청 마감 후 오픈" };
  if (now < guestClose) {
    if (remaining <= 0) return { label: "신청 마감", detail: "잔여 자리 없음", canApply: false, actionLabel: "잔여 자리가 없어요" };
    return { label: "게스트 모집 중", detail: `잔여 ${remaining}자리`, canApply: true, actionLabel: "게스트 신청" };
  }
  if (now < eventStart) return { label: "신청 마감", detail: "최종 참가자 확정", canApply: false, actionLabel: "게스트 신청 마감" };
  if (now <= eventEnd) return { label: "정모 진행", detail: "참가자와 게임 운영을 확인하세요", canApply: false, actionLabel: "정모가 진행 중이에요" };
  return { label: "정모 종료", detail: "기록과 결과를 확인하세요", canApply: false, actionLabel: "종료된 정모예요" };
}
