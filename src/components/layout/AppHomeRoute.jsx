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
  openAttendance,
  notificationNavigation,
  announcementDirectory,
  onCreateAnnouncement,
  isMemberMode,
  viewerMemberId,
  authMember,
  visibleTabs,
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
      payments={payments}
      onNavigate={navigateTo}
      onOpenEvent={openEvent}
      onOpenAttendance={openAttendance}
      onOpenGuest={notificationNavigation.openGuestRecruitment}
      onOpenAnnouncement={notificationNavigation.openAnnouncement}
      onCreateAnnouncement={onCreateAnnouncement}
      pinnedAnnouncement={announcementDirectory.pinnedAnnouncement}
      adminMode={!isMemberMode}
      viewerMemberId={viewerMemberId}
      currentMember={authMember}
      visibleTabs={visibleTabs}
    />
  );
}
