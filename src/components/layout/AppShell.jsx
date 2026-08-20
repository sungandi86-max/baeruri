import React, { useState } from "react";
import { STORAGE_KEYS } from "../../constants/storage";
import { allTabs, hasRoleAccess } from "../../constants/roles";
import { getMobileNavigationHubs, getVisibleNavigationHubs, isHubActive } from "../../constants/navigation";
import { useLocalStorageState } from "../../hooks/useLocalStorage";
import { useToast } from "../../hooks/useToast";
import { Icon } from "../ui/Icon";
import { getDayName, getTitleByDate, calcCapacity } from "../../utils/date";
import { exportLocalPrototype, importLocalPrototype } from "../../utils/backup";
import { Home } from "../screens/Home";
import { PollView } from "../screens/PollView";
import { ScheduleView } from "../screens/ScheduleView";
import { AttendanceManage } from "../screens/AttendanceManage";
import { LiveCourt } from "../screens/LiveCourt/index";
import { FeeManage } from "../screens/FeeManage";
import { Settlement } from "../screens/Settlement";
import { KakaoShare } from "../screens/KakaoShare";
import { Members } from "../screens/Members";
import { JoinRequests } from "../screens/JoinRequests";
import { LeaveManage } from "../screens/LeaveManage";
import { StatsView } from "../screens/StatsView";
import { InviteLink } from "../screens/InviteLink";
import { ReservationStatus } from "../screens/ReservationStatus";
import { Support } from "../screens/Support";
import { Guide } from "../screens/Guide";
import { DatabaseDesign } from "../screens/DatabaseDesign";
import { SupabaseConnect } from "../screens/SupabaseConnect";
import { MoreMenu } from "../screens/MoreMenu";
import { TournamentComingSoon } from "../screens/TournamentComingSoon";
import { EventDetail } from "../screens/EventDetail";
import { GuestRecruitment } from "../screens/GuestRecruitment";

const initialMembers = [];
const defaultEvents = [];

export function AppShell() {
  const showToast = useToast();
  const [activeTab, setActiveTab] = useState("홈");
  const [selectedEventId, setSelectedEventId] = useState(null);
  const [selectedGuestEventId, setSelectedGuestEventId] = useState(null);
  const [eventDetailTab, setEventDetailTab] = useState("참가자");
  const [members, setMembers] = useLocalStorageState("funcock-members", initialMembers);
  const [events, setEvents] = useLocalStorageState("funcock-events", defaultEvents);
  const [votes, setVotes] = useLocalStorageState("funcock-votes", {});
  const [payments, setPayments] = useLocalStorageState("funcock-payments", []);
  const [attendance, setAttendance] = useLocalStorageState("funcock-attendance", {});
  const [currentRoles, setCurrentRoles] = useState(["회원"]);
  const [adminPassword] = useLocalStorageState("funcock-admin-password", "fc2026");
  const [pendingRole, setPendingRole] = useState(null);
  const [pwInput, setPwInput] = useState("");
  const [pwError, setPwError] = useState(false);
  const handleRoleSelect = (value) => {
    if (value === "회원") { setCurrentRoles(["회원"]); setActiveTab("홈"); return; }
    setPendingRole(value); setPwInput(""); setPwError(false);
  };
  const confirmPassword = () => {
    if (pwInput === adminPassword) { setCurrentRoles(pendingRole.split("+")); setActiveTab("홈"); setPendingRole(null); setPwInput(""); }
    else setPwError(true);
  };
  const cancelPassword = () => { setPendingRole(null); setPwInput(""); setPwError(false); };
  const visibleTabs = allTabs.filter((tab) => hasRoleAccess(tab.roles, currentRoles));
  const desktopNavigation = getVisibleNavigationHubs(currentRoles, "desktop");
  const bottomNavigation = getMobileNavigationHubs(currentRoles);
  const navigateTo = (tabName) => {
    if (tabName === "현장모드" && currentRoles.length === 1 && currentRoles[0] === "회원") {
      const event = getPrimaryEvent(events);
      if (!event) { setActiveTab("참석투표"); return; }
      setSelectedEventId(event.id);
      setEventDetailTab("참가자");
      setActiveTab("정모상세");
      return;
    }
    const tab = allTabs.find((item) => item.name === tabName);
    if (!tab || hasRoleAccess(tab.roles, currentRoles)) { setActiveTab(tabName); return; }
    handleRoleSelect("대표운영진");
  };
  const openEvent = (eventId, tab = "참가자") => {
    setSelectedEventId(eventId);
    setEventDetailTab(tab);
    setActiveTab("정모상세");
  };
  const openGuestRecruitment = (eventId) => {
    setSelectedGuestEventId(eventId);
    setActiveTab("게스트모집");
  };
  const reset = () => { if (!window.confirm("테스트 데이터를 초기화할까요?")) return; STORAGE_KEYS.forEach((key) => localStorage.removeItem(key)); window.location.reload(); };
  const createEventFromReservation = (row) => {
    const rawDate = String(row.date || "").trim();
    let date = rawDate;
    if (!rawDate.includes("-")) {
      const cleanDate = rawDate.split("(")[0];
      const [monthText, dayText] = cleanDate.split("/");
      const month = Number(monthText || 5);
      const dayNumber = Number(dayText || 1);
      date = `2026-${String(month).padStart(2, "0")}-${String(dayNumber).padStart(2, "0")}`;
    }
    if (events.some((event) => event.date === date)) { showToast("이미 생성된 정모입니다", "amber"); setActiveTab("참석투표"); return false; }
    const day = getDayName(date);
    const courtCount = [row.direct, row.c1, row.c2, row.c3].filter((value) => value && value !== "-").length || 1;
    const lesson = row.lesson ?? false;
    const racketPoll = ["월", "수", "금"].includes(day);
    setEvents((prev) => [{ id: Date.now(), title: getTitleByDate(date), date, day, place: "중랑물재생센터 실내배드민턴장", courtCount, start: "19:00", end: "21:00", capacity: calcCapacity(courtCount, lesson), mode: "자동대진", lesson, racketPoll, pollEnd: "당일 18:00" }, ...prev]);
    showToast("예약현황을 기준으로 정모를 만들었어요", "green");
    setActiveTab("참석투표");
    return true;
  };
  const render = () => {
    if (activeTab === "홈") return <Home members={members} events={events} votes={votes} payments={payments} onNavigate={navigateTo} onOpenEvent={openEvent} onOpenGuest={openGuestRecruitment} adminMode={currentRoles.some((role) => role !== "회원")} />;
    if (activeTab === "정모상세") return <EventDetail event={events.find((event) => String(event.id) === String(selectedEventId)) || events[0]} members={members} votes={votes} attendance={attendance} onNavigate={navigateTo} onBack={() => setActiveTab("홈")} initialTab={eventDetailTab} canManage={currentRoles.some((role) => role !== "회원")} />;
    if (activeTab === "대회") return <TournamentComingSoon />;
    if (activeTab === "가입링크") return <InviteLink />;
    if (activeTab === "예약현황") return <ReservationStatus onCreateEvent={createEventFromReservation} />;
    if (activeTab === "참석투표") return <PollView members={members} events={events} votes={votes} setVotes={setVotes} payments={payments} setPayments={setPayments} attendance={attendance} setAttendance={setAttendance} />;
    if (activeTab === "게스트모집") return <GuestRecruitment events={events} eventId={selectedGuestEventId} votes={votes} setVotes={setVotes} payments={payments} setPayments={setPayments} members={members} adminMode={currentRoles.some((role) => role !== "회원")} onNavigate={navigateTo} />;
    if (activeTab === "일정등록") return <ScheduleView events={events} setEvents={setEvents} votes={votes} />;
    if (activeTab === "참석관리") return <AttendanceManage members={members} events={events} votes={votes} attendance={attendance} setAttendance={setAttendance} />;
    if (activeTab === "현장모드" || activeTab === "자동대진") return <LiveCourt members={members} events={events} votes={votes} attendance={attendance} />;
    if (activeTab === "회비관리") return <FeeManage members={members} payments={payments} events={events} />;
    if (activeTab === "정산관리") return <Settlement payments={payments} setPayments={setPayments} />;
    if (activeTab === "카톡공유") return <KakaoShare events={events} payments={payments} />;
    if (activeTab === "회원") return <Members members={members} setMembers={setMembers} canCopyInviteLink={visibleTabs.some((tab) => tab.name === "가입링크")} onAddMember={() => setActiveTab("가입신청")} />;
    if (activeTab === "가입신청") return <JoinRequests members={members} setMembers={setMembers} />;
    if (activeTab === "탈퇴관리") return <LeaveManage members={members} setMembers={setMembers} />;
    if (activeTab === "통계") return <StatsView members={members} events={events} payments={payments} votes={votes} />;
    if (activeTab === "문의/요청") return <Support />;
    if (activeTab === "사용가이드") return <Guide />;
    if (activeTab === "DB설계") return <DatabaseDesign />;
    if (activeTab === "Supabase연결") return <SupabaseConnect />;
    if (activeTab === "더보기") return <MoreMenu visibleTabs={visibleTabs} setActiveTab={setActiveTab} currentRoles={currentRoles} handleRoleSelect={handleRoleSelect} onBackup={exportLocalPrototype} onRestore={importLocalPrototype} onReset={reset} />;
    return <Home members={members} events={events} votes={votes} payments={payments} onNavigate={navigateTo} onOpenEvent={openEvent} onOpenGuest={openGuestRecruitment} adminMode={currentRoles.some((role) => role !== "회원")} />;
  };

  return (
    <div className="flex h-[100dvh] min-h-[100dvh] flex-col overflow-hidden bg-baeruri-background text-baeruri-text min-[1200px]:block min-[1200px]:h-auto min-[1200px]:overflow-visible">
      <a href="#main-content" className="skip-link">본문으로 건너뛰기</a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 border-r border-baeruri-border bg-white px-5 py-6 min-[1200px]:flex min-[1200px]:flex-col">
        <button type="button" onClick={() => navigateTo("홈")} className="flex min-h-12 items-center rounded-2xl px-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">
          <BrandLogo size="desktop" />
        </button>
        <nav aria-label="PC 운영 메뉴" className="mt-8 space-y-1">
          {desktopNavigation.map((item) => {
            const selected = isHubActive(item, activeTab);
            return (
              <button key={item.label} type="button" onClick={() => navigateTo(item.tab)} aria-current={selected ? "page" : undefined} className={`flex min-h-12 w-full items-center gap-3 rounded-2xl px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink ${selected ? "bg-baeruri-pink-soft text-baeruri-pink" : "text-baeruri-secondary hover:bg-baeruri-background hover:text-baeruri-text"}`}>
                <Icon name={item.icon} size={20} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
        <div className="mt-auto flex items-end gap-2 border-t border-baeruri-border pt-5">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-sm font-semibold text-baeruri-text"><Icon name="shield" size={18} className="text-baeruri-pink" />{currentRoles.join(" · ")}</div>
            <p className="mt-2 break-keep text-xs leading-5 text-baeruri-muted">이번 주도 체육관에서 만나요.</p>
          </div>
          <img src="/brand/baeruri-bear.png" alt="TEAM BAERURI 곰돌이 캐릭터" width="800" height="800" className="h-20 w-20 shrink-0 object-contain" />
        </div>
      </aside>

      <header className="z-30 shrink-0 border-b border-baeruri-border bg-white/95 min-[1200px]:hidden">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <button type="button" onClick={() => navigateTo("홈")} className="flex min-h-12 items-center rounded-2xl pr-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">
            <BrandLogo />
          </button>
          <button type="button" onClick={() => navigateTo("더보기")} aria-label="전체 메뉴 열기" className="flex h-12 w-12 items-center justify-center rounded-2xl text-baeruri-text transition-colors hover:bg-baeruri-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink active:scale-[0.98]">
            <Icon name="menu" />
          </button>
        </div>
      </header>

      <main id="main-content" className="mx-auto min-h-0 w-full max-w-5xl flex-1 overflow-y-auto px-4 py-6 sm:px-6 sm:py-8 min-[1200px]:ml-72 min-[1200px]:w-[calc(100%-18rem)] min-[1200px]:max-w-none min-[1200px]:overflow-visible min-[1200px]:px-10 min-[1200px]:py-8 2xl:px-14">
        {render()}
      </main>

      <nav aria-label="주요 메뉴" className="z-40 shrink-0 border-t border-baeruri-border bg-white/95 pb-[env(safe-area-inset-bottom)] min-[1200px]:hidden">
        <div className={`mx-auto grid max-w-lg gap-1 px-2 py-2 ${bottomNavigation.length === 4 ? "grid-cols-4" : "grid-cols-5"}`}>
          {bottomNavigation.map((item) => {
            const selected = isHubActive(item, activeTab);
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => navigateTo(item.tab)}
                aria-current={selected ? "page" : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink active:scale-[0.98] ${selected ? "bg-baeruri-pink-soft text-baeruri-pink" : "text-baeruri-muted hover:bg-baeruri-background hover:text-baeruri-secondary"}`}
              >
                <Icon name={item.icon} size={21} />
                <span>{item.mobileLabel || item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {pendingRole && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/35 p-4 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="admin-auth-title">
          <div className="w-full max-w-sm rounded-[24px] bg-white p-6 shadow-lg">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-baeruri-pink-soft text-baeruri-pink"><Icon name="shield" /></div>
            <p className="mt-5 text-sm font-semibold text-baeruri-pink">운영진 모드</p>
            <h2 id="admin-auth-title" className="mt-1 text-xl font-bold">운영진 인증</h2>
            <p className="mt-2 text-sm leading-6 text-baeruri-secondary">관리 기능에 접근하려면 비밀번호를 입력해주세요.</p>
            <label className="mt-5 block text-sm font-semibold text-baeruri-text" htmlFor="admin-password">비밀번호</label>
            <input id="admin-password" type="password" value={pwInput} onChange={(e) => { setPwInput(e.target.value); setPwError(false); }} onKeyDown={(e) => e.key === "Enter" && confirmPassword()} autoFocus className="mt-2 min-h-12 w-full rounded-2xl border border-baeruri-border px-4 text-sm outline-none transition focus:border-baeruri-pink focus:ring-2 focus:ring-baeruri-pink-soft" placeholder="비밀번호 입력" aria-invalid={pwError} />
            {pwError && <p className="mt-2 text-sm font-semibold text-rose-600">비밀번호가 맞지 않습니다.</p>}
            <div className="mt-6 grid grid-cols-2 gap-3">
              <button type="button" onClick={cancelPassword} className="min-h-12 rounded-2xl border border-baeruri-border bg-white text-sm font-semibold text-baeruri-secondary">취소</button>
              <button type="button" onClick={confirmPassword} className="min-h-12 rounded-2xl bg-baeruri-pink text-sm font-semibold text-white">확인</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function BrandLogo({ size = "mobile" }) {
  return (
    <span className={`baeruri-logo-crop ${size === "desktop" ? "baeruri-logo-crop-desktop" : ""}`}>
      <img src="/brand/baeruri-logo.png" alt="TEAM BAERURI" width="800" height="800" />
    </span>
  );
}

function getPrimaryEvent(events) {
  const sorted = [...events].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const today = new Date().toISOString().slice(0, 10);
  return sorted.find((event) => event.date >= today) || sorted.at(-1);
}
