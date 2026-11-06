import { useState } from "react";
import { getNotificationNavigation } from "../constants/notifications.js";

export const EMPTY_NOTIFICATION_CONTEXT = Object.freeze({
  selectedEventId: null,
  selectedGuestEventId: null,
  selectedGuestApplicationId: null,
  selectedCourtMatchId: null,
  selectedBillingMonth: null,
  selectedAnnouncementId: null,
});

export function getNotificationBillingMonth(metadata) {
  if (!metadata || typeof metadata !== "object") return null;
  if (typeof metadata.billing_month === "string" && /^\d{4}-\d{2}$/.test(metadata.billing_month)) {
    return metadata.billing_month;
  }
  const year = Number(metadata.billing_year ?? metadata.year);
  const month = Number(metadata.month ?? metadata.billing_month);
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) return null;
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function clearNotificationContextForRoute(context, tabName) {
  if (tabName === "게스트모집") {
    return { ...context, selectedGuestEventId: null, selectedGuestApplicationId: null };
  }
  if (tabName === "회비관리") return { ...context, selectedBillingMonth: null };
  if (tabName === "공지사항") return { ...context, selectedAnnouncementId: null };
  if (tabName === "현장모드" || tabName === "자동대진" || tabName === "참석투표") {
    return { ...context, selectedEventId: null, selectedCourtMatchId: null };
  }
  return context;
}

export function getNotificationTargetContext(context, notification, isStaff) {
  const destination = getNotificationNavigation(notification, { isStaff });
  if (destination.route === "게스트모집") {
    return {
      destination,
      context: {
        ...context,
        selectedGuestEventId: destination.meetingId || null,
        selectedGuestApplicationId: destination.guestApplicationId || null,
      },
    };
  }
  if (destination.route === "현장모드") {
    return {
      destination,
      context: {
        ...context,
        selectedEventId: destination.meetingId || null,
        selectedCourtMatchId: destination.courtMatchId || null,
      },
    };
  }
  if (destination.route === "참석투표") {
    return {
      destination,
      context: {
        ...context,
        selectedEventId: destination.meetingId || null,
      },
    };
  }
  if (destination.route === "회비관리") {
    return {
      destination,
      context: { ...context, selectedBillingMonth: getNotificationBillingMonth(notification?.metadata) },
    };
  }
  if (destination.route === "공지사항") {
    return {
      destination,
      context: { ...context, selectedAnnouncementId: destination.announcementId || null },
    };
  }
  return { destination, context };
}

export function useNotificationNavigation({ isStaff, setActiveTab, selectedEventId = null, onSelectedEventChange = null }) {
  const [context, setContext] = useState(EMPTY_NOTIFICATION_CONTEXT);
  const clearContextForRoute = (tabName) => {
    setContext((current) => clearNotificationContextForRoute(current, tabName));
  };
  const selectEvent = (eventId) => {
    onSelectedEventChange?.(eventId || null);
  };
  const openGuestRecruitment = (eventId) => {
    setContext((current) => ({ ...current, selectedGuestEventId: eventId, selectedGuestApplicationId: null }));
    setActiveTab("게스트모집");
  };
  const openAnnouncement = (announcementId = null) => {
    setContext((current) => ({ ...current, selectedAnnouncementId: announcementId }));
    setActiveTab("공지사항");
  };
  const openNotificationTarget = (notification) => {
    const { destination } = getNotificationTargetContext(context, notification, isStaff);
    setContext((current) => getNotificationTargetContext(current, notification, isStaff).context);
    if (["현장모드", "참석투표"].includes(destination.route) && destination.meetingId) onSelectedEventChange?.(destination.meetingId);
    if (destination.route === "가입신청" && isStaff) setActiveTab("가입신청");
    else if (destination.route === "회비관리") setActiveTab("회비관리");
    else if (["게스트모집", "현장모드", "홈", "공지사항", "참석투표"].includes(destination.route)) setActiveTab(destination.route);
  };
  return {
    ...context,
    selectedEventId,
    clearContextForRoute,
    openAnnouncement,
    openGuestRecruitment,
    openNotificationTarget,
    selectEvent,
  };
}
