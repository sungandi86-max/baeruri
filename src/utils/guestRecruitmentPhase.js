import { getAvailableMeetings, getSeoulDate } from './meetingAvailability';

export function getGuestRecruitmentPhase(event, remaining, now = new Date()) {
  const unknown = { label: '모집 일정 확인 중', detail: '', canApply: false, actionLabel: '일정 확인 중' };
  if (!event?.date || !Number.isFinite(now.getTime())) return unknown;
  if (!getAvailableMeetings([{ ...event, id: event.id || 'schedule' }], getSeoulDate(now)).length) {
    return { label: '신청 불가', detail: '신청 가능한 정모가 아니에요', canApply: false, actionLabel: '신청할 수 없는 정모예요' };
  }
  const instant = (time) => {
    if (!/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(time)) return NaN;
    return new Date(`${event.date}T${time.length === 5 ? `${time}:00` : time}+09:00`).getTime();
  };
  const eventStart = instant(event.start || '00:00');
  const eventEnd = instant(event.end || event.start || '23:59');
  if (!Number.isFinite(eventStart) || !Number.isFinite(eventEnd)) return unknown;
  if (now.getTime() < eventStart) {
    if (remaining <= 0) return { label: "대기 신청 가능", detail: "정원 마감 · 참석 확정 전 대기", canApply: true, actionLabel: "대기 신청" };
    return { label: "게스트 모집 중", detail: `잔여 ${remaining}자리`, canApply: true, actionLabel: "게스트 신청" };
  }
  if (now.getTime() <= eventEnd) return { label: "정모 진행", detail: "참가자와 게임 운영을 확인하세요", canApply: false, actionLabel: "정모가 진행 중이에요" };
  return { label: "정모 종료", detail: "기록과 결과를 확인하세요", canApply: false, actionLabel: "종료된 정모예요" };
}
