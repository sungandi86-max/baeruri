import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  fetchNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  mergeNotificationInsert,
  removeNotificationsChannel,
  subscribeToNotificationInserts,
} from "../services/notifications";

const LOAD_ERROR = "알림을 불러오지 못했어요. 잠시 후 다시 시도해주세요.";
const READ_ERROR = "알림을 읽음 처리하지 못했어요. 잠시 후 다시 시도해주세요.";
const REALTIME_ERROR = "실시간 알림 연결이 끊겼어요. 새로고침으로 최신 알림을 확인할 수 있어요.";

export function useNotifications({ enabled = true, recipientMemberId } = {}) {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(Boolean(enabled && recipientMemberId));
  const [errorMessage, setErrorMessage] = useState("");
  const [mutationErrorMessage, setMutationErrorMessage] = useState("");
  const [realtimeStatus, setRealtimeStatus] = useState(enabled ? "connecting" : "off");
  const [realtimeErrorMessage, setRealtimeErrorMessage] = useState("");
  const [markingAllRead, setMarkingAllRead] = useState(false);
  const requestId = useRef(0);

  const refresh = useCallback(async () => {
    const currentRequestId = ++requestId.current;
    if (!enabled || !recipientMemberId) {
      setNotifications([]);
      setLoading(false);
      setErrorMessage("");
      return [];
    }
    setLoading(true);
    setErrorMessage("");
    setMutationErrorMessage("");
    try {
      const rows = await fetchNotifications(recipientMemberId);
      if (currentRequestId === requestId.current) setNotifications(rows);
      return rows;
    } catch (error) {
      if (currentRequestId === requestId.current) setErrorMessage(LOAD_ERROR);
      return [];
    } finally {
      if (currentRequestId === requestId.current) setLoading(false);
    }
  }, [enabled, recipientMemberId]);

  const markAsRead = useCallback(async (notificationId) => {
    const notification = notifications.find(({ id }) => id === notificationId);
    if (!notificationId || notification?.read_at) return notification || null;
    setErrorMessage("");
    setMutationErrorMessage("");
    try {
      const updated = await markNotificationAsRead(notificationId, recipientMemberId);
      setNotifications((current) => current.map((item) => (
        item.id === notificationId ? { ...item, read_at: updated.read_at } : item
      )));
      return updated;
    } catch (error) {
      setMutationErrorMessage(READ_ERROR);
      throw error;
    }
  }, [notifications, recipientMemberId]);

  const markAllAsRead = useCallback(async () => {
    if (!notifications.some(({ read_at: readAt }) => !readAt)) return 0;
    setMutationErrorMessage("");
    setMarkingAllRead(true);
    try {
      const updatedCount = await markAllNotificationsAsRead(recipientMemberId);
      const readAt = new Date().toISOString();
      setNotifications((current) => current.map((item) => (
        item.read_at ? item : { ...item, read_at: readAt }
      )));
      return updatedCount;
    } catch (error) {
      setMutationErrorMessage(READ_ERROR);
      throw error;
    } finally {
      setMarkingAllRead(false);
    }
  }, [notifications, recipientMemberId]);

  useEffect(() => {
    void refresh();
    return () => { requestId.current += 1; };
  }, [refresh]);

  useEffect(() => {
    if (!enabled || !recipientMemberId) {
      setRealtimeStatus("off");
      setRealtimeErrorMessage("");
      return undefined;
    }
    let active = true;
    let channel = null;
    setRealtimeStatus("connecting");
    setRealtimeErrorMessage("");
    try {
      channel = subscribeToNotificationInserts({
        recipientMemberId,
        onInsert: (notification) => {
          if (active) setNotifications((current) => mergeNotificationInsert(current, notification));
        },
        onStatus: (status) => {
          if (!active) return;
          if (status === "SUBSCRIBED") {
            setRealtimeStatus("connected");
            setRealtimeErrorMessage("");
          } else if (["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(status)) {
            setRealtimeStatus("error");
            setRealtimeErrorMessage(REALTIME_ERROR);
          }
        },
      });
    } catch {
      setRealtimeStatus("error");
      setRealtimeErrorMessage(REALTIME_ERROR);
    }
    return () => {
      active = false;
      if (channel) void removeNotificationsChannel(channel);
    };
  }, [enabled, recipientMemberId]);

  const unreadCount = useMemo(
    () => notifications.reduce((count, notification) => count + (notification.read_at ? 0 : 1), 0),
    [notifications],
  );

  return {
    notifications,
    unreadCount,
    loading,
    errorMessage,
    mutationErrorMessage,
    realtimeStatus,
    realtimeErrorMessage,
    markingAllRead,
    refresh,
    markAsRead,
    markAllAsRead,
  };
}
