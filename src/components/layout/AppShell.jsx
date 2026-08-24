import React, { useEffect, useRef, useState } from "react";
import { BAERURI_STORAGE_KEYS, STORAGE_KEYS } from "../../constants/storage";
import { MEMBER_ROLE, OPERATOR_ROLE, allTabs, hasRoleAccess, isStaffRole, normalizeUserRoles } from "../../constants/roles";
import { getMobileNavigationHubs, getVisibleNavigationHubs, isHubActive } from "../../constants/navigation";
import { useLocalStorageState } from "../../hooks/useLocalStorage";
import { Icon } from "../ui/Icon";
import { exportLocalPrototype, importLocalPrototype } from "../../utils/backup";
import { AppAdminAuthDialog } from "./AppAdminAuthDialog";
import { AppScreenRouter } from "./AppScreenRouter";
import { NotificationBell, NotificationMutationNotice } from "../ui/NotificationBell";
import { usePendingMembers } from "../../hooks/usePendingMembers";
import { useSupabaseMembers } from "../../hooks/useSupabaseMembers";
import { useSupabaseMeetings } from "../../hooks/useSupabaseMeetings";
import { useMeetingAttendance } from "../../hooks/useMeetingAttendance";
import { BrandLogo } from "../ui/BrandLogo";
import { getPrimaryEvent, mergeAttendanceStatus, mergeAttendanceVotes, mergeAuthenticatedMember } from "../../utils/appShellData";
import { useNotifications } from "../../hooks/useNotifications";
import { useNotificationNavigation } from "../../hooks/useNotificationNavigation";
import { useAnnouncements } from "../../hooks/useAnnouncements";

const initialMembers = [];
const defaultEvents = [];

export function AppShell({ authMember = null, onRefreshAuthMember = null, onSignOut = null }) {
  const [activeTab, setActiveTab] = useState("홈");
  const [eventDetailTab, setEventDetailTab] = useState("참가자");
  const [announcementCreateRequested, setAnnouncementCreateRequested] = useState(false);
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
  useEffect(() => {
    document.documentElement.classList.add("baeruri-app-shell-active");
    document.body.classList.add("baeruri-app-shell-active");
    return () => {
      document.documentElement.classList.remove("baeruri-app-shell-active");
      document.body.classList.remove("baeruri-app-shell-active");
    };
  }, []);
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
  const memberDirectory = useSupabaseMembers({ enabled: Boolean(authMember), currentAuthUserId: authMember?.authUserId, managementMode: isStaff, onCurrentMemberRefresh: onRefreshAuthMember }); const memberSource = authMember && !memberDirectory.errorMessage ? memberDirectory.members : storedMembers;
  const membersViewSource = authMember ? (memberDirectory.errorMessage ? "fallback" : "supabase") : "legacy";
  const members = mergeAuthenticatedMember(memberSource, authMember, membersViewSource === "supabase");
  const meetingDirectory = useSupabaseMeetings({ enabled: Boolean(authMember), includeCancelled: isStaff });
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
  const handledPushNotificationId = useRef("");
  const announcementDirectory = useAnnouncements({ enabled: Boolean(authMember), isStaff });
  const isMemberMode = !isStaff;
  const pendingMembers = usePendingMembers(Boolean(authMember && isStaff));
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
  const openAnnouncementCreate = () => {
    if (!isStaff) return;
    setAnnouncementCreateRequested(true);
    notificationNavigation.openAnnouncement(null);
    setActiveTab("공지사항");
  };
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
  const updateMeetingCourtCount = async (meetingId, courtCount) => {
    if (meetingSource === "supabase") return meetingDirectory.updateCourtCount(meetingId, courtCount);
    if (meetingSource === "fallback") throw new Error("MEETING_SOURCE_UNAVAILABLE");
    setStoredEvents((current) => current.map((item) => String(item.id) === String(meetingId) ? { ...item, courtCount } : item));
    return courtCount;
  };
  const updateMeetingType = async (meetingId, meetingType) => {
    if (meetingSource === "supabase") return meetingDirectory.updateMeetingType(meetingId, meetingType);
    if (meetingSource === "fallback") throw new Error("MEETING_SOURCE_UNAVAILABLE");
    setStoredEvents((current) => current.map((item) => String(item.id) === String(meetingId) ? { ...item, meetingType, matchType: meetingType === "mixed" ? "혼복데이" : "여복" } : item));
    return meetingType;
  };
  const deleteMeetingEvent = async (meetingId) => {
    if (meetingSource === "supabase") return meetingDirectory.deleteMeeting(meetingId);
    if (meetingSource === "fallback") throw new Error("MEETING_SOURCE_UNAVAILABLE");
    archiveEvent(meetingId);
    return meetingId;
  };
  const restoreMeetingEvent = async (meetingId) => {
    if (meetingSource === "supabase") return meetingDirectory.restoreMeeting(meetingId);
    if (meetingSource === "fallback") throw new Error("MEETING_SOURCE_UNAVAILABLE");
    setArchivedEventIds((current) => current.filter((id) => String(id) !== String(meetingId)));
    return meetingId;
  };
  useEffect(() => {
    if (!authMember || notificationDirectory.loading) return;
    const notificationId = new URLSearchParams(window.location.search).get("pushNotificationId") || "";
    if (!notificationId || handledPushNotificationId.current === notificationId) return;
    handledPushNotificationId.current = notificationId;
    const openPushTarget = async () => {
      let notification = notificationDirectory.notifications.find(({ id }) => id === notificationId) || null;
      if (!notification) {
        const refreshed = await notificationDirectory.refresh();
        notification = refreshed.find(({ id }) => id === notificationId) || null;
      }
      if (notification) {
        try {
          await notificationDirectory.markAsRead(notification.id);
        } catch {
          notificationNavigation.openNotificationTarget(notification);
          clearPushNotificationParam();
          return;
        }
        notificationNavigation.openNotificationTarget(notification);
      } else {
        setActiveTab("알림센터");
      }
      clearPushNotificationParam();
    };
    void openPushTarget();
  }, [authMember, notificationDirectory.loading]);
  const reset = () => { if (!window.confirm("테스트 데이터를 초기화할까요?")) return; STORAGE_KEYS.forEach((key) => localStorage.removeItem(key)); window.location.reload(); };
  const screen = { activeTab, eventDetailTab };
  const viewer = { authMember, canManage: currentRoles.some((role) => role !== "회원"), currentRoles, isMemberMode, isStaff, viewerMemberId };
  const directories = {
    announcements: announcementDirectory,
    attendance: attendanceDirectory,
    meetings: meetingDirectory,
    members: memberDirectory,
    notifications: notificationDirectory,
    pendingMembers,
  };
  const data = {
    effectiveAttendance,
    effectiveVotes,
    events,
    meetingSource,
    cancelledEvents: meetingSource === "supabase" && isStaff ? meetingDirectory.cancelledEvents : [],
    members,
    membersViewSource,
    payments,
    visibleEvents,
    visibleTabs,
    votes,
  };
  const meetingActions = { create: createMeetingEvent, delete: deleteMeetingEvent, restore: restoreMeetingEvent, update: updateMeetingEvent, updateCourtCount: updateMeetingCourtCount, updateType: updateMeetingType };
  const localActions = {
    exportLocalPrototype,
    handleRoleSelect,
    importLocalPrototype,
    onSignOut,
    refreshMembershipData,
    refreshOwnProfile,
    reset,
    setAttendance,
    setMembers,
    setPayments,
    setVotes,
  };
  const navigation = {
    announcementCreateRequested,
    clearAnnouncementCreateRequest: () => setAnnouncementCreateRequested(false),
    navigateTo,
    notification: notificationNavigation,
    openAnnouncementCreate,
    openEvent,
    setActiveTab,
  };

  return (
    <div className="fixed inset-0 flex h-[100dvh] min-h-[100dvh] w-full flex-col overflow-hidden bg-baeruri-background text-baeruri-text min-[1200px]:static min-[1200px]:block min-[1200px]:h-auto min-[1200px]:overflow-visible">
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

      <header className="baeruri-mobile-header z-30 shrink-0 border-b border-baeruri-border bg-white/95 min-[1200px]:hidden">
        <div className="baeruri-mobile-header-row mx-auto flex h-14 max-w-5xl items-center justify-between">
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

      <main id="main-content" className="mx-auto min-h-0 w-full max-w-5xl flex-1 overflow-y-auto overscroll-y-contain px-4 py-6 sm:px-6 sm:py-8 min-[1200px]:ml-72 min-[1200px]:w-[calc(100%-18rem)] min-[1200px]:max-w-none min-[1200px]:overflow-visible min-[1200px]:overscroll-y-auto min-[1200px]:px-10 min-[1200px]:py-8 2xl:px-14">
        <AppScreenRouter screen={screen} viewer={viewer} directories={directories} data={data} meetingActions={meetingActions} localActions={localActions} navigation={navigation} />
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

      <AppAdminAuthDialog
        pendingRole={pendingRole}
        password={pwInput}
        hasError={pwError}
        onPasswordChange={(value) => { setPwInput(value); setPwError(false); }}
        onCancel={cancelPassword}
        onConfirm={confirmPassword}
      />
    </div>
  );
}

function clearPushNotificationParam() {
  const url = new URL(window.location.href);
  url.searchParams.delete("pushNotificationId");
  window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
}
