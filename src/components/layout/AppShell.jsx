import React, { useState } from "react";
import { BAERURI_STORAGE_KEYS, STORAGE_KEYS } from "../../constants/storage";
import { MEMBER_ROLE, OPERATOR_ROLE, allTabs, hasRoleAccess, isStaffRole, normalizeUserRoles } from "../../constants/roles";
import { getMobileNavigationHubs, getVisibleNavigationHubs, isHubActive } from "../../constants/navigation";
import { useLocalStorageState } from "../../hooks/useLocalStorage";
import { Icon } from "../ui/Icon";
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
import { Support } from "../screens/Support";
import { Guide } from "../screens/Guide";
import { DatabaseDesign } from "../screens/DatabaseDesign";
import { SupabaseConnect } from "../screens/SupabaseConnect";
import { MoreMenu } from "../screens/MoreMenu";
import { TournamentComingSoon } from "../screens/TournamentComingSoon";
import { EventDetail } from "../screens/EventDetail";
import { GuestRecruitment } from "../screens/GuestRecruitment";
import { NotificationCenter } from "../screens/NotificationCenter";
import { NotificationBell, NotificationMutationNotice } from "../ui/NotificationBell";
import { usePendingMembers } from "../../hooks/usePendingMembers";
import { useSupabaseMembers } from "../../hooks/useSupabaseMembers";
import { useSupabaseMeetings } from "../../hooks/useSupabaseMeetings";
import { useMeetingAttendance } from "../../hooks/useMeetingAttendance";
import { MyProfile } from "../screens/MyProfile";
import { BrandLogo } from "../ui/BrandLogo";
import { getPrimaryEvent, mergeAttendanceStatus, mergeAttendanceVotes, mergeAuthenticatedMember } from "../../utils/appShellData";
import { useNotifications } from "../../hooks/useNotifications";
import { useNotificationNavigation } from "../../hooks/useNotificationNavigation";

const initialMembers = [];
const defaultEvents = [];

export function AppShell({ authMember = null, onRefreshAuthMember = null, onSignOut = null }) {
  const [activeTab, setActiveTab] = useState("홈");
  const [eventDetailTab, setEventDetailTab] = useState("참가자");
  const [storedMembers, setMembers] = useLocalStorageState("funcock-members", initialMembers);
  const [storedEvents, setStoredEvents] = useLocalStorageState("funcock-events", defaultEvents);
  const [votes, setVotes] = useLocalStorageState("funcock-votes", {});
  const [payments, setPayments] = useLocalStorageState("funcock-payments", []);
  const [attendance, setAttendance] = useLocalStorageState("funcock-attendance", {});
  const [archivedEventIds, setArchivedEventIds] = useLocalStorageState(BAERURI_STORAGE_KEYS.archivedEventIds, []);
  const [legacyRoles, setCurrentRoles] = useState(["회원"]);
  const currentRoles = normalizeUserRoles(authMember?.role || legacyRoles);
  const [adminPassword] = useLocalStorageState("funcock-admin-password", "fc2026");
  const [pendingRole, setPendingRole] = useState(null);
  const [pendingTab, setPendingTab] = useState("홈");
  const [pwInput, setPwInput] = useState("");
  const [pwError, setPwError] = useState(false);
  const handleRoleSelect = (value, targetTab = "홈") => {
    if (value === MEMBER_ROLE) { setCurrentRoles([MEMBER_ROLE]); setActiveTab("홈"); return; }
    setPendingRole(value); setPendingTab(targetTab); setPwInput(""); setPwError(false);
  };
  const confirmPassword = () => {
    if (pwInput === adminPassword) { setCurrentRoles(normalizeUserRoles([pendingRole])); setActiveTab(pendingTab); setPendingRole(null); setPendingTab("홈"); setPwInput(""); }
    else setPwError(true);
  };
  const cancelPassword = () => { setPendingRole(null); setPendingTab("홈"); setPwInput(""); setPwError(false); };
  const isStaff = isStaffRole(currentRoles);
  const notificationNavigation = useNotificationNavigation({ isStaff, setActiveTab });
  const { selectedEventId, selectedGuestEventId, selectedGuestApplicationId, selectedCourtMatchId, selectedBillingMonth } = notificationNavigation;
  const memberDirectory = useSupabaseMembers({ enabled: Boolean(authMember), currentAuthUserId: authMember?.authUserId, managementMode: isStaff, onCurrentMemberRefresh: onRefreshAuthMember }); const memberSource = authMember && !memberDirectory.errorMessage ? memberDirectory.members : storedMembers;
  const membersViewSource = authMember ? (memberDirectory.errorMessage ? "fallback" : "supabase") : "legacy";
  const members = mergeAuthenticatedMember(memberSource, authMember, membersViewSource === "supabase");
  const meetingDirectory = useSupabaseMeetings({ enabled: Boolean(authMember) });
  const meetingSource = authMember ? (meetingDirectory.errorMessage ? "fallback" : "supabase") : "legacy";
  const events = meetingSource === "supabase" ? meetingDirectory.events : storedEvents;
  const visibleTabs = allTabs.filter((tab) => hasRoleAccess(tab.roles, currentRoles));
  const archivedIdSet = new Set(archivedEventIds.map(String));
  const visibleEvents = meetingSource === "supabase" ? events : events.filter((event) => !archivedIdSet.has(String(event.id)));
  const attendanceDirectory = useMeetingAttendance({ enabled: Boolean(authMember && meetingSource === "supabase"), events: visibleEvents });
  const effectiveVotes = mergeAttendanceVotes(votes, attendanceDirectory.voteMap);
  const effectiveAttendance = mergeAttendanceStatus(attendance, attendanceDirectory.onsiteMap);
  const viewerMemberId = authMember?.id ?? members.find((member) => member?.isCurrentUser === true)?.id ?? null;
  const notificationDirectory = useNotifications({ enabled: Boolean(authMember), recipientMemberId: viewerMemberId });
  const isMemberMode = !isStaff;
  const canReviewJoinRequests = isStaff;
  const pendingMembers = usePendingMembers(Boolean(authMember && canReviewJoinRequests));
  const refreshMembershipData = async () => Promise.all([pendingMembers.refresh(), memberDirectory.refresh()]);
  const refreshOwnProfile = async () => Promise.all([onRefreshAuthMember?.(), memberDirectory.refresh()]);
  const desktopNavigation = getVisibleNavigationHubs(currentRoles, "desktop");
  const bottomNavigation = getMobileNavigationHubs(currentRoles);
  const navigateTo = (tabName) => {
    notificationNavigation.clearContextForRoute(tabName);
    if (tabName === "현장모드" && isMemberMode) {
      const event = getPrimaryEvent(visibleEvents);
      if (!event) { setActiveTab("참석투표"); return; }
      notificationNavigation.selectEvent(event.id);
      setEventDetailTab("참가자");
      setActiveTab("정모상세");
      return;
    }
    const tab = allTabs.find((item) => item.name === tabName);
    if (!tab || hasRoleAccess(tab.roles, currentRoles)) { setActiveTab(tabName); return; }
    handleRoleSelect(OPERATOR_ROLE, tabName);
  };
  const openEvent = (eventId, tab = "참가자") => { notificationNavigation.selectEvent(eventId); setEventDetailTab(tab); setActiveTab("정모상세"); };
  const archiveEvent = (eventId) => setArchivedEventIds((current) => current.some((id) => String(id) === String(eventId)) ? current : [...current, eventId]);
  const createMeetingEvent = async (event) => {
    if (meetingSource === "supabase") return meetingDirectory.createMeeting(event);
    if (meetingSource === "fallback") throw new Error("MEETING_SOURCE_UNAVAILABLE");
    const created = { ...event, id: Date.now() };
    setStoredEvents((current) => [created, ...current]);
    return created;
  };
  const updateMeetingEvent = async (meetingId, event) => {
    if (meetingSource === "supabase") return meetingDirectory.updateMeeting(meetingId, event);
    if (meetingSource === "fallback") throw new Error("MEETING_SOURCE_UNAVAILABLE");
    setStoredEvents((current) => current.map((item) => String(item.id) === String(meetingId) ? { ...item, ...event } : item));
    return event;
  };
  const deleteMeetingEvent = async (meetingId) => {
    if (meetingSource === "supabase") return meetingDirectory.deleteMeeting(meetingId);
    if (meetingSource === "fallback") throw new Error("MEETING_SOURCE_UNAVAILABLE");
    archiveEvent(meetingId);
    return meetingId;
  };
  const reset = () => { if (!window.confirm("테스트 데이터를 초기화할까요?")) return; STORAGE_KEYS.forEach((key) => localStorage.removeItem(key)); window.location.reload(); };
  const render = () => {
    const requestedTab = allTabs.find((tab) => tab.name === activeTab);
    if (requestedTab && !hasRoleAccess(requestedTab.roles, currentRoles)) {
      return <Home members={members} events={visibleEvents} eventsLoading={meetingDirectory.loading} eventsErrorMessage={meetingDirectory.errorMessage} votes={effectiveVotes} attendance={effectiveAttendance} attendanceTypes={attendanceDirectory.attendanceTypes} payments={payments} onNavigate={navigateTo} onOpenEvent={openEvent} onOpenGuest={notificationNavigation.openGuestRecruitment} adminMode={!isMemberMode} viewerMemberId={viewerMemberId} currentMember={authMember} visibleTabs={visibleTabs} />;
    }
    if (activeTab === "홈") return <Home members={members} events={visibleEvents} eventsLoading={meetingDirectory.loading} eventsErrorMessage={meetingDirectory.errorMessage} votes={effectiveVotes} attendance={effectiveAttendance} attendanceTypes={attendanceDirectory.attendanceTypes} payments={payments} onNavigate={navigateTo} onOpenEvent={openEvent} onOpenGuest={notificationNavigation.openGuestRecruitment} adminMode={!isMemberMode} viewerMemberId={viewerMemberId} currentMember={authMember} visibleTabs={visibleTabs} />;
    if (activeTab === "내정보") return <MyProfile member={authMember} onSaved={refreshOwnProfile} onBack={() => setActiveTab("더보기")} />;
    if (activeTab === "알림센터") return <NotificationCenter directory={notificationDirectory} isStaff={isStaff} onNavigate={notificationNavigation.openNotificationTarget} />;
    if (activeTab === "팀원") return <Members members={members} setMembers={setMembers} source={membersViewSource} loading={memberDirectory.loading} errorMessage={memberDirectory.errorMessage} onRefresh={authMember ? memberDirectory.refresh : null} directoryMode />;
    if (activeTab === "정모상세") return <EventDetail event={visibleEvents.find((event) => String(event.id) === String(selectedEventId)) || visibleEvents[0]} members={members} votes={effectiveVotes} attendance={effectiveAttendance} onNavigate={navigateTo} onBack={() => setActiveTab("홈")} initialTab={eventDetailTab} canManage={currentRoles.some((role) => role !== "회원")} viewerMemberId={viewerMemberId} currentMember={authMember} />;
    if (activeTab === "대회") return <TournamentComingSoon />;
    if (activeTab === "가입링크") return <InviteLink />;
    if (activeTab === "예약현황" || activeTab === "일정등록") return <ScheduleView events={visibleEvents} votes={votes} source={meetingSource} loading={meetingDirectory.loading} saving={meetingDirectory.saving} errorMessage={meetingDirectory.errorMessage} mutationErrorMessage={meetingDirectory.mutationErrorMessage} onRefresh={authMember ? meetingDirectory.refresh : null} onCreateEvent={createMeetingEvent} onUpdateEvent={updateMeetingEvent} onDeleteEvent={deleteMeetingEvent} />;
    if (activeTab === "참석투표") return <PollView members={members} events={visibleEvents} votes={effectiveVotes} setVotes={setVotes} payments={payments} setPayments={setPayments} attendance={effectiveAttendance} setAttendance={setAttendance} attendanceTypes={attendanceDirectory.attendanceTypes} viewerMemberId={viewerMemberId} currentMember={authMember} onSubmitAttendance={authMember && meetingSource === "supabase" ? attendanceDirectory.submit : null} attendanceSaving={attendanceDirectory.saving} attendanceErrorMessage={attendanceDirectory.errorMessage} />;
    if (activeTab === "게스트모집") return <GuestRecruitment events={visibleEvents} eventId={selectedGuestEventId} selectedGuestApplicationId={selectedGuestApplicationId} votes={effectiveVotes} setVotes={setVotes} payments={payments} setPayments={setPayments} members={members} currentMember={authMember} viewerMemberId={viewerMemberId} adminMode={currentRoles.some((role) => role !== "회원")} onNavigate={navigateTo} onGuestApplicationsChanged={attendanceDirectory.refresh} />;
    if (activeTab === "참석관리") return <AttendanceManage members={members} events={visibleEvents} votes={effectiveVotes} setVotes={setVotes} attendance={effectiveAttendance} setAttendance={setAttendance} absenceReasons={attendanceDirectory.absenceReasons} attendanceTypes={attendanceDirectory.attendanceTypes} onManageAttendance={authMember && meetingSource === "supabase" ? attendanceDirectory.manage : null} attendanceSaving={attendanceDirectory.saving} />;
    if (activeTab === "현장모드" || activeTab === "자동대진") return <LiveCourt key={`live-${selectedEventId || "default"}-${selectedCourtMatchId || "none"}`} eventId={selectedEventId} courtMatchId={selectedCourtMatchId} members={members} events={visibleEvents} votes={effectiveVotes} attendance={effectiveAttendance} currentMember={authMember} canManage={currentRoles.some((role) => role !== "회원")} onNavigate={navigateTo} />;
    if (activeTab === "회비관리") return <FeeManage key={`fee-${selectedBillingMonth || "default"}`} initialBillingMonth={selectedBillingMonth} members={members} payments={payments} events={events} currentMember={authMember} canManage={currentRoles.some((role) => role !== "회원")} />;
    if (activeTab === "정산관리") return authMember ? <FeeManage members={members} payments={payments} events={events} currentMember={authMember} canManage={currentRoles.some((role) => role !== "회원")} /> : <Settlement payments={payments} setPayments={setPayments} />;
    if (activeTab === "카톡공유") return <KakaoShare events={visibleEvents} payments={payments} />;
    if (activeTab === "회원") return <Members members={members} setMembers={setMembers} canCopyInviteLink={visibleTabs.some((tab) => tab.name === "가입링크")} onAddMember={() => setActiveTab("가입신청")} source={membersViewSource} loading={memberDirectory.loading} errorMessage={memberDirectory.errorMessage} mutationErrorMessage={memberDirectory.mutationErrorMessage} savingMemberIds={memberDirectory.savingMemberIds} savingRoleMemberIds={memberDirectory.savingRoleMemberIds} transferringLeaderMemberIds={memberDirectory.transferringLeaderMemberIds} currentMemberId={authMember?.id} onRefresh={authMember && isStaff ? memberDirectory.refresh : null} onUpdateMemberType={authMember && isStaff ? memberDirectory.updateMemberType : null} canManageRoles={Boolean(authMember && isStaff)} onUpdateMemberRole={authMember && isStaff ? memberDirectory.updateMemberRole : null} onTransferClubLeader={authMember && isStaff ? memberDirectory.transferClubLeader : null} />;
    if (activeTab === "가입신청") return <JoinRequests members={members} setMembers={setMembers} supabaseRequests={authMember ? pendingMembers.requests : null} supabaseLoading={pendingMembers.loading} supabaseError={pendingMembers.errorMessage} onSupabaseRefresh={refreshMembershipData} />;
    if (activeTab === "탈퇴관리") return <LeaveManage members={members} setMembers={setMembers} />;
    if (activeTab === "통계") return <StatsView members={members} events={events} payments={payments} votes={votes} />;
    if (activeTab === "문의/요청") return <Support />;
    if (activeTab === "사용가이드") return <Guide />;
    if (activeTab === "DB설계") return <DatabaseDesign />;
    if (activeTab === "Supabase연결") return <SupabaseConnect />;
    if (activeTab === "더보기") return <MoreMenu visibleTabs={visibleTabs} onNavigate={navigateTo} currentRoles={currentRoles} handleRoleSelect={handleRoleSelect} onBackup={exportLocalPrototype} onRestore={importLocalPrototype} onReset={reset} authenticated={Boolean(authMember)} currentMember={authMember} onSignOut={onSignOut} pendingJoinCount={authMember ? pendingMembers.requests.length : undefined} />;
    return <Home members={members} events={visibleEvents} eventsLoading={meetingDirectory.loading} eventsErrorMessage={meetingDirectory.errorMessage} votes={effectiveVotes} attendance={effectiveAttendance} attendanceTypes={attendanceDirectory.attendanceTypes} payments={payments} onNavigate={navigateTo} onOpenEvent={openEvent} onOpenGuest={notificationNavigation.openGuestRecruitment} adminMode={!isMemberMode} viewerMemberId={viewerMemberId} currentMember={authMember} visibleTabs={visibleTabs} />;
  };

  return (
    <div className="flex h-[100dvh] min-h-[100dvh] flex-col overflow-hidden bg-baeruri-background text-baeruri-text min-[1200px]:block min-[1200px]:h-auto min-[1200px]:overflow-visible">
      <a href="#main-content" className="skip-link">본문으로 건너뛰기</a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 border-r border-baeruri-border bg-white px-5 py-6 min-[1200px]:flex min-[1200px]:flex-col">
        <div className="flex items-center justify-between gap-2">
          <button type="button" onClick={() => navigateTo("홈")} className="flex min-h-12 min-w-0 items-center rounded-2xl px-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">
            <BrandLogo size="desktop" />
          </button>
          {authMember ? <NotificationBell active={activeTab === "알림센터"} unreadCount={notificationDirectory.unreadCount} onClick={() => setActiveTab("알림센터")} /> : null}
        </div>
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
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          <button type="button" onClick={() => navigateTo("홈")} className="flex min-h-12 items-center rounded-2xl pr-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">
            <BrandLogo />
          </button>
          <div className="flex items-center gap-1">
            {authMember ? <NotificationBell active={activeTab === "알림센터"} unreadCount={notificationDirectory.unreadCount} onClick={() => setActiveTab("알림센터")} /> : null}
            {authMember ? <button type="button" onClick={() => navigateTo("내정보")} aria-label="내 프로필 설정" className="flex h-12 w-12 items-center justify-center rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">{authMember.profileImage ? <img src={authMember.profileImage} alt="" width="40" height="40" className="h-10 w-10 rounded-2xl object-cover" /> : <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-baeruri-pink-soft text-sm font-bold text-baeruri-pink">{String(authMember.name || "배").slice(0, 1)}</span>}</button> : null}
          {!isMemberMode && (
            <button type="button" onClick={() => navigateTo("더보기")} aria-label="전체 메뉴 열기" className="flex h-12 w-12 items-center justify-center rounded-2xl text-baeruri-text transition-colors hover:bg-baeruri-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink active:scale-[0.98]">
              <Icon name="menu" />
            </button>
          )}
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto min-h-0 w-full max-w-5xl flex-1 overflow-y-auto px-4 py-6 sm:px-6 sm:py-8 min-[1200px]:ml-72 min-[1200px]:w-[calc(100%-18rem)] min-[1200px]:max-w-none min-[1200px]:overflow-visible min-[1200px]:px-10 min-[1200px]:py-8 2xl:px-14">
        {render()}
      </main>

      {activeTab !== "알림센터" ? <NotificationMutationNotice message={notificationDirectory.mutationErrorMessage} onOpen={() => setActiveTab("알림센터")} /> : null}

      <nav aria-label="주요 메뉴" className="z-40 shrink-0 border-t border-baeruri-border bg-white/95 pb-[env(safe-area-inset-bottom)] min-[1200px]:hidden">
        <div className={`mx-auto grid max-w-lg gap-1 px-2 py-2 ${bottomNavigation.length === 4 ? "grid-cols-4" : "grid-cols-5"}`}>
          {bottomNavigation.map((item) => {
            const gameHubActive = bottomNavigation.some((hub) => hub.id === "game" && isHubActive(hub, activeTab));
            const selected = (item.id !== "meeting" || !gameHubActive) && isHubActive(item, activeTab)
              || (item.id === "all-menu" && activeTab !== "알림센터" && !bottomNavigation.some((hub) => hub.id !== "all-menu" && isHubActive(hub, activeTab)));
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => navigateTo(item.tab)}
                aria-current={selected ? "page" : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink active:scale-[0.98] ${selected ? "bg-baeruri-pink-soft text-baeruri-pink" : "text-baeruri-muted hover:bg-baeruri-background hover:text-baeruri-secondary"}`}
              >
                <Icon name={item.icon} size={21} />
                <span className="whitespace-nowrap">{item.mobileLabel || item.label}</span>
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
