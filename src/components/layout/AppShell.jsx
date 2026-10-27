import React, { useEffect, useRef, useState } from "react";
import { BAERURI_STORAGE_KEYS, STORAGE_KEYS } from "../../constants/storage";
import { MEMBER_ROLE, OPERATOR_ROLE, allTabs, hasRoleAccess, isStaffRole, normalizeUserRoles } from "../../constants/roles";
import { getMobileNavigationHubs, getVisibleNavigationHubs } from "../../constants/navigation";
import { useLocalStorageState } from "../../hooks/useLocalStorage";
import { exportLocalPrototype, importLocalPrototype } from "../../utils/backup";
import { AppAdminAuthDialog } from "./AppAdminAuthDialog";
import { AppScreenRouter } from "./AppScreenRouter";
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

const APP_HISTORY_STATE_KEY = "baeruriAppScreen";

export function AppShell({ authMember = null, onRefreshAuthMember = null, onSignOut = null, initialTab = "홈", initialEventDetailTab = "참가자", initialRoles = ["회원"], remoteDataEnabled = true }) {
  const initialHistoryScreen = useRef(readAppHistoryScreen()).current;
  const [activeTab, setActiveTab] = useState(initialHistoryScreen?.activeTab || initialTab);
  const [eventDetailTab, setEventDetailTab] = useState(initialHistoryScreen?.eventDetailTab || initialEventDetailTab);
  const [activeNavigationOwnerId, setActiveNavigationOwnerId] = useState(initialHistoryScreen?.ownerId || null);
  const currentScreenRef = useRef({
    activeTab: initialHistoryScreen?.activeTab || initialTab,
    eventDetailTab: initialHistoryScreen?.eventDetailTab || initialEventDetailTab,
    ownerId: initialHistoryScreen?.ownerId || null,
  });
  const [announcementCreateRequested, setAnnouncementCreateRequested] = useState(false);
  const [storedMembers, setMembers] = useLocalStorageState("funcock-members", []);
  const [storedEvents, setStoredEvents] = useLocalStorageState("funcock-events", []);
  const [votes, setVotes] = useLocalStorageState("funcock-votes", {});
  const [payments, setPayments] = useLocalStorageState("funcock-payments", []);
  const [attendance, setAttendance] = useLocalStorageState("funcock-attendance", {});
  const [archivedEventIds, setArchivedEventIds] = useLocalStorageState(BAERURI_STORAGE_KEYS.archivedEventIds, []);
  const [legacyRoles, setCurrentRoles] = useState(initialRoles);
  const commitNavigation = (nextTab, options = {}) => {
    const current = currentScreenRef.current;
    const next = {
      activeTab: nextTab,
      eventDetailTab: options.eventDetailTab || current.eventDetailTab,
      ownerId: options.ownerId ?? null,
    };
    const sameScreen = current.activeTab === next.activeTab && current.eventDetailTab === next.eventDetailTab;
    if (sameScreen && current.ownerId === next.ownerId) return;

    const nextHistoryState = { ...window.history.state, [APP_HISTORY_STATE_KEY]: next };
    window.history[sameScreen || options.replace ? "replaceState" : "pushState"](nextHistoryState, "", window.location.href);
    currentScreenRef.current = next;
    setActiveTab(next.activeTab);
    setEventDetailTab(next.eventDetailTab);
    setActiveNavigationOwnerId(next.ownerId);
  };
  const qa = useQaPreview({ authMember, legacyRoles, onSignOut, setActiveTab: commitNavigation });
  const { actualRoles, actualIsStaff, actualPermissions, mode: qaPreviewMode, surface: qaPreviewSurface, preview: qaPreview } = qa;
  const currentRoles = qaPreview.roles;
  const [adminPassword] = useLocalStorageState("funcock-admin-password", "fc2026");
  const [pendingRole, setPendingRole] = useState(null);
  const [pendingTab, setPendingTab] = useState("홈");
  const [pwInput, setPwInput] = useState("");
  const [pwError, setPwError] = useState(false);
  const mainScrollRef = useRef(null);
  useEffect(() => {
    const initialScreen = currentScreenRef.current;
    window.history.replaceState({ ...window.history.state, [APP_HISTORY_STATE_KEY]: initialScreen }, "", window.location.href);
    const handlePopState = (event) => {
      const restored = readAppHistoryScreen(event.state);
      if (!restored) return;
      currentScreenRef.current = restored;
      setActiveTab(restored.activeTab);
      setEventDetailTab(restored.eventDetailTab);
      setActiveNavigationOwnerId(restored.ownerId);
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
    if (value === MEMBER_ROLE) { setCurrentRoles([MEMBER_ROLE]); commitNavigation("홈", { ownerId: "home" }); return; }
    setPendingRole(value); setPendingTab(targetTab); setPwInput(""); setPwError(false);
  };
  const confirmPassword = () => {
    if (pwInput === adminPassword) { setCurrentRoles(normalizeUserRoles([pendingRole])); commitNavigation(pendingTab); setPendingRole(null); setPendingTab("홈"); setPwInput(""); }
    else setPwError(true);
  };
  const cancelPassword = () => { setPendingRole(null); setPendingTab("홈"); setPwInput(""); setPwError(false); };
  const isStaff = isStaffRole(currentRoles);
  const permissions = qaPreview.permissions;
  const notificationNavigation = useNotificationNavigation({ isStaff, setActiveTab: commitNavigation });
  const remoteAuthEnabled = Boolean(authMember && remoteDataEnabled);
  const memberDirectory = useSupabaseMembers({ enabled: remoteAuthEnabled, currentAuthUserId: authMember?.authUserId, managementMode: actualIsStaff, onCurrentMemberRefresh: onRefreshAuthMember }); const memberSource = remoteAuthEnabled && !memberDirectory.errorMessage ? memberDirectory.members : storedMembers;
  const membersViewSource = remoteAuthEnabled ? (memberDirectory.errorMessage ? "fallback" : "supabase") : "legacy";
  const members = mergeAuthenticatedMember(memberSource, authMember, membersViewSource === "supabase");
  const meetingDirectory = useSupabaseMeetings({ enabled: remoteAuthEnabled, includeCancelled: actualIsStaff });
  const meetingSource = remoteAuthEnabled ? (meetingDirectory.errorMessage ? "fallback" : "supabase") : "legacy";
  const events = meetingSource === "supabase" ? meetingDirectory.events : storedEvents;
  const visibleTabs = allTabs.filter((tab) => hasRoleAccess(tab.roles, currentRoles));
  const archivedIdSet = new Set(archivedEventIds.map(String));
  const visibleEvents = meetingSource === "supabase" ? events : events.filter((event) => !archivedIdSet.has(String(event.id)));
  const attendanceDirectory = useMeetingAttendance({ enabled: Boolean(remoteAuthEnabled && meetingSource === "supabase"), events: visibleEvents });
  const effectiveVotes = mergeAttendanceVotes(votes, attendanceDirectory.voteMap);
  const effectiveAttendance = mergeAttendanceStatus(attendance, attendanceDirectory.onsiteMap);
  const viewerMemberId = authMember?.id ?? members.find((member) => member?.isCurrentUser === true)?.id ?? null;
  const notificationDirectory = useNotifications({ enabled: remoteAuthEnabled, recipientMemberId: viewerMemberId });
  const handledPushNotificationId = useRef("");
  const announcementDirectory = useAnnouncements({ enabled: remoteAuthEnabled, isStaff });
  const isMemberMode = !isStaff;
  const pendingMembers = usePendingMembers(Boolean(remoteAuthEnabled && actualIsStaff));
  const refreshMembershipData = async () => Promise.all([pendingMembers.refresh(), memberDirectory.refresh()]);
  const refreshOwnProfile = async () => Promise.all([onRefreshAuthMember?.(), memberDirectory.refresh()]);
  const desktopNavigation = getVisibleNavigationHubs(actualRoles, "desktop", authMember);
  const bottomNavigation = getMobileNavigationHubs(currentRoles, qaPreview.member);
  const changeQaPreviewMode = qa.changeMode;
  const handleSignOut = qa.signOut;
  const navigateTo = (tabName, options = {}) => {
    notificationNavigation.clearContextForRoute(tabName);
    const ownerId = options.ownerId ?? (currentScreenRef.current.activeTab === "홈" ? "home" : currentScreenRef.current.activeTab === "더보기" ? "all-menu" : null);
    if (tabName === "현장모드" && isMemberMode) {
      const event = getPrimaryEvent(visibleEvents);
      if (!event) { commitNavigation("참석투표", { ownerId }); return; }
      notificationNavigation.selectEvent(event.id);
      commitNavigation("정모상세", { eventDetailTab: "참가자", ownerId });
      return;
    }
    const tab = allTabs.find((item) => item.name === tabName);
    if (!tab || hasRoleAccess(tab.roles, currentRoles)) { commitNavigation(tabName, { ownerId }); return; }
    handleRoleSelect(OPERATOR_ROLE, tabName);
  };
  const openEvent = (eventId, tab = "참가자") => { notificationNavigation.selectEvent(eventId); commitNavigation("정모상세", { eventDetailTab: tab, ownerId: currentScreenRef.current.activeTab === "홈" ? "home" : null }); };
  const openAttendance = (eventId) => { notificationNavigation.selectEvent(eventId); commitNavigation("참석투표", { ownerId: currentScreenRef.current.activeTab === "홈" ? "home" : null }); };
  const openAnnouncementCreate = () => {
    if (!isStaff) return;
    setAnnouncementCreateRequested(true);
    notificationNavigation.openAnnouncement(null);
    commitNavigation("공지사항");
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
    if (!remoteAuthEnabled || notificationDirectory.loading) return;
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
          clearPushNotificationParam();
          notificationNavigation.openNotificationTarget(notification);
          return;
        }
        clearPushNotificationParam();
        notificationNavigation.openNotificationTarget(notification);
      } else {
        clearPushNotificationParam();
        commitNavigation("알림센터");
      }
    };
    void openPushTarget();
  }, [remoteAuthEnabled, notificationDirectory.loading]);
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
    navigateTo,
    notification: notificationNavigation,
    openAnnouncementCreate,
    openAttendance,
    openEvent,
    setActiveTab: commitNavigation,
  };

  return (
    <div className="fixed inset-0 flex h-[100dvh] min-h-[100dvh] w-full flex-col overflow-hidden bg-baeruri-background text-baeruri-text min-[1200px]:static min-[1200px]:block min-[1200px]:h-auto min-[1200px]:overflow-visible">
      <a href="#main-content" className="skip-link">본문으로 건너뛰기</a>
      <DesktopSidebar activeTab={activeTab} authMember={authMember} currentRoles={actualRoles} desktopNavigation={desktopNavigation} navigateTo={navigateTo} notificationDirectory={notificationDirectory} setActiveTab={commitNavigation} />

      <MobileHeader activeTab={activeTab} authMember={authMember} navigateTo={navigateTo} notificationDirectory={notificationDirectory} setActiveTab={commitNavigation} />

      <QaPreviewBanner mode={qaPreviewMode} profilePreview={qaPreviewSurface === "profile"} onReset={() => changeQaPreviewMode(QA_PREVIEW_MODE.actual)} />

      <main ref={mainScrollRef} id="main-content" className="mx-auto min-h-0 w-full max-w-5xl flex-1 overflow-y-auto overscroll-y-contain px-4 py-6 sm:px-6 sm:py-8 min-[1200px]:ml-72 min-[1200px]:w-[calc(100%-18rem)] min-[1200px]:max-w-none min-[1200px]:overflow-visible min-[1200px]:overscroll-y-auto min-[1200px]:px-10 min-[1200px]:py-8 2xl:px-14">
        <AppScreenRouter screen={screen} viewer={viewer} directories={directories} data={data} meetingActions={meetingActions} localActions={localActions} navigation={navigation} />
      </main>

      {activeTab !== "알림센터" ? <NotificationMutationNotice message={notificationDirectory.mutationErrorMessage} onOpen={() => commitNavigation("알림센터")} /> : null}

      <BottomNavigation activeTab={activeTab} activeNavigationOwnerId={activeNavigationOwnerId} bottomNavigation={bottomNavigation} navigateTo={navigateTo} />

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
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

function readAppHistoryScreen(state = window.history.state) {
  const screen = state?.[APP_HISTORY_STATE_KEY];
  if (!screen || typeof screen.activeTab !== "string") return null;
  return {
    activeTab: screen.activeTab,
    eventDetailTab: typeof screen.eventDetailTab === "string" ? screen.eventDetailTab : "참가자",
    ownerId: typeof screen.ownerId === "string" ? screen.ownerId : null,
  };
}
