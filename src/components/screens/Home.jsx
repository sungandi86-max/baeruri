import React from "react";
import { useLocalStorageState } from "../../hooks/useLocalStorage";
import { Icon } from "../ui/Icon";

const quickMenus = [
  { title: "정모", tab: "현장모드", icon: "calendar" },
  { title: "자체대회", tab: "대회", icon: "trophy" },
  { title: "회비", tab: "회비관리", icon: "wallet" },
  { title: "회원", tab: "회원", icon: "users" },
];

const avatarTones = ["bg-baeruri-pink-soft", "bg-baeruri-lavender", "bg-baeruri-sky", "bg-baeruri-mint", "bg-baeruri-yellow"];

function getHomeEvents(events) {
  const sorted = [...events].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = sorted.filter((event) => event.date >= today);
  return (upcoming.length ? upcoming : sorted.slice(-3).reverse()).slice(0, 3);
}

function formatMeetingDate(event, includeYear = false) {
  if (!event?.date) return "";
  const date = new Date(`${event.date}T00:00:00`);
  if (Number.isNaN(date.getTime())) return event.date;
  if (includeYear) return date.toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric", weekday: "short" });
  return `${date.getMonth() + 1}.${date.getDate()}(${date.toLocaleDateString("ko-KR", { weekday: "short" }).replace("요일", "")})`;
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
  const joinedIds = entries.filter(([, type]) => type === "참석").map(([id]) => id);
  const waiting = entries.filter(([, type]) => type === "대기신청").length;
  const guests = joinedIds.filter((id) => String(id).startsWith("guest-") || guestDetails[id]).length;
  const remaining = Math.max((event?.capacity || 0) - joinedIds.length, 0);
  return { joinedIds, waiting, guests, remaining, recruitment: getRecruitmentPhase(event, remaining) };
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
  if (now < guestClose) return { label: "게스트 모집 중", detail: `잔여 ${remaining}자리 · 금요일 18:00 마감`, canApply: true };
  if (now < eventDate) return { label: "신청 마감", detail: "최종 참가자 확정", canApply: false };
  if (now <= eventEnd) return { label: "정모 진행", detail: "참가자와 게임 운영을 확인하세요", canApply: false };
  return { label: "정모 종료", detail: "기록과 결과를 확인하세요", canApply: false };
}

function getPerson(id, members, guestDetails) {
  const member = members.find((item) => String(item.id) === String(id));
  if (member) return member;
  const guest = guestDetails[id];
  return { id, name: guest?.name || "게스트" };
}

export function Home({ members, events, votes, payments, onNavigate, onOpenEvent, onOpenGuest, adminMode }) {
  const [guestDetails] = useLocalStorageState("funcock-guest-details", {});
  const homeEvents = getHomeEvents(events);
  const featuredSummary = homeEvents[0] ? getEventSummary(homeEvents[0], votes, guestDetails) : { joinedIds: [], waiting: 0, guests: 0 };
  const unpaid = payments.filter((payment) => !payment.paid);
  const activeMembers = members.filter((m) => m.status !== "탈퇴");

  return (
    <>
      <div className="min-[1200px]:hidden">
        <section className="px-1 pb-5" aria-labelledby="mobile-events-title">
          <p className="text-sm font-medium text-baeruri-secondary">이번 주도 즐겁게 콕</p>
          <div className="mt-1 flex items-center justify-between gap-4">
            <h1 id="mobile-events-title" className="font-baeruri-display text-[27px] text-baeruri-text">정기모임</h1>
            <span className="text-xs font-medium text-baeruri-muted">매주 토요일</span>
          </div>
        </section>

        <section className="border-t border-baeruri-border" aria-label="배루리 일정">
          {homeEvents.length ? homeEvents.map((event, index) => (
            <MobileEventItem
              key={event.id}
              event={event}
              index={index}
              summary={getEventSummary(event, votes, guestDetails)}
              members={members}
              guestDetails={guestDetails}
              onNavigate={onNavigate}
              onOpenEvent={onOpenEvent}
              onOpenGuest={onOpenGuest}
            />
          )) : <EmptyMeeting onNavigate={onNavigate} />}
        </section>

        <section className="mt-7 border-t border-baeruri-border pt-5" aria-labelledby="quick-menu-title">
          <h2 id="quick-menu-title" className="font-baeruri-display px-1 text-xl">모임 메뉴</h2>
          <div className="mt-3 grid grid-cols-4">
            {quickMenus.map((menu) => <CompactMenu key={menu.title} menu={menu} onNavigate={onNavigate} />)}
          </div>
        </section>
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
              <button type="button" onClick={() => onNavigate("일정등록")} className="min-h-12 px-2 text-sm font-semibold text-baeruri-pink">일정 관리</button>
            </div>
            {homeEvents.length ? homeEvents.map((event) => (
              <DesktopEventRow key={event.id} event={event} summary={getEventSummary(event, votes, guestDetails)} onOpenEvent={onOpenEvent} onOpenGuest={onOpenGuest} />
            )) : <EmptyMeeting onNavigate={onNavigate} desktop />}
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
                  <DashboardRow label="배루리 팀원" value={`${activeMembers.length}명`} onClick={() => onNavigate("회원")} />
                </>}
              </div>
            </section>

            <section aria-labelledby="management-title">
              <div className="flex items-center justify-between border-b border-baeruri-text pb-3">
                <h2 id="management-title" className="font-baeruri-display text-[23px]">운영 바로가기</h2>
                <button type="button" onClick={() => onNavigate("더보기")} className="min-h-12 px-2 text-sm font-semibold text-baeruri-secondary">전체 메뉴</button>
              </div>
              <div className="grid grid-cols-2 divide-x divide-y divide-baeruri-border border-b border-baeruri-border">
                {quickMenus.map((menu) => <DesktopMenuRow key={menu.title} menu={menu} onNavigate={onNavigate} />)}
              </div>
            </section>
          </div>
        </div>
      </div>
    </>
  );
}

function MobileEventItem({ event, index, summary, members, guestDetails, onNavigate, onOpenEvent, onOpenGuest }) {
  const title = event.title || (index === 0 ? "이번 주 배루리 정모" : "배루리 정모");
  const people = summary.joinedIds.map((id) => getPerson(id, members, guestDetails));
  const thumbnail = event.thumbnail || event.image || event.imageUrl;
  return (
    <article className="border-b border-baeruri-border px-1 py-7 first:pt-6">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 shrink-0 rounded-full bg-baeruri-pink-soft px-3 py-2 text-xs font-bold tabular-nums text-baeruri-pink">{getDday(event.date)}</span>
        <div className="min-w-0 flex-1">
          <h2 className="font-baeruri-display break-keep text-[21px] text-baeruri-text">{title}</h2>
          <p className="mt-1 text-xs font-medium text-baeruri-muted">{index === 0 ? "이번 주 정모" : "다음 일정"}</p>
        </div>
      </div>
      <div className={`mt-5 ${thumbnail ? "grid grid-cols-[minmax(0,1fr)_104px] items-start gap-4" : ""}`}>
        <dl className="grid min-w-0 grid-cols-[42px_minmax(0,1fr)] gap-y-2 text-sm">
          <dt className="text-baeruri-muted">일시</dt><dd className="font-medium text-baeruri-text">{formatMeetingDate(event)} {event.start}</dd>
          <dt className="text-baeruri-muted">장소</dt><dd className="truncate font-medium text-baeruri-text">{event.place || "장소 확인 중"}</dd>
          <dt className="text-baeruri-muted">비용</dt><dd className="font-medium text-baeruri-text">{event.cost || "없음"}</dd>
          <dt className="text-baeruri-muted">참석</dt><dd className="font-medium tabular-nums text-baeruri-text">{summary.joinedIds.length}명 참석중{event.capacity ? ` / ${event.capacity}명` : ""}</dd>
        </dl>
        {thumbnail && <img src={thumbnail} alt={`${title} 일정 사진`} width="208" height="152" className="h-[76px] w-[104px] rounded-2xl object-cover" />}
      </div>
      <div className="mt-5">
        <AvatarRow people={people} />
      </div>
      <button type="button" onClick={() => onOpenGuest(event.id)} className="mt-4 flex min-h-12 w-full items-center justify-between border-y border-baeruri-border py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">
        <span className="text-sm font-semibold text-baeruri-text">{summary.recruitment.label}</span>
        <span className="flex items-center gap-1 text-xs text-baeruri-secondary">{summary.recruitment.detail}<Icon name="chevronRight" size={16} /></span>
      </button>
      <div className="mt-5 grid grid-cols-3 gap-2">
        <EventAction icon="heart" label="참석 신청" onClick={() => onNavigate("참석투표")} primary />
        <EventAction icon="users" label="게스트" onClick={() => onOpenGuest(event.id)} disabled={!summary.recruitment.canApply} />
        <EventAction icon="calendar" label="들어가기" onClick={() => onOpenEvent(event.id, "참가자")} />
      </div>
    </article>
  );
}

function DesktopEventRow({ event, summary, onOpenEvent, onOpenGuest }) {
  return (
    <article className="grid grid-cols-[72px_minmax(0,1fr)_auto] items-center gap-5 border-b border-baeruri-border py-5">
      <span className="rounded-full bg-baeruri-pink-soft px-3 py-2 text-center text-xs font-bold tabular-nums text-baeruri-pink">{getDday(event.date)}</span>
      <div className="min-w-0">
        <h3 className="font-baeruri-display truncate text-xl">{event.title || "배루리 정모"}</h3>
        <p className="mt-1 truncate text-sm text-baeruri-secondary">{formatMeetingDate(event, true)} · {event.start}–{event.end} · {event.place || "장소 확인 중"}</p>
        <p className="mt-1 text-xs text-baeruri-muted">비용 {event.cost || "없음"} · {summary.joinedIds.length}명 참석중{event.capacity ? ` / ${event.capacity}명` : ""}</p>
      </div>
      <div className="flex items-center gap-5">
        <span className="text-sm text-baeruri-secondary"><strong className="mr-1 tabular-nums text-baeruri-text">{summary.joinedIds.length}</strong>참석</span>
        <span className="text-xs font-semibold text-baeruri-pink">{summary.recruitment.label}</span>
        <button type="button" onClick={() => onOpenGuest(event.id)} disabled={!summary.recruitment.canApply} className="min-h-12 px-2 text-sm font-semibold text-baeruri-secondary disabled:text-baeruri-muted">게스트</button>
        <button type="button" onClick={() => onOpenEvent(event.id, "참가자")} className="flex min-h-12 items-center gap-1 px-2 text-sm font-semibold text-baeruri-text">운영 열기 <Icon name="chevronRight" size={17} /></button>
      </div>
    </article>
  );
}

function AvatarRow({ people }) {
  if (!people.length) return <p className="text-xs text-baeruri-muted">아직 참석 신청 전이에요.</p>;
  const shown = people.slice(0, 6);
  const rest = people.length - shown.length;
  return (
    <div className="flex items-center" aria-label={`참석자 ${people.length}명`}>
      {shown.map((person, index) => {
        const image = person.profileImage || person.avatarUrl || person.imageUrl || person.avatar;
        return image ? (
          <img key={person.id ?? index} src={image} alt={`${person.name || "참석자"} 프로필`} width="80" height="80" className={`h-10 w-10 rounded-full border-2 border-white object-cover ${index ? "-ml-2" : ""}`} />
        ) : (
          <span key={person.id ?? index} title={person.name} className={`flex h-10 w-10 items-center justify-center rounded-full border-2 border-white text-xs font-bold text-baeruri-secondary ${avatarTones[index % avatarTones.length]} ${index ? "-ml-2" : ""}`}>{String(person.name || "배").slice(0, 1)}</span>
        );
      })}
      {rest > 0 && <span className="-ml-2 flex h-10 min-w-10 items-center justify-center rounded-full border-2 border-white bg-baeruri-background px-2 text-xs font-bold text-baeruri-secondary">+{rest}</span>}
    </div>
  );
}

function EventAction({ icon, label, onClick, primary = false, disabled = false }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={`flex min-h-12 items-center justify-center gap-2 rounded-2xl border text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink disabled:cursor-not-allowed disabled:bg-baeruri-background disabled:text-baeruri-muted ${primary ? "border-baeruri-pink-soft bg-baeruri-pink-soft text-baeruri-pink" : "border-baeruri-border bg-white text-baeruri-secondary hover:text-baeruri-text"}`}>
      <Icon name={icon} size={19} />{label}
    </button>
  );
}

function EmptyMeeting({ onNavigate, desktop = false }) {
  return (
    <div className={`flex items-center gap-5 ${desktop ? "border-b border-baeruri-border py-7" : "px-2 py-8"}`}>
      <img src="/brand/baeruri-bear.png" alt="TEAM BAERURI 곰돌이 캐릭터" width="800" height="800" className="h-24 w-24 shrink-0 object-contain" />
      <div>
        <h2 className="font-baeruri-display text-[21px]">이번 주 정모가 없어요</h2>
        <p className="mt-2 break-keep text-sm leading-6 text-baeruri-secondary">다음 배루리 일정을 준비하고 있어요.</p>
        <button type="button" onClick={() => onNavigate("일정등록")} className="mt-2 min-h-12 text-sm font-semibold text-baeruri-pink">일정 등록하기</button>
      </div>
    </div>
  );
}

function CompactMenu({ menu, onNavigate }) {
  return (
    <button type="button" onClick={() => onNavigate(menu.tab)} className="flex min-h-[76px] flex-col items-center justify-center gap-2 rounded-2xl text-xs font-semibold text-baeruri-secondary transition-colors hover:bg-white hover:text-baeruri-pink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">
      <Icon name={menu.icon} size={21} />
      <span>{menu.title}</span>
    </button>
  );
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
