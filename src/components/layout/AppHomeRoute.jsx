import React from "react";
import { Home } from "../screens/Home";

export function AppHomeRoute({
  members,
  visibleEvents,
  meetingDirectory,
  effectiveVotes,
  effectiveAttendance,
  attendanceDirectory,
  payments,
  navigateTo,
  openEvent,
  openChat,
  notificationNavigation,
  announcementDirectory,
  onCreateAnnouncement,
  isMemberMode,
  viewerMemberId,
  authMember,
  visibleTabs,
  memberManagement = null,
}) {
  return (
    <Home
      members={members}
      events={visibleEvents}
      eventsLoading={meetingDirectory.loading}
      eventsErrorMessage={meetingDirectory.errorMessage}
      votes={effectiveVotes}
      attendance={effectiveAttendance}
      attendanceTypes={attendanceDirectory.attendanceTypes}
      attendanceRows={attendanceDirectory.rows}
      onUpdateParticipantLevel={attendanceDirectory.updateLevel}
      onSubmitAttendance={attendanceDirectory.submit}
      attendanceSaving={attendanceDirectory.saving}
      payments={payments}
      onNavigate={navigateTo}
      onOpenEvent={openEvent}
      onOpenChat={openChat}
      onOpenGuest={notificationNavigation.openGuestRecruitment}
      onOpenAnnouncement={notificationNavigation.openAnnouncement}
      onCreateAnnouncement={onCreateAnnouncement}
      pinnedAnnouncement={announcementDirectory.pinnedAnnouncement}
      adminMode={!isMemberMode}
      viewerMemberId={viewerMemberId}
      currentMember={authMember}
      visibleTabs={visibleTabs}
      memberManagement={memberManagement}
    />
  );
}
