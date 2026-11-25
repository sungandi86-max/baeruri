import React, { useEffect, useRef, useState } from "react";
import { BAERURI_STORAGE_KEYS, STORAGE_KEYS } from "../../constants/storage";
import { MEMBER_ROLE, OPERATOR_ROLE, allTabs, hasRoleAccess, isStaffRole, normalizeUserRoles } from "../../constants/roles";
import { getMobileNavigationHubs, getVisibleNavigationHubs } from "../../constants/navigation";
import { useLocalStorageState } from "../../hooks/useLocalStorage";
import { exportLocalPrototype, importLocalPrototype } from "../../utils/backup";
import { AppAdminAuthDialog } from "./AppAdminAuthDialog";
import { AppScreenRouter } from "./AppScreenRouter";
import { CopyrightFooter } from "./CopyrightFooter";
import { BottomNavigation, DesktopSidebar, MobileHeader } from "./AppShellNavigation";
import { NotificationMutationNotice } from "../ui/NotificationBell";
import { usePendingMembers } from "../../hooks/usePendingMembers";
import { useSupabaseMembers } from "../../hooks/useSupabaseMembers";
import { useSupabaseMeetings } from "../../hooks/useSupabaseMeetings";
import { useMeetingAttendance } from "../../hooks/useMeetingAttendance";
import { getPrimaryEvent, mergeAttendanceStatus, mergeAttendanceVotes, mergeAuthenticatedMember } from "../../utils/appShellData";
import { useNotifications } from "../../hooks/useNotifications";
import { useNotificationNavigation } from "../../hooks/useNotificationNavigation";
import { useAnnouncements } from "../../hooks/useAnnouncements";
import { QA_PREVIEW_MODE } from "../../constants/qaPreview";
import { QaPreviewBanner } from "../ui/QaPreviewSwitcher";
import { useQaPreview } from "../../hooks/useQaPreview";
import { resolveOperatorMeetingId } from "../../utils/operatorMeetingSelection";

const APP_HISTORY_STATE_KEY = "baeruriAppScreen";
const OPERATOR_MEETING_SESSION_KEY = "baeruri-operator-meeting-id";
const LAST_ACTIVE_TAB_SESSION_KEY = "baeruri-last-active-tab";
const FIELD_REFRESH_TIME_SESSION_KEY = "baeruri-last-field-refresh";

function getInitialActiveTab() {
  try {
    const saved = window.history.state?.[APP_HISTORY_STATE_KEY]?.activeTab || window.sessionStorage.getItem(LAST_ACTIVE_TAB_SESSION_KEY);
    return typeof saved === "string" && allTabs.some((tab) => tab.name === saved) ? saved : "홈";
  } catch {
    return "홈";
  }
}

function getInitialOperatorMeetingId() {
  const params = new URLSearchParams(window.location.search);
  return params.get("meetingId") || params.get("eventId") || window.history.state?.[APP_HISTORY_STATE_KEY]?.selectedEventId || window.sessionStorage.getItem(OPERATOR_MEETING_SESSION_KEY) || "";
}

export function AppShell({ authMember = null, onRefreshAuthMember = null, onSignOut = null }) {
  const [activeTab, setActiveTab] = useState(getInitialActiveTab);
  const [eventDetailTab, setEventDetailTab] = useState("참가자");
  const [lastFieldRefresh, setLastFieldRefresh] = useState(() => {
    try { return window.sessionStorage.getItem(FIELD_REFRESH_TIME_SESSION_KEY) || ""; } catch { return ""; }
  });
  const [selectedEventId, setSelectedEventId] = useState(getInitialOperatorMeetingId);
  const [selectedChatRoom, setSelectedChatRoom] = useState(null);
  const [announcementCreateRequested, setAnnouncementCreateRequested] = useState(false);
  const [storedMembers, setMembers] = useLocalStorageState("funcock-members", []);
  const [storedEvents, setStoredEvents] = useLocalStorageState("funcock-events", []);
  const [votes, setVotes] = useLocalStorageState("funcock-votes", {});
  const [payments, setPayments] = useLocalStorageState("funcock-payments", []);
  const [attendance, setAttendance] = useLocalStorageState("funcock-attendance", {});
  const [archivedEventIds, setArchivedEventIds] = useLocalStorageState(BAERURI_STORAGE_KEYS.archivedEventIds, []);
  const [legacyRoles, setCurrentRoles] = useState(["회원"]);
  const qa = useQaPreview({ authMember, legacyRoles, onSignOut, setActiveTab });
  const { actualRoles, actualIsStaff, actualPermissions, mode: qaPreviewMode, surface: qaPreviewSurface, preview: qaPreview } = qa;
  const currentRoles = qaPreview.roles;
  const [adminPassword] = useLocalStorageState("funcock-admin-password", "fc2026");
  const [pendingRole, setPendingRole] = useState(null);
  const [pendingTab, setPendingTab] = useState("홈");
  const [pwInput, setPwInput] = useState("");
  const [pwError, setPwError] = useState(false);
  const mainScrollRef = useRef(null);
  const chatHistoryEntryRef = useRef(false);
  const commitActiveTab = (tabName) => {
    if (activeTab === tabName) return;
    window.history.pushState({ ...window.history.state, [APP_HISTORY_STATE_KEY]: { activeTab: tabName, selectedEventId } }, "", window.location.href);
    setActiveTab(tabName);
  };
  useEffect(() => {
    window.history.replaceState({ ...window.history.state, [APP_HISTORY_STATE_KEY]: { activeTab, selectedEventId } }, "", window.location.href);
    try { window.sessionStorage.setItem(LAST_ACTIVE_TAB_SESSION_KEY, activeTab); } catch { /* Session storage may be disabled. */ }
  }, [activeTab, selectedEventId]);
  useEffect(() => {
    const handlePopState = (event) => {
      const restoredTab = event.state?.[APP_HISTORY_STATE_KEY]?.activeTab;
      const restoredEventId = event.state?.[APP_HISTORY_STATE_KEY]?.selectedEventId;
      if (typeof restoredTab !== "string") return;
      setActiveTab(restoredTab);
      if (restoredTab !== "정모채팅") chatHistoryEntryRef.current = false;
      if (restoredEventId) setSelectedEventId(restoredEventId);
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);
  useEffect(() => {
    document.documentElement.classList.add("baeruri-app-shell-active");
    document.body.classList.add("baeruri-app-shell-active");
    return () => {
      document.documentElement.classList.remove("baeruri-app-shell-active");
      document.body.classList.remove("baeruri-app-shell-active");
    };
  }, []);
  useEffect(() => {
    if (mainScrollRef.current) mainScrollRef.current.scrollTop = 0;
  }, [activeTab]);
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
  const permissions = qaPreview.permissions;
  const selectOperatorMeeting = (meetingId) => {
    const nextId = meetingId ? String(meetingId) : "";
    setSelectedEventId(nextId);
    if (nextId) window.sessionStorage.setItem(OPERATOR_MEETING_SESSION_KEY, nextId);
    else window.sessionStorage.removeItem(OPERATOR_MEETING_SESSION_KEY);
    const currentState = window.history.state?.[APP_HISTORY_STATE_KEY] || {};
    window.history.replaceState({ ...window.history.state, [APP_HISTORY_STATE_KEY]: { ...currentState, activeTab, selectedEventId: nextId } }, "", window.location.href);
  };
  const notificationNavigation = useNotificationNavigation({ isStaff, setActiveTab, selectedEventId, onSelectedEventChange: selectOperatorMeeting });
  const memberDirectory = useSupabaseMembers({ enabled: Boolean(authMember), currentAuthUserId: authMember?.authUserId, managementMode: actualIsStaff, onCurrentMemberRefresh: onRefreshAuthMember }); const memberSource = authMember && !memberDirectory.errorMessage ? memberDirectory.members : storedMembers;
  const membersViewSource = authMember ? (memberDirectory.errorMessage ? "fallback" : "supabase") : "legacy";
  const members = mergeAuthenticatedMember(memberSource, authMember, membersViewSource === "supabase");
  const meetingDirectory = useSupabaseMeetings({ enabled: Boolean(authMember), includeCancelled: actualIsStaff });
  const meetingSource = authMember ? (meetingDirectory.errorMessage ? "fallback" : "supabase") : "legacy";
  const events = meetingSource === "supabase" ? meetingDirectory.events : storedEvents;
  const visibleTabs = allTabs.filter((tab) => !tab.hidden && hasRoleAccess(tab.roles, currentRoles));
  const archivedIdSet = new Set(archivedEventIds.map(String));
  const visibleEvents = meetingSource === "supabase" ? events : events.filter((event) => !archivedIdSet.has(String(event.id)));
  useEffect(() => {
    if (!visibleEvents.length) return;
    const resolved = resolveOperatorMeetingId(visibleEvents, selectedEventId);
    if (resolved && String(resolved) !== String(selectedEventId)) selectOperatorMeeting(resolved);
  }, [visibleEvents, selectedEventId]);
  const attendanceDirectory = useMeetingAttendance({ enabled: Boolean(authMember && meetingSource === "supabase"), events: visibleEvents });
  const effectiveVotes = mergeAttendanceVotes(votes, attendanceDirectory.voteMap);
  const effectiveAttendance = mergeAttendanceStatus(attendance, attendanceDirectory.onsiteMap);
  const viewerMemberId = authMember?.id ?? members.find((member) => member?.isCurrentUser === true)?.id ?? null;
  const notificationDirectory = useNotifications({ enabled: Boolean(authMember), recipientMemberId: viewerMemberId });
  const handledPushNotificationId = useRef("");
  const announcementDirectory = useAnnouncements({ enabled: Boolean(authMember), isStaff });
  const isMemberMode = !isStaff;
  const pendingMembers = usePendingMembers(Boolean(authMember && actualIsStaff));
  const refreshMembershipData = async () => Promise.all([pendingMembers.refresh(), memberDirectory.refresh()]);
  const refreshOwnProfile = async () => Promise.all([onRefreshAuthMember?.(), memberDirectory.refresh()]);
  const desktopNavigation = getVisibleNavigationHubs(actualRoles, "desktop", authMember);
  const bottomNavigation = getMobileNavigationHubs(currentRoles, qaPreview.member);
  const changeQaPreviewMode = qa.changeMode;
  const handleSignOut = qa.signOut;
  const navigateTo = (tabName) => {
    if (tabName === "현장모드" && isMemberMode) {
      notificationNavigation.clearContextForRoute(tabName);
      const event = getPrimaryEvent(visibleEvents);
      if (!event) { setActiveTab("참석투표"); return; }
      notificationNavigation.selectEvent(event.id);
      setEventDetailTab("참가자");
      setActiveTab("정모상세");
      return;
    }
    if (tabName === "현장모드") {
      const fieldEventId = notificationNavigation.selectedEventId || getPrimaryEvent(visibleEvents)?.id;
      if (fieldEventId) notificationNavigation.selectEvent(fieldEventId);
      commitActiveTab(tabName);
      return;
    }
    notificationNavigation.clearContextForRoute(tabName);
    const tab = allTabs.find((item) => item.name === tabName);
    if (!tab || hasRoleAccess(tab.roles, currentRoles)) { commitActiveTab(tabName); return; }
    handleRoleSelect(OPERATOR_ROLE, tabName);
  };
  const openEvent = (eventId, tab = "참가자") => { notificationNavigation.selectEvent(eventId); setEventDetailTab(tab); setActiveTab("정모상세"); };
  const openChat = (roomOrEventId) => {
    const meetingId = typeof roomOrEventId === "object" ? roomOrEventId?.meeting_id || roomOrEventId?.id : roomOrEventId;
    if (!meetingId) return;
    setSelectedChatRoom(typeof roomOrEventId === "object" ? roomOrEventId : null);
    notificationNavigation.selectEvent(meetingId);
    chatHistoryEntryRef.current = true;
    commitActiveTab("정모채팅");
  };
  const closeChat = () => {
    if (chatHistoryEntryRef.current) {
      chatHistoryEntryRef.current = false;
      window.history.back();
      return;
    }
    setActiveTab("홈");
  };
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
  const refreshFieldData = () => {
    // A full reload re-fetches every field directory without writing attendance,
    // queue, partner preferences, or matches. The current tab/meeting are restored.
    try {
      window.sessionStorage.setItem(LAST_ACTIVE_TAB_SESSION_KEY, activeTab);
      window.sessionStorage.setItem(FIELD_REFRESH_TIME_SESSION_KEY, new Date().toISOString());
      window.history.replaceState({ ...window.history.state, [APP_HISTORY_STATE_KEY]: { activeTab, selectedEventId } }, "", window.location.href);
    } catch { /* History still restores the tab when session storage is unavailable. */ }
    window.location.reload();
  };
  const reset = () => { if (!window.confirm("테스트 데이터를 초기화할까요?")) return; STORAGE_KEYS.forEach((key) => localStorage.removeItem(key)); window.location.reload(); };
  const screen = { activeTab, eventDetailTab };
  const viewer = { authMember, viewMember: qaPreview.member, canManage: currentRoles.some((role) => role !== "회원"), currentRoles, isMemberMode, isStaff, actualIsStaff, permissions, actualPermissions, viewerMemberId, qaPreviewMode, qaPreviewSurface, canUseQaPreview: Boolean(authMember?.qaRoleSwitch) };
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
    onSignOut: handleSignOut,
    onQaPreviewChange: changeQaPreviewMode, onQaProfilePreview: (mode) => changeQaPreviewMode(mode, "마이페이지"), onQaProfileBack: qa.leaveProfile, onQaProfileNavigate: qa.leaveProfile,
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
    closeChat,
    navigateTo,
    notification: notificationNavigation,
    openAnnouncementCreate,
    openChat,
    openEvent,
    setActiveTab,
    selectedChatRoom,
  };

  return (
    <div className="fixed inset-0 flex min-h-0 w-full flex-col overflow-hidden bg-baeruri-background text-baeruri-text min-[1200px]:static min-[1200px]:block min-[1200px]:h-auto min-[1200px]:overflow-visible">
      <a href="#main-content" className="skip-link">본문으로 건너뛰기</a>
      <DesktopSidebar activeTab={activeTab} authMember={authMember} currentRoles={actualRoles} desktopNavigation={desktopNavigation} navigateTo={navigateTo} notificationDirectory={notificationDirectory} setActiveTab={setActiveTab} />

      {activeTab !== "정모채팅" ? <MobileHeader activeTab={activeTab} authMember={authMember} isMemberMode={isMemberMode} navigateTo={navigateTo} notificationDirectory={notificationDirectory} setActiveTab={setActiveTab} /> : null}

      <QaPreviewBanner mode={qaPreviewMode} profilePreview={qaPreviewSurface === "profile"} onReset={() => changeQaPreviewMode(QA_PREVIEW_MODE.actual)} />

      <main ref={mainScrollRef} id="main-content" className={`mx-auto min-h-0 w-full max-w-5xl flex-1 overflow-y-auto overscroll-y-contain px-4 ${activeTab === "정모채팅" ? "py-2" : activeTab === "홈" ? "py-4 sm:py-6" : "py-6 sm:py-8"} sm:px-6 min-[1200px]:ml-72 min-[1200px]:w-[calc(100%-18rem)] min-[1200px]:max-w-none min-[1200px]:overflow-visible min-[1200px]:overscroll-y-auto min-[1200px]:px-10 min-[1200px]:py-8 2xl:px-14`}>
        {(activeTab === "현장모드" || activeTab === "참석관리" || activeTab === "자동대진") && Boolean(actualPermissions.attendanceManage) ? (
          <div className="mb-4 flex min-w-0 items-center justify-end gap-2">
            {lastFieldRefresh ? <span className="mr-auto min-w-0 text-[10px] leading-tight text-baeruri-muted sm:text-xs">갱신 {new Date(lastFieldRefresh).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })}</span> : null}
            <div className="ml-auto flex min-w-0 shrink-0 flex-nowrap items-center gap-2">
              {(activeTab === "현장모드" || activeTab === "자동대진") ? <button type="button" onClick={() => window.dispatchEvent(new Event("baeruri:sync-field-attendance"))} className="min-h-11 shrink-0 whitespace-nowrap rounded-xl border border-baeruri-pink bg-baeruri-pink-soft px-2.5 text-xs font-semibold text-baeruri-pink sm:px-3 sm:text-sm" aria-label="현장 출석자 동기화">출석자 동기화</button> : null}
              <button type="button" onClick={refreshFieldData} className="min-h-11 shrink-0 whitespace-nowrap rounded-xl border border-baeruri-border bg-white px-2.5 text-xs font-semibold text-baeruri-secondary sm:px-3 sm:text-sm" aria-label="현장운영 새로고침">↻ 새로고침</button>
            </div>
          </div>
        ) : null}
        <AppScreenRouter screen={screen} viewer={viewer} directories={directories} data={data} meetingActions={meetingActions} localActions={localActions} navigation={navigation} />
        {activeTab !== "정모채팅" ? <CopyrightFooter /> : null}
      </main>

      {activeTab !== "알림센터" ? <NotificationMutationNotice message={notificationDirectory.mutationErrorMessage} onOpen={() => setActiveTab("알림센터")} /> : null}

      {activeTab !== "정모채팅" ? <BottomNavigation activeTab={activeTab} bottomNavigation={bottomNavigation} navigateTo={navigateTo} /> : null}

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
