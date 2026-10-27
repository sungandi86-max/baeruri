const EVENT_ID = "preview-meeting-2026-10-31";

const members = [
  { id: "member-1", name: "김배루", status: "활동중", level: "C", memberType: "정회원", gender: "여성", isCurrentUser: true },
  { id: "member-2", name: "이지윤", status: "활동중", level: "D", memberType: "정회원", gender: "여성" },
  { id: "member-3", name: "박서현", status: "활동중", level: "C", memberType: "정회원", gender: "여성" },
  { id: "member-4", name: "최민아", status: "활동중", level: "D", memberType: "정회원", gender: "여성" },
  { id: "member-5", name: "정수빈", status: "활동중", level: "초심", memberType: "정회원", gender: "여성" },
  { id: "member-6", name: "한예린", status: "활동중", level: "C", memberType: "정회원", gender: "여성" },
  { id: "member-7", name: "윤다은", status: "활동중", level: "D", memberType: "정회원", gender: "여성" },
  { id: "member-8", name: "오하늘", status: "활동중", level: "초심", memberType: "정회원", gender: "여성" },
  { id: "guest-member-1", name: "서지아", nick: "지아", status: "활동중", level: "D", memberType: "게스트", feeType: "게스트", gender: "여성" },
];

const events = [
  { id: EVENT_ID, title: "10월 마지막 토요일 정모", date: "2026-10-31", day: "토", start: "15:00", end: "18:00", place: "공릉 배드민턴장", capacity: 20, courtCount: 3, matchType: "여복", meetingType: "regular", memo: "14시 50분까지 코트 앞에 모여주세요." },
  { id: "preview-meeting-2026-11-07", title: "11월 첫째 주 정모", date: "2026-11-07", day: "토", start: "15:00", end: "18:00", place: "공릉 배드민턴장", capacity: 20, courtCount: 3, matchType: "여복", meetingType: "regular" },
];

const votes = {
  [EVENT_ID]: Object.fromEntries(members.slice(0, 8).map((member) => [member.id, "참석"])),
  "preview-meeting-2026-11-07": Object.fromEntries(members.slice(0, 4).map((member) => [member.id, "참석"])),
};

const storage = {
  "funcock-members": members,
  "funcock-events": events,
  "funcock-votes": votes,
  "funcock-attendance": { [`${EVENT_ID}-member-1`]: "도착", [`${EVENT_ID}-member-2`]: "도착", [`${EVENT_ID}-member-3`]: "도착", [`${EVENT_ID}-member-4`]: "도착" },
  "funcock-payments": [{ id: "payment-1", eventId: EVENT_ID, memberId: "member-7", name: "윤다은", amount: 10000, paid: false }],
  "funcock-guest-details": { guest1: { name: "게스트 지아", gender: "여성", level: "D" }, guest2: { name: "게스트 나연", gender: "여성", level: "C" } },
  "funcock-queue-by-event": { [EVENT_ID]: ["정수빈", "한예린", "윤다은", "오하늘"] },
  "funcock-queue-joined-at": { 정수빈: Date.now() - 900000, 한예린: Date.now() - 720000, 윤다은: Date.now() - 540000, 오하늘: Date.now() - 360000 },
  "funcock-courts": [
    { name: "1코트", status: "경기중", a: ["김배루", "이지윤"], b: ["박서현", "최민아"], startedAt: Date.now() - 780000, gameId: "preview-game-1" },
    { name: "2코트", status: "경기중", a: ["한예린", "윤다은"], b: ["정수빈", "오하늘"], startedAt: Date.now() - 420000, gameId: "preview-game-2" },
    { name: "3코트", status: "대기", a: [], b: [], startedAt: null, gameId: null },
  ],
  "funcock-game-results": [
    { id: "result-1", eventId: EVENT_ID, eventTitle: "10월 마지막 토요일 정모", court: "1코트", matchType: "여복", a: ["김배루", "이지윤"], b: ["박서현", "최민아"], winner: "A팀 승", scoreA: 21, scoreB: 17, endedAt: "2026. 10. 31. 오후 4:02" },
    { id: "result-2", eventId: EVENT_ID, eventTitle: "10월 마지막 토요일 정모", court: "2코트", matchType: "여복", a: ["한예린", "윤다은"], b: ["정수빈", "오하늘"], winner: "B팀 승", scoreA: 18, scoreB: 21, endedAt: "2026. 10. 31. 오후 4:18" },
  ],
  "funcock-paused": [],
  "funcock-partner-requests": [],
};

export function seedUiPreview() {
  Object.entries(storage).forEach(([key, value]) => localStorage.setItem(key, JSON.stringify(value)));
}

export function installSupabasePreviewGuard() {
  if (window.__BAERURI_PREVIEW_GUARD__) return;
  window.__BAERURI_PREVIEW_GUARD__ = true;
  const originalFetch = window.fetch.bind(window);
  window.__BAERURI_PREVIEW_NETWORK__ = [];
  window.fetch = (input, init) => {
    const url = String(typeof input === "string" ? input : input?.url || "");
    window.__BAERURI_PREVIEW_NETWORK__.push(url);
    if (/supabase\.(co|in)/i.test(url)) return Promise.reject(new Error("UI Preview blocks Supabase network requests."));
    return originalFetch(input, init);
  };
}

export function getPreviewAuthMember(persona = "member") {
  const source = persona === "guest" ? members.find((member) => member.id === "guest-member-1") : members[0];
  return {
    ...source,
    authUserId: `preview-${source.id}`,
    isCurrentUser: true,
    role: "회원",
  };
}

export const previewMeetingId = EVENT_ID;
