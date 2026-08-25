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
import { TournamentComingSoon } from "../screens/TournamentComingSoon";
import { EventDetail } from "../screens/EventDetail";
import { GuestRecruitment } from "../screens/GuestRecruitment";
import { NotificationCenter } from "../screens/NotificationCenter";
import { Announcements } from "../screens/Announcements";
import { MyProfile } from "../screens/MyProfile";
import { MemberExercise } from "../screens/MemberExercise";
import { AppHomeRoute } from "./AppHomeRoute";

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
  const eventAttendanceManage = {
    canManage: Boolean(permissions.attendanceManage),
    saving: directories.attendance.saving,
    disabled: !viewer.authMember || data.meetingSource !== "supabase",
    onChangeParticipantStatus: viewer.authMember && data.meetingSource === "supabase" && permissions.attendanceManage ? directories.attendance.manage : null,
  };
  const requestedTab = allTabs.find((tab) => tab.name === screen.activeTab);
  if (requestedTab && !hasRoleAccess(requestedTab.roles, viewer.currentRoles)) {
    return renderHomeRoute({ data, directories, navigation, viewer });
  }

  if (screen.activeTab === "홈") return renderHomeRoute({ data, directories, navigation, viewer });
  if (screen.activeTab === "내정보" || screen.activeTab === "마이페이지") return <MyProfile member={viewer.authMember} onSaved={localActions.refreshOwnProfile} onBack={() => navigation.setActiveTab("더보기")} onSignOut={localActions.onSignOut} />;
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
  if (screen.activeTab === "운동") return <MemberExercise member={viewer.authMember} events={data.visibleEvents} members={data.members} />;
  if (screen.activeTab === "팀원") return <Members members={data.members} setMembers={localActions.setMembers} source={data.membersViewSource} loading={directories.members.loading} errorMessage={directories.members.errorMessage} onRefresh={viewer.authMember ? directories.members.refresh : null} directoryMode />;
  if (screen.activeTab === "정모상세") return <EventDetail event={data.visibleEvents.find((event) => String(event.id) === String(navigation.notification.selectedEventId)) || data.visibleEvents[0]} members={data.members} votes={data.effectiveVotes} attendance={data.effectiveAttendance} onNavigate={navigation.navigateTo} onBack={() => navigation.setActiveTab("홈")} onUpdateCourtCount={meetingActions.updateCourtCount} initialTab={screen.eventDetailTab} canManage={Boolean(viewer.canManage && permissions.attendanceManage)} viewerMemberId={viewer.viewerMemberId} currentMember={viewer.authMember} attendanceManage={eventAttendanceManage} />;
  if (screen.activeTab === "대회") return <TournamentComingSoon />;
  if (screen.activeTab === "가입링크") return permissions.memberManage ? <InviteLink /> : renderHomeRoute({ data, directories, navigation, viewer });
  if (screen.activeTab === "예약현황" || screen.activeTab === "일정등록") return <ScheduleView events={data.visibleEvents} cancelledEvents={viewer.isStaff ? data.cancelledEvents : []} votes={data.votes} source={data.meetingSource} loading={directories.meetings.loading} saving={directories.meetings.saving} errorMessage={directories.meetings.errorMessage} mutationErrorMessage={directories.meetings.mutationErrorMessage} onRefresh={viewer.authMember ? directories.meetings.refresh : null} onCreateEvent={meetingActions.create} onUpdateEvent={meetingActions.update} onDeleteEvent={meetingActions.delete} onRestoreEvent={meetingActions.restore} onUpdateMeetingType={meetingActions.updateType} />;
  if (screen.activeTab === "참석투표") return <PollView members={data.members} events={data.visibleEvents} initialEventId={navigation.notification.selectedEventId} votes={data.effectiveVotes} setVotes={localActions.setVotes} payments={data.payments} setPayments={localActions.setPayments} attendance={data.effectiveAttendance} setAttendance={localActions.setAttendance} attendanceTypes={directories.attendance.attendanceTypes} viewerMemberId={viewer.viewerMemberId} currentMember={viewer.authMember} onSubmitAttendance={viewer.authMember && data.meetingSource === "supabase" ? directories.attendance.submit : null} attendanceSaving={directories.attendance.saving} attendanceErrorMessage={directories.attendance.errorMessage} />;
  if (screen.activeTab === "게스트모집") return <GuestRecruitment events={data.visibleEvents} eventId={navigation.notification.selectedGuestEventId} selectedGuestApplicationId={navigation.notification.selectedGuestApplicationId} votes={data.effectiveVotes} setVotes={localActions.setVotes} payments={data.payments} setPayments={localActions.setPayments} members={data.members} currentMember={viewer.authMember} viewerMemberId={viewer.viewerMemberId} adminMode={viewer.canManage} onNavigate={navigation.navigateTo} onGuestApplicationsChanged={directories.attendance.refresh} />;
  if (screen.activeTab === "참석관리") return <AttendanceManage members={data.members} events={data.visibleEvents} votes={data.effectiveVotes} setVotes={localActions.setVotes} attendance={data.effectiveAttendance} setAttendance={localActions.setAttendance} absenceReasons={directories.attendance.absenceReasons} attendanceTypes={directories.attendance.attendanceTypes} canManage={Boolean(permissions.attendanceManage)} onManageAttendance={viewer.authMember && data.meetingSource === "supabase" && permissions.attendanceManage ? directories.attendance.manage : null} attendanceSaving={directories.attendance.saving} />;
  if (screen.activeTab === "현장모드" || screen.activeTab === "자동대진") return <LiveCourt key={`live-${navigation.notification.selectedEventId || "default"}-${navigation.notification.selectedCourtMatchId || "none"}`} eventId={navigation.notification.selectedEventId} courtMatchId={navigation.notification.selectedCourtMatchId} members={data.members} events={data.visibleEvents} votes={data.effectiveVotes} attendance={data.effectiveAttendance} currentMember={viewer.authMember} canManage={Boolean(viewer.canManage && permissions.attendanceManage)} onNavigate={navigation.navigateTo} onUpdateCourtCount={meetingActions.updateCourtCount} />;
  if (screen.activeTab === "회비관리") return <FeeManage key={`fee-${navigation.notification.selectedBillingMonth || "default"}`} initialBillingMonth={navigation.notification.selectedBillingMonth} members={data.members} payments={data.payments} events={data.events} currentMember={viewer.authMember} canManage={Boolean(permissions.feeManage)} />;
  if (screen.activeTab === "정산관리") return viewer.authMember ? <FeeManage members={data.members} payments={data.payments} events={data.events} currentMember={viewer.authMember} canManage={Boolean(permissions.feeManage)} /> : <Settlement payments={data.payments} setPayments={localActions.setPayments} />;
  if (screen.activeTab === "카톡공유") return <KakaoShare events={data.visibleEvents} payments={data.payments} />;
  if (screen.activeTab === "회원") return <Members members={data.members} setMembers={localActions.setMembers} canCopyInviteLink={Boolean(permissions.memberManage && data.visibleTabs.some((tab) => tab.name === "가입링크"))} onAddMember={permissions.memberManage ? () => navigation.setActiveTab("가입신청") : null} source={data.membersViewSource} loading={directories.members.loading} errorMessage={directories.members.errorMessage} mutationErrorMessage={directories.members.mutationErrorMessage} savingMemberIds={directories.members.savingMemberIds} savingRoleMemberIds={directories.members.savingRoleMemberIds} transferringLeaderMemberIds={directories.members.transferringLeaderMemberIds} currentMemberId={viewer.authMember?.id} onRefresh={viewer.authMember && viewer.isStaff ? directories.members.refresh : null} onUpdateMemberType={viewer.authMember && permissions.memberManage ? directories.members.updateMemberType : null} canManageRoles={Boolean(viewer.authMember && permissions.memberManage)} onUpdateMemberRole={viewer.authMember && permissions.memberManage ? directories.members.updateMemberRole : null} onTransferClubLeader={viewer.authMember && permissions.memberManage ? directories.members.transferClubLeader : null} />;
  if (screen.activeTab === "가입신청") return permissions.memberManage ? <JoinRequests members={data.members} setMembers={localActions.setMembers} supabaseRequests={viewer.authMember ? directories.pendingMembers.requests : null} supabaseLoading={directories.pendingMembers.loading} supabaseError={directories.pendingMembers.errorMessage} onSupabaseRefresh={localActions.refreshMembershipData} /> : renderHomeRoute({ data, directories, navigation, viewer });
  if (screen.activeTab === "탈퇴관리") return permissions.memberManage ? <LeaveManage members={data.members} setMembers={localActions.setMembers} /> : renderHomeRoute({ data, directories, navigation, viewer });
  if (screen.activeTab === "통계") return <StatsView members={data.members} events={data.events} payments={data.payments} votes={data.votes} />;
  if (screen.activeTab === "문의/요청") return <Support />;
  if (screen.activeTab === "사용가이드") return <Guide />;
  if (screen.activeTab === "DB설계") return <DatabaseDesign />;
  if (screen.activeTab === "Supabase연결") return <SupabaseConnect />;
  if (screen.activeTab === "더보기") return <MoreMenu visibleTabs={data.visibleTabs} onNavigate={navigation.navigateTo} currentRoles={viewer.currentRoles} handleRoleSelect={localActions.handleRoleSelect} onBackup={localActions.exportLocalPrototype} onRestore={localActions.importLocalPrototype} onReset={localActions.reset} authenticated={Boolean(viewer.authMember)} currentMember={viewer.authMember} permissions={permissions} onSignOut={localActions.onSignOut} pendingJoinCount={viewer.authMember ? directories.pendingMembers.requests.length : undefined} />;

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
      notificationNavigation={navigation.notification}
      announcementDirectory={directories.announcements}
      onCreateAnnouncement={navigation.openAnnouncementCreate}
      isMemberMode={viewer.isMemberMode}
      viewerMemberId={viewer.viewerMemberId}
      authMember={viewer.authMember}
      visibleTabs={data.visibleTabs}
    />
  );
}
