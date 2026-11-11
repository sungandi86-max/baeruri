export const meetingChatAccessCopy = {
  guest_window_not_open: "정모 시작 6시간 전부터 채팅방에 입장할 수 있어요.",
  attendance_required: "참석이 확정된 참가자만 채팅을 확인할 수 있어요.",
  meeting_cancelled: "취소된 정모의 채팅방은 이용할 수 없어요.",
  meeting_ended: "종료된 정모입니다. 채팅 기록은 종료 후 24시간까지 확인할 수 있어요.",
  chat_expired: "채팅 기록 보관 기간이 종료되었어요.",
};

export function getMeetingChatUnavailableMessage(reason, error) {
  return meetingChatAccessCopy[reason] || error || "현재 계정의 정모 참가 자격을 확인해주세요.";
}

export function reconcileMeetingDetailTab(activeTab, availableTabs, fallback = "참가자") {
  return availableTabs.includes(activeTab) ? activeTab : fallback;
}

export function applySuccessfulMeetingChatRetry(result, { clearBody, clearAnnouncement, focusInput }) {
  if (!result?.ok) return false;
  clearBody();
  clearAnnouncement();
  focusInput();
  return true;
}
