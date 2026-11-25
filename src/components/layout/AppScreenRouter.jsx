import React from "react";
import { allTabs, hasRoleAccess } from "../../constants/roles";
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
import { TournamentWorkspace } from "../screens/TournamentWorkspace";
import { EventDetail } from "../screens/EventDetail";
import { GuestRecruitment } from "../screens/GuestRecruitment";
import { NotificationCenter } from "../screens/NotificationCenter";
import { Announcements } from "../screens/Announcements";
import { MyProfile } from "../screens/MyProfile";
import { MemberExercise } from "../screens/MemberExercise";
import { AppHomeRoute } from "./AppHomeRoute";
import { MeetingChatScreen } from "../meeting-chat/MeetingChatScreen";

export function AppScreenRouter({
  screen,
  viewer,
  directories,
  data,
  meetingActions,
  localActions,
  navigation,
}) {
  const permissions = viewer.permissions || {};
  const actualPermissions = viewer.actualPermissions || {};
  const eventAttendanceManage = {
    canManage: Boolean(permissions.attendanceManage),
    canMutate: Boolean(actualPermissions.attendanceManage),
    saving: directories.attendance.saving,
    disabled: !viewer.authMember || data.meetingSource !== "supabase",
    onChangeParticipantStatus: viewer.authMember && data.meetingSource === "supabase" && actualPermissions.attendanceManage ? directories.attendance.manage : null,
  };
  const requestedTab = allTabs.find((tab) => tab.name === screen.activeTab);
  if (requestedTab && !hasRoleAccess(requestedTab.roles, viewer.currentRoles)) {
    return renderHomeRoute({ data, directories, navigation, viewer });
  }

  if (screen.activeTab === "홈") return renderHomeRoute({ data, directories, navigation, viewer });
  if (screen.activeTab === "내정보" || screen.activeTab === "마이페이지") return <MyProfile member={viewer.viewMember || viewer.authMember} permissions={permissions} currentRoles={viewer.currentRoles} onNavigate={viewer.qaPreviewSurface === "profile" ? localActions.onQaProfileNavigate : navigation.navigateTo} onSaved={localActions.refreshOwnProfile} onBack={viewer.qaPreviewSurface === "profile" ? localActions.onQaProfileBack : () => navigation.setActiveTab("더보기")} onSignOut={localActions.onSignOut} qaPreview={getQaPreviewProps(viewer, localActions)} />;
  if (screen.activeTab === "알림센터") return <NotificationCenter directory={directories.notifications} isStaff={viewer.isStaff} onNavigate={navigation.notification.openNotificationTarget} />;
  if (screen.activeTab === "공지사항" || screen.activeTab === "게시판") {
    return (
      <Announcements
        directory={directories.announcements}
        meetings={data.visibleEvents}
        members={data.members}
        canManage={viewer.isStaff}
        initialAnnouncementId={navigation.notification.selectedAnnouncementId}
        initialCreateRequested={navigation.announcementCreateRequested}
        onInitialAnnouncementHandled={() => navigation.notification.openAnnouncement(null)}
        onInitialCreateHandled={navigation.clearAnnouncementCreateRequest}
        onBackHome={() => navigation.setActiveTab("홈")}
      />
    );
  }
  if (screen.activeTab === "운동") return <MemberExercise member={viewer.authMember} events={data.visibleEvents} members={data.members} attendanceRows={directories.attendance.rows} onOpenEvent={navigation.openEvent} />;
  if (screen.activeTab === "팀원") return <Members members={data.members} setMembers={localActions.setMembers} source={data.membersViewSource} loading={directories.members.loading} errorMessage={directories.members.errorMessage} onRefresh={viewer.authMember ? directories.members.refresh : null} directoryMode />;
  if (screen.activeTab === "정모상세") return <EventDetail event={data.visibleEvents.find((event) => String(event.id) === String(navigation.notification.selectedEventId)) || data.visibleEvents[0]} members={data.members} votes={data.effectiveVotes} attendance={data.effectiveAttendance} onNavigate={navigation.navigateTo} onBack={() => navigation.setActiveTab("홈")} onOpenChat={navigation.openChat} onUpdateCourtCount={actualPermissions.attendanceManage ? meetingActions.updateCourtCount : null} initialTab={screen.eventDetailTab} canManage={Boolean(viewer.canManage && permissions.attendanceManage)} canMutate={Boolean(actualPermissions.attendanceManage)} viewerMemberId={viewer.viewerMemberId} currentMember={viewer.authMember} attendanceManage={eventAttendanceManage} attendanceTypes={directories.attendance.attendanceTypes} attendanceRows={directories.attendance.rows} onSubmitAttendance={viewer.authMember && data.meetingSource === "supabase" ? directories.attendance.submit : null} attendanceSaving={directories.attendance.saving} onUpdateParticipantLevel={viewer.authMember && actualPermissions.attendanceManage ? directories.attendance.updateLevel : null} onRefreshMembers={directories.attendance.refresh} canEditLevels={Boolean(actualPermissions.attendanceManage)} />;
  if (screen.activeTab === "정모채팅") {
    const selectedId = navigation.notification.selectedEventId;
    const event = data.visibleEvents.find((item) => String(item.id) === String(selectedId))
      || (String(navigation.selectedChatRoom?.meeting_id || "") === String(selectedId) ? { id: selectedId, title: navigation.selectedChatRoom.title, date: navigation.selectedChatRoom.meeting_date } : null)
      || (selectedId ? { id: selectedId, title: "정모 채팅방" } : null);
    return event && viewer.authMember ? <MeetingChatScreen event={event} authUserId={viewer.authMember.authUserId} canManage={Boolean(viewer.canManage && permissions.attendanceManage)} onBack={navigation.closeChat} /> : renderHomeRoute({ data, directories, navigation, viewer });
  }
  if (screen.activeTab === "대회") return <TournamentWorkspace enabled={Boolean(viewer.authMember)} canManage={Boolean(viewer.isStaff)} canMutate={Boolean(viewer.actualIsStaff)} />;
  if (screen.activeTab === "가입링크") return permissions.memberManage ? <InviteLink /> : renderHomeRoute({ data, directories, navigation, viewer });
  if (screen.activeTab === "예약현황" || screen.activeTab === "일정등록") return <ScheduleView events={data.visibleEvents} cancelledEvents={viewer.isStaff ? data.cancelledEvents : []} votes={data.votes} source={data.meetingSource} loading={directories.meetings.loading} saving={directories.meetings.saving} errorMessage={directories.meetings.errorMessage} mutationErrorMessage={directories.meetings.mutationErrorMessage} onRefresh={viewer.authMember ? directories.meetings.refresh : null} onCreateEvent={meetingActions.create} onUpdateEvent={meetingActions.update} onDeleteEvent={meetingActions.delete} onRestoreEvent={meetingActions.restore} onUpdateMeetingType={meetingActions.updateType} />;
  if (screen.activeTab === "참석투표") return <PollView members={data.members} events={data.visibleEvents} initialEventId={navigation.notification.selectedEventId} votes={data.effectiveVotes} setVotes={localActions.setVotes} payments={data.payments} setPayments={localActions.setPayments} attendance={data.effectiveAttendance} setAttendance={localActions.setAttendance} attendanceTypes={directories.attendance.attendanceTypes} viewerMemberId={viewer.viewerMemberId} currentMember={viewer.authMember} onSubmitAttendance={viewer.authMember && data.meetingSource === "supabase" ? directories.attendance.submit : null} attendanceSaving={directories.attendance.saving} attendanceErrorMessage={directories.attendance.errorMessage} attendanceRows={directories.attendance.rows} onUpdateParticipantLevel={directories.attendance.updateLevel} />;
  if (screen.activeTab === "게스트모집") return <GuestRecruitment events={data.visibleEvents} eventId={navigation.notification.selectedGuestEventId} selectedGuestApplicationId={navigation.notification.selectedGuestApplicationId} votes={data.effectiveVotes} setVotes={localActions.setVotes} payments={data.payments} setPayments={localActions.setPayments} members={data.members} currentMember={viewer.authMember} viewerMemberId={viewer.viewerMemberId} adminMode={viewer.canManage} canViewGuestPayments={Boolean(permissions.guestPaymentManage)} canMutateGuestPayments={Boolean(actualPermissions.guestPaymentManage)} onNavigate={navigation.navigateTo} onGuestApplicationsChanged={directories.attendance.refresh} />;
  if (screen.activeTab === "참석관리") return <AttendanceManage eventId={navigation.notification.selectedEventId} onEventChange={navigation.notification.selectEvent} partnerRequestsEnabled={Boolean(viewer.authMember && data.meetingSource === "supabase" && actualPermissions.attendanceManage)} members={data.members} events={data.visibleEvents} votes={data.effectiveVotes} setVotes={localActions.setVotes} attendance={data.effectiveAttendance} setAttendance={localActions.setAttendance} absenceReasons={directories.attendance.absenceReasons} attendanceRows={directories.attendance.rows} attendanceTypes={directories.attendance.attendanceTypes} canManage={Boolean(permissions.attendanceManage)} canMutate={Boolean(actualPermissions.attendanceManage)} onManageAttendance={viewer.authMember && data.meetingSource === "supabase" && actualPermissions.attendanceManage ? directories.attendance.manage : null} onUndoCheckIn={viewer.authMember && data.meetingSource === "supabase" && actualPermissions.attendanceManage ? directories.attendance.undoCheckIn : null} onRestoreCancelledMember={viewer.authMember && data.meetingSource === "supabase" && actualPermissions.attendanceManage ? directories.attendance.restoreCancelled : null} attendanceSaving={directories.attendance.saving} onOpenGuest={navigation.notification.openGuestRecruitment} />;
  if (screen.activeTab === "현장모드" || screen.activeTab === "자동대진") return <LiveCourt key={`live-${navigation.notification.selectedEventId || "default"}-${navigation.notification.selectedCourtMatchId || "none"}`} eventId={navigation.notification.selectedEventId} onEventChange={navigation.notification.selectEvent} courtMatchId={navigation.notification.selectedCourtMatchId} members={data.members} events={data.visibleEvents} votes={data.effectiveVotes} attendance={data.effectiveAttendance} currentMember={viewer.authMember} canManage={Boolean(viewer.canManage && permissions.attendanceManage)} canMutate={Boolean(actualPermissions.attendanceManage)} onNavigate={navigation.navigateTo} onUpdateCourtCount={actualPermissions.attendanceManage ? meetingActions.updateCourtCount : null} />;
  if (screen.activeTab === "회비관리") return <FeeManage key={`fee-${navigation.notification.selectedBillingMonth || "default"}`} initialBillingMonth={navigation.notification.selectedBillingMonth} members={data.members} payments={data.payments} events={data.events} currentMember={viewer.authMember} canManage={Boolean(permissions.feeManage)} canMutate={Boolean(actualPermissions.feeManage)} />;
  if (screen.activeTab === "정산관리") return viewer.authMember ? <FeeManage members={data.members} payments={data.payments} events={data.events} currentMember={viewer.authMember} canManage={Boolean(permissions.feeManage)} canMutate={Boolean(actualPermissions.feeManage)} /> : <Settlement payments={data.payments} setPayments={localActions.setPayments} />;
  if (screen.activeTab === "카톡공유") return <KakaoShare events={data.visibleEvents} payments={data.payments} />;
  if (screen.activeTab === "회원") return <Members members={data.members} setMembers={localActions.setMembers} canCopyInviteLink={Boolean(actualPermissions.memberManage && data.visibleTabs.some((tab) => tab.name === "가입링크"))} onAddMember={permissions.memberManage ? () => navigation.setActiveTab("가입신청") : null} source={data.membersViewSource} loading={directories.members.loading} errorMessage={directories.members.errorMessage} mutationErrorMessage={directories.members.mutationErrorMessage} savingMemberIds={directories.members.savingMemberIds} savingRoleMemberIds={directories.members.savingRoleMemberIds} savingGuestAgeIds={directories.members.savingGuestAgeIds} onUpdateGuestAgeGroup={viewer.authMember && actualPermissions.memberManage ? directories.members.updateGuestAgeGroup : null} transferringLeaderMemberIds={directories.members.transferringLeaderMemberIds} currentMemberId={viewer.authMember?.id} onRefresh={viewer.authMember && viewer.isStaff ? directories.members.refresh : null} canEditMemberTypes={Boolean(permissions.memberManage)} canMutate={Boolean(actualPermissions.memberManage)} onUpdateMemberType={viewer.authMember && actualPermissions.memberManage ? directories.members.updateMemberType : null} canManageRoles={Boolean(viewer.authMember && permissions.memberManage)} onUpdateMemberRole={viewer.authMember && actualPermissions.memberManage ? directories.members.updateMemberRole : null} onTransferClubLeader={viewer.authMember && actualPermissions.memberManage ? directories.members.transferClubLeader : null} />;
  if (screen.activeTab === "가입신청") return permissions.memberManage ? <JoinRequests members={data.members} setMembers={localActions.setMembers} supabaseRequests={viewer.authMember ? directories.pendingMembers.requests : null} supabaseLoading={directories.pendingMembers.loading} supabaseError={directories.pendingMembers.errorMessage} onSupabaseRefresh={localActions.refreshMembershipData} canMutate={Boolean(actualPermissions.memberManage)} /> : renderHomeRoute({ data, directories, navigation, viewer });
  if (screen.activeTab === "탈퇴관리") return permissions.memberManage ? <LeaveManage members={data.members} setMembers={localActions.setMembers} canMutate={Boolean(actualPermissions.memberManage)} /> : renderHomeRoute({ data, directories, navigation, viewer });
  if (screen.activeTab === "통계") return <StatsView members={data.members} events={data.events} payments={data.payments} votes={data.votes} currentMember={viewer.authMember} />;
  if (screen.activeTab === "문의/요청") return <Support />;
  if (screen.activeTab === "사용가이드") return <Guide />;
  if (screen.activeTab === "DB설계") return <DatabaseDesign />;
  if (screen.activeTab === "Supabase연결") return <SupabaseConnect />;
  if (screen.activeTab === "더보기") return <MoreMenu visibleTabs={data.visibleTabs} onNavigate={navigation.navigateTo} currentRoles={viewer.currentRoles} handleRoleSelect={localActions.handleRoleSelect} onBackup={localActions.exportLocalPrototype} onRestore={localActions.importLocalPrototype} onReset={localActions.reset} authenticated={Boolean(viewer.authMember)} currentMember={viewer.viewMember || viewer.authMember} permissions={permissions} onSignOut={localActions.onSignOut} pendingJoinCount={viewer.authMember ? directories.pendingMembers.requests.length : undefined} qaPreview={getQaPreviewProps(viewer, localActions)} />;

  return renderHomeRoute({ data, directories, navigation, viewer });
}

function renderHomeRoute({ data, directories, navigation, viewer }) {
  return (
    <AppHomeRoute
      members={data.members}
      visibleEvents={data.visibleEvents}
      meetingDirectory={directories.meetings}
      effectiveVotes={data.effectiveVotes}
      effectiveAttendance={data.effectiveAttendance}
      attendanceDirectory={directories.attendance}
      payments={data.payments}
      navigateTo={navigation.navigateTo}
      openEvent={navigation.openEvent}
      openChat={navigation.openChat}
      notificationNavigation={navigation.notification}
      announcementDirectory={directories.announcements}
      onCreateAnnouncement={navigation.openAnnouncementCreate}
      isMemberMode={viewer.isMemberMode}
      viewerMemberId={viewer.viewerMemberId}
      authMember={viewer.viewMember || viewer.authMember}
      visibleTabs={data.visibleTabs}
      memberManagement={{
        canManage: Boolean(viewer.authMember && viewer.actualPermissions?.memberManage && data.membersViewSource === "supabase"),
        memberId: viewer.authMember?.id,
        savingRoleMemberIds: directories.members.savingRoleMemberIds,
        expellingMemberIds: directories.members.expellingMemberIds,
        updateRole: directories.members.updateMemberRole,
        expel: directories.members.expelMember,
        error: directories.members.mutationErrorMessage,
      }}
    />
  );
}

function getQaPreviewProps(viewer, localActions) {
  if (!viewer.canUseQaPreview) return null;
  return {
    mode: viewer.qaPreviewMode,
    onChange: localActions.onQaPreviewChange,
    onOpenProfile: localActions.onQaProfilePreview,
  };
}

