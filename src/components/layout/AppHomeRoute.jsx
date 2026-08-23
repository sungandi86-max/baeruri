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
  notificationNavigation,
  announcementDirectory,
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
      onOpenGuest={notificationNavigation.openGuestRecruitment}
      onOpenAnnouncement={notificationNavigation.openAnnouncement}
      pinnedAnnouncement={announcementDirectory.pinnedAnnouncement}
      adminMode={!isMemberMode}
      viewerMemberId={viewerMemberId}
      currentMember={authMember}
      visibleTabs={visibleTabs}
    />
  );
}
