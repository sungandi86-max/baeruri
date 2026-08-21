import React from "react";
import { useLocalStorageState } from "../../hooks/useLocalStorage";
import { ATTENDANCE_VOTE, getAttendanceLabel, getGuestApplicationStatus } from "../../utils/attendance";
import { getBaeruriMemberType } from "../../utils/baeruriFees";
import { isActivePartnerRequest } from "../../utils/partnerRequests";
import { Icon } from "../ui/Icon";
import { PromoPoster } from "../ui/PromoPoster";

const quickMenus = [
  { title: "정모", tab: "현장모드", icon: "calendar" },
  { title: "자체대회", tab: "대회", icon: "trophy" },
  { title: "회비", tab: "회비관리", icon: "wallet" },
  { title: "회원", tab: "회원", icon: "users" },
];

function getHomeEvents(events) {
  const sorted = [...events].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const today = getLocalDateKey();
  const upcoming = sorted.filter((event) => event.date >= today);
  return (upcoming.length ? upcoming : sorted.slice(-3).reverse()).slice(0, 3);
}

function getMobileSchedule(events) {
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

function formatMeetingDate(event, includeYear = false) {
  if (!event?.date) return "";
  const date = new Date(`${event.date}T00:00:00`);
  if (Number.isNaN(date.getTime())) return event.date;
  if (includeYear) return date.toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric", weekday: "short" });
  return `${date.getMonth() + 1}.${date.getDate()}(${date.toLocaleDateString("ko-KR", { weekday: "short" }).replace("요일", "")})`;
}

function formatMeetingDateLong(event) {
  if (!event?.date) return "날짜 확인 중";
  const date = new Date(`${event.date}T00:00:00`);
  if (Number.isNaN(date.getTime())) return event.date;
  return date.toLocaleDateString("ko-KR", { month: "long", day: "numeric", weekday: "long" });
}

function getDday(dateValue) {
  if (!dateValue) return "일정";
  const target = new Date(`${dateValue}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = Math.ceil((target.getTime() - today.getTime()) / 86400000);
  if (diff === 0) return "D-DAY";
  return diff > 0 ? `D-${diff}` : `D+${Math.abs(diff)}`;
}

function getEventSummary(event, votes, guestDetails) {
  const entries = Object.entries(votes[event?.id] || {});
  const joinedIds = entries.filter(([, type]) => type === ATTENDANCE_VOTE.confirmed).map(([id]) => id);
  const occupiedIds = entries.filter(([, type]) => [ATTENDANCE_VOTE.applied, ATTENDANCE_VOTE.confirmed].includes(type)).map(([id]) => id);
  const applicationIds = entries.filter(([, type]) => [ATTENDANCE_VOTE.applied, ATTENDANCE_VOTE.confirmed, ATTENDANCE_VOTE.waiting].includes(type)).map(([id]) => id);
  const waiting = entries.filter(([, type]) => type === ATTENDANCE_VOTE.waiting).length;
  const guests = joinedIds.filter((id) => String(id).startsWith("guest-") || guestDetails[id]).length;
  const remaining = Math.max((event?.capacity || 0) - occupiedIds.length, 0);
  return { joinedIds, applicationIds, waiting, guests, remaining, recruitment: getRecruitmentPhase(event, remaining) };
}

function getRecruitmentPhase(event, remaining) {
  if (!event?.date) return { label: "모집 일정 확인 중", detail: "", canApply: false };
  const eventDate = new Date(`${event.date}T00:00:00`);
  const memberClose = new Date(eventDate);
  memberClose.setDate(memberClose.getDate() - 2);
  memberClose.setHours(13, 0, 0, 0);
  const guestClose = new Date(eventDate);
  guestClose.setDate(guestClose.getDate() - 1);
  guestClose.setHours(18, 0, 0, 0);
  const eventEnd = new Date(eventDate);
  eventEnd.setHours(23, 59, 59, 999);
  const now = new Date();
  if (now < memberClose) return { label: "회원 신청 중", detail: "목요일 13:00 마감", canApply: false };
  if (remaining <= 0) return { label: "신청 마감", detail: "잔여 자리 없음", canApply: false };
  if (now < guestClose) return { label: "게스트 모집 중", detail: `잔여 ${remaining}자리`, canApply: true };
  if (now < eventDate) return { label: "신청 마감", detail: "최종 참가자 확정", canApply: false };
  if (now <= eventEnd) return { label: "정모 진행", detail: "참가자와 게임 운영을 확인하세요", canApply: false };
  return { label: "정모 종료", detail: "기록과 결과를 확인하세요", canApply: false };
}

export function Home({ members, events, votes, attendance, payments, onNavigate, onOpenEvent, onOpenGuest, adminMode, viewerMemberId = null, visibleTabs = [] }) {
  const [guestDetails] = useLocalStorageState("funcock-guest-details", {});
  const [partnerRequests] = useLocalStorageState("funcock-partner-requests", []);
  const homeEvents = getHomeEvents(events);
  const { weeklyEvent, nextEvent } = getMobileSchedule(events);
  const weeklySummary = weeklyEvent ? getEventSummary(weeklyEvent, votes, guestDetails) : null;
  const nextSummary = nextEvent ? getEventSummary(nextEvent, votes, guestDetails) : null;
  const featuredSummary = homeEvents[0] ? getEventSummary(homeEvents[0], votes, guestDetails) : { joinedIds: [], waiting: 0, guests: 0 };
  const unpaid = payments.filter((payment) => !payment.paid);
  const activeMembers = members.filter((member) => !member.status || member.status === "활동중");
  const effectiveViewerMemberId = getSessionViewerMemberId(viewerMemberId);
  const viewerMember = effectiveViewerMemberId == null
    ? null
    : members.find((member) => String(member.id) === String(effectiveViewerMemberId)) || null;
  const viewerStatusEvent = weeklyEvent || nextEvent;
  const viewerVote = viewerStatusEvent && viewerMember ? votes[viewerStatusEvent.id]?.[viewerMember.id] : null;
  const viewerOnsiteStatus = viewerStatusEvent && viewerMember ? attendance?.[`${viewerStatusEvent.id}-${viewerMember.id}`] : null;
  const viewerPartnerRequestCount = viewerStatusEvent && viewerMember
    ? (Array.isArray(partnerRequests) ? partnerRequests : []).filter((request) => isActivePartnerRequest(request)
      && (!request.eventId || String(request.eventId) === String(viewerStatusEvent.id))
      && isViewerInPartnerRequest(request, viewerMember, members)).length
    : 0;
  const visibleTabNames = visibleTabs.map((tab) => tab.name);
  const canManageSchedule = visibleTabNames.includes("일정등록");
  const desktopMenus = quickMenus.filter((menu) => visibleTabNames.includes(menu.tab) || (!adminMode && menu.title === "정모"));

  return (
    <>
      <div className="min-[1200px]:hidden">
        <section className="pb-5" aria-labelledby="mobile-home-title">
          <PromoPoster className="mx-auto max-w-lg" desktopHidden />
          <div className="mx-auto max-w-lg px-1 pt-4">
            <h1 id="mobile-home-title" className="font-baeruri-display break-keep text-[19px] leading-[1.4] text-baeruri-text"><span className="block min-[430px]:inline">서울 동북권 2030·40</span>{" "}<span className="block min-[430px]:inline">여자복식 배드민턴 모임</span></h1>
            <p className="mt-2 break-keep text-sm leading-6 text-baeruri-secondary">가입 기준과 모임 안내는 포스터에서 확인하세요.</p>
            {viewerMember && getBaeruriMemberType(viewerMember) === "게스트" ? (
              <button type="button" onClick={() => onNavigate("게스트모집")} className="mt-3 inline-flex min-h-12 w-full items-center justify-center rounded-2xl bg-baeruri-pink px-5 text-sm font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink focus-visible:ring-offset-2">
                게스트 신청하기
              </button>
            ) : null}
          </div>
        </section>

        <section className="border-t border-baeruri-border pt-5" aria-labelledby="weekly-meeting-title">
          <div className="flex min-h-12 items-center justify-between gap-4 px-1">
            <h2 id="weekly-meeting-title" className="font-baeruri-display text-[21px]">이번 주 정모</h2>
            {weeklyEvent ? <span className="rounded-full bg-baeruri-pink-soft px-3 py-1.5 text-xs font-bold tabular-nums text-baeruri-pink">{getDday(weeklyEvent.date)}</span> : null}
          </div>
          {weeklyEvent ? (
            <MobileWeeklyMeeting
              event={weeklyEvent}
              summary={weeklySummary}
              viewerKnown={Boolean(viewerMember)}
              viewerVote={effectiveViewerMemberId == null ? null : votes[weeklyEvent.id]?.[effectiveViewerMemberId]}
              viewerOnsiteStatus={effectiveViewerMemberId == null ? null : attendance?.[`${weeklyEvent.id}-${effectiveViewerMemberId}`]}
              onNavigate={onNavigate}
              onOpenEvent={onOpenEvent}
              onOpenGuest={onOpenGuest}
            />
          ) : <EmptyMeeting onNavigate={onNavigate} canManageSchedule={canManageSchedule} />}
        </section>

        {nextEvent ? <NextMeeting event={nextEvent} summary={nextSummary} onOpenEvent={onOpenEvent} /> : null}
        {viewerMember ? (
          <MyStatus
            event={viewerStatusEvent}
            member={viewerMember}
            vote={viewerVote}
            onsiteStatus={viewerOnsiteStatus}
            partnerRequestCount={viewerPartnerRequestCount}
            guestDetail={guestDetails[viewerMember.id]}
          />
        ) : null}
      </div>

      <div className="hidden space-y-8 min-[1200px]:block">
        <section className="flex items-end justify-between">
          <div>
            <p className="text-sm font-semibold text-baeruri-pink">{adminMode ? "운영진 홈" : "배루리 홈"}</p>
            <h1 className="font-baeruri-display mt-1 text-[29px]">{adminMode ? "이번 주 운영을 정리해요" : "이번 주 배루리 일정"}</h1>
            <p className="mt-2 text-sm text-baeruri-secondary">일정과 확인할 업무를 한 화면에서 살펴보세요.</p>
          </div>
          <p className="text-sm font-medium text-baeruri-muted">{new Date().toLocaleDateString("ko-KR", { month: "long", day: "numeric", weekday: "long" })}</p>
        </section>

        <div className="grid grid-cols-[minmax(0,1.35fr)_minmax(20rem,0.65fr)] gap-10">
          <section aria-labelledby="desktop-events-title">
            <div className="flex min-h-12 items-center justify-between border-b border-baeruri-text pb-3">
              <h2 id="desktop-events-title" className="font-baeruri-display text-[23px]">다가오는 모임</h2>
              {canManageSchedule ? <button type="button" onClick={() => onNavigate("일정등록")} className="min-h-12 px-2 text-sm font-semibold text-baeruri-pink">일정 관리</button> : null}
            </div>
            {homeEvents.length ? homeEvents.map((event) => (
              <DesktopEventRow key={event.id} event={event} summary={getEventSummary(event, votes, guestDetails)} onOpenEvent={onOpenEvent} onOpenGuest={onOpenGuest} adminMode={adminMode} />
            )) : <EmptyMeeting onNavigate={onNavigate} canManageSchedule={canManageSchedule} desktop />}
          </section>
          <div className="space-y-8">
            <section aria-labelledby="check-title">
              <div className="flex items-center justify-between border-b border-baeruri-text pb-3">
                <h2 id="check-title" className="font-baeruri-display text-[23px]">{adminMode ? "확인할 업무" : "모임 현황"}</h2>
                <Icon name={adminMode ? "bell" : "users"} size={20} className="text-baeruri-pink" />
              </div>
              <div className="divide-y divide-baeruri-border">
                {adminMode ? <>
                  <DashboardRow label="미입금" value={`${unpaid.length}건`} onClick={() => onNavigate("정산관리")} />
                  <DashboardRow label="활동 회원" value={`${activeMembers.length}명`} onClick={() => onNavigate("회원")} />
                  <DashboardRow label="대기 신청" value={`${featuredSummary.waiting}명`} onClick={() => onNavigate("참석관리")} />
                </> : <>
                  <DashboardRow label="이번 주 참석 확정" value={`${featuredSummary.joinedIds.length}명`} onClick={() => onNavigate("참석투표")} />
                  <DashboardRow label="이번 주 대기" value={`${featuredSummary.waiting}명`} onClick={() => onNavigate("참석투표")} />
                </>}
              </div>
            </section>

            <section aria-labelledby="management-title">
              <div className="flex items-center justify-between border-b border-baeruri-text pb-3">
                <h2 id="management-title" className="font-baeruri-display text-[23px]">{adminMode ? "운영 바로가기" : "바로가기"}</h2>
                <button type="button" onClick={() => onNavigate("더보기")} className="min-h-12 px-2 text-sm font-semibold text-baeruri-secondary">전체 메뉴</button>
              </div>
              <div className="grid grid-cols-2 divide-x divide-y divide-baeruri-border border-b border-baeruri-border">
                {desktopMenus.map((menu) => <DesktopMenuRow key={menu.title} menu={menu} onNavigate={onNavigate} />)}
              </div>
            </section>
          </div>
        </div>
      </div>
    </>
  );
}

function MobileWeeklyMeeting({ event, summary, viewerKnown, viewerVote, viewerOnsiteStatus, onNavigate, onOpenEvent, onOpenGuest }) {
  const title = event.title || "배루리 정모";
  const thumbnail = event.thumbnail || event.image || event.imageUrl;
  const attendanceLabel = viewerKnown ? getHomeAttendanceLabel(viewerVote, viewerOnsiteStatus) : null;
  return (
    <article className="mt-3 rounded-[22px] border border-baeruri-border bg-white p-5">
      <div className={thumbnail ? "grid grid-cols-[minmax(0,1fr)_92px] items-start gap-4" : ""}>
        <div className="min-w-0">
          <h3 className="font-baeruri-display break-keep text-[20px] text-baeruri-text">{title}</h3>
          <p className="mt-2 font-semibold text-baeruri-text">{formatMeetingDateLong(event)} · {event.start || "시간 확인 중"}</p>
          <p className="mt-1 truncate text-sm text-baeruri-secondary">{event.place || "장소 확인 중"}</p>
        </div>
        {thumbnail ? <img src={thumbnail} alt={`${title} 일정 사진`} width="184" height="144" className="h-[72px] w-[92px] rounded-2xl object-cover" /> : null}
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-y border-baeruri-border py-4">
        <p className="text-sm font-semibold tabular-nums text-baeruri-text">{summary.joinedIds.length}명 참석중{event.capacity ? ` / ${event.capacity}명` : ""}</p>
        {attendanceLabel ? <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${attendanceLabel === "참석중" || attendanceLabel === "현장 출석" ? "bg-baeruri-pink-soft text-baeruri-pink" : "bg-baeruri-background text-baeruri-secondary"}`}>내 상태 · {attendanceLabel}</span> : null}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <EventAction icon="heart" label={attendanceLabel ? (attendanceLabel === "미신청" ? "참석하기" : attendanceLabel) : "참석 확인"} onClick={() => onNavigate("참석투표")} primary={attendanceLabel === "미신청"} />
        <EventAction icon="calendar" label="정모 보기" onClick={() => onOpenEvent(event.id, "참가자")} />
      </div>

      {summary.recruitment.canApply ? (
        <button type="button" onClick={() => onOpenGuest(event.id)} className="mt-4 flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl bg-baeruri-yellow px-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">
          <span><strong className="block text-sm text-baeruri-text">게스트 모집 중</strong><span className="mt-1 block text-xs text-baeruri-secondary">{summary.recruitment.detail}</span></span>
          <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-baeruri-pink">게스트 신청<Icon name="chevronRight" size={16} /></span>
        </button>
      ) : null}
    </article>
  );
}

function NextMeeting({ event, summary, onOpenEvent }) {
  return (
    <section className="mt-7 border-t border-baeruri-border pt-5" aria-labelledby="next-meeting-title">
      <h2 id="next-meeting-title" className="font-baeruri-display px-1 text-[19px]">다음 일정</h2>
      <button type="button" onClick={() => onOpenEvent(event.id, "참가자")} className="mt-3 flex min-h-16 w-full items-center justify-between gap-4 border-b border-baeruri-border px-1 pb-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">
        <span className="min-w-0">
          <strong className="block truncate text-sm">{formatMeetingDateLong(event)} · {event.start || "시간 확인 중"}</strong>
          <span className="mt-1 block truncate text-xs text-baeruri-secondary">{event.place || "장소 확인 중"}</span>
          <span className="mt-1 block text-xs font-semibold tabular-nums text-baeruri-text">{summary.joinedIds.length}명 참석중{event.capacity ? ` / ${event.capacity}명` : ""}</span>
        </span>
        <Icon name="chevronRight" size={18} className="shrink-0 text-baeruri-muted" />
      </button>
    </section>
  );
}

function MyStatus({ event, member, vote, onsiteStatus, partnerRequestCount, guestDetail }) {
  const isGuestMember = getBaeruriMemberType(member) === "게스트";
  const attendanceLabel = event ? getHomeAttendanceLabel(vote, onsiteStatus) : "확인할 정모 없음";
  const guestStatus = event ? getHomeGuestStatus(guestDetail, event.id, vote) : "모집 일정 확인 중";
  return (
    <section className="mt-7 border-t border-baeruri-border pt-5" aria-labelledby="my-status-title">
      <h2 id="my-status-title" className="font-baeruri-display px-1 text-[19px]">내 상태</h2>
      <dl className="mt-2 divide-y divide-baeruri-border px-1 text-sm">
        <StatusRow label="내 참석" value={attendanceLabel} emphasize={["참석중", "현장 출석"].includes(attendanceLabel)} />
        {isGuestMember ? <StatusRow label="게스트 신청" value={guestStatus} emphasize={guestStatus === "승인"} /> : null}
        <StatusRow label="파트너 요청" value={partnerRequestCount ? `${partnerRequestCount}건` : "없음"} />
      </dl>
    </section>
  );
}

function StatusRow({ label, value, emphasize = false }) {
  return <div className="flex min-h-12 items-center justify-between gap-4"><dt className="text-baeruri-secondary">{label}</dt><dd className={`font-semibold ${emphasize ? "text-baeruri-pink" : "text-baeruri-text"}`}>{value}</dd></div>;
}

function DesktopEventRow({ event, summary, onOpenEvent, onOpenGuest, adminMode }) {
  return (
    <article className="grid grid-cols-[72px_minmax(0,1fr)_auto] items-center gap-5 border-b border-baeruri-border py-5">
      <span className="rounded-full bg-baeruri-pink-soft px-3 py-2 text-center text-xs font-bold tabular-nums text-baeruri-pink">{getDday(event.date)}</span>
      <div className="min-w-0">
        <h3 className="font-baeruri-display break-keep text-xl">{event.title || "배루리 정모"}</h3>
        <p className="mt-1 break-keep text-sm leading-6 text-baeruri-secondary">{formatMeetingDate(event)} · {event.start}–{event.end} · {event.place || "장소 확인 중"}</p>
        <p className="mt-1 text-xs text-baeruri-muted">비용 {event.cost || "없음"} · {summary.joinedIds.length}명 참석중{event.capacity ? ` / ${event.capacity}명` : ""}</p>
      </div>
      <div className="flex items-center gap-2 min-[1440px]:gap-5">
        <span className="hidden text-sm text-baeruri-secondary min-[1440px]:inline"><strong className="mr-1 tabular-nums text-baeruri-text">{summary.joinedIds.length}</strong>참석</span>
        <span className="hidden text-xs font-semibold text-baeruri-pink min-[1440px]:inline">{summary.recruitment.label}</span>
        <button type="button" onClick={() => onOpenGuest(event.id)} disabled={!summary.recruitment.canApply} className="min-h-12 px-2 text-sm font-semibold text-baeruri-secondary disabled:text-baeruri-muted">게스트</button>
        <button type="button" onClick={() => onOpenEvent(event.id, "참가자")} className="flex min-h-12 items-center gap-1 px-2 text-sm font-semibold text-baeruri-text">{adminMode ? "운영 열기" : "정모 보기"} <Icon name="chevronRight" size={17} /></button>
      </div>
    </article>
  );
}

function EventAction({ icon, label, onClick, primary = false, disabled = false }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={`flex min-h-12 items-center justify-center gap-2 rounded-2xl border text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink disabled:cursor-not-allowed disabled:bg-baeruri-background disabled:text-baeruri-muted ${primary ? "border-baeruri-pink-soft bg-baeruri-pink-soft text-baeruri-pink" : "border-baeruri-border bg-white text-baeruri-secondary hover:text-baeruri-text"}`}>
      <Icon name={icon} size={19} />{label}
    </button>
  );
}

function EmptyMeeting({ onNavigate, canManageSchedule = false, desktop = false }) {
  return (
    <div className={`flex items-center gap-5 ${desktop ? "border-b border-baeruri-border py-7" : "px-2 py-8"}`}>
      <img src="/brand/baeruri-bear.png" alt="TEAM BAERURI 곰돌이 캐릭터" width="800" height="800" className="h-24 w-24 shrink-0 object-contain" />
      <div>
        <h2 className="font-baeruri-display text-[21px]">이번 주 정모가 없어요</h2>
        <p className="mt-2 break-keep text-sm leading-6 text-baeruri-secondary">다음 배루리 일정을 <span className="whitespace-nowrap">준비하고 있어요.</span></p>
        {canManageSchedule ? <button type="button" onClick={() => onNavigate("일정등록")} className="mt-2 min-h-12 text-sm font-semibold text-baeruri-pink">정모 만들기</button> : null}
      </div>
    </div>
  );
}

function getSessionViewerMemberId(viewerMemberId) {
  if (viewerMemberId != null) return viewerMemberId;
  try { return sessionStorage.getItem("baeruri-current-member-id") || null; }
  catch { return null; }
}

function getHomeAttendanceLabel(vote, onsiteStatus) {
  const label = getAttendanceLabel(vote, onsiteStatus);
  if (label === "확정") return "참석중";
  if (label === "신청") return "신청중";
  return label;
}

function getHomeGuestStatus(detail, eventId, vote) {
  const storedStatus = detail?.applications?.[eventId]?.status || detail?.applicationStatus;
  if (!storedStatus && !vote) return "미신청";
  return getGuestApplicationStatus(detail, eventId, vote);
}

function isViewerInPartnerRequest(request, member, members) {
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

function DesktopMenuRow({ menu, onNavigate }) {
  return (
    <button type="button" onClick={() => onNavigate(menu.tab)} className="flex min-h-16 items-center gap-3 px-4 text-left text-sm font-semibold text-baeruri-secondary transition-colors hover:bg-white hover:text-baeruri-pink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">
      <Icon name={menu.icon} size={19} />
      <span>{menu.title}</span>
    </button>
  );
}

function DashboardRow({ label, value, onClick }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-14 w-full items-center justify-between text-left text-sm hover:text-baeruri-pink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">
      <span className="text-baeruri-secondary">{label}</span>
      <span className="flex items-center gap-2 font-semibold text-baeruri-text">{value}<Icon name="chevronRight" size={17} className="text-baeruri-muted" /></span>
    </button>
  );
}
