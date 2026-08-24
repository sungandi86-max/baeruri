import { useCallback, useEffect, useRef, useState } from "react";
import {
  createSaturdayMeeting,
  archiveSaturdayMeeting,
  fetchSaturdayMeetings,
  getMeetingMutationErrorMessage,
  removeSaturdayMeetingsChannel,
  restoreSaturdayMeeting,
  subscribeToSaturdayMeetings,
  updateSaturdayMeeting,
  updateSaturdayMeetingCourtCount,
  updateSaturdayMeetingType,
} from "../services/meetings";

export function useSupabaseMeetings({ enabled, includeCancelled = false }) {
  const [events, setEvents] = useState([]);
  const [cancelledEvents, setCancelledEvents] = useState([]);
  const [loading, setLoading] = useState(Boolean(enabled));
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [mutationErrorMessage, setMutationErrorMessage] = useState("");
  const [realtimeStatus, setRealtimeStatus] = useState(enabled ? "connecting" : "off");
  const requestId = useRef(0);
  const realtimeRefreshTimer = useRef(null);

  const refresh = useCallback(async () => {
    const currentRequestId = ++requestId.current;
    if (!enabled) {
      setEvents([]);
      setCancelledEvents([]);
      setLoading(false);
      setErrorMessage("");
      setMutationErrorMessage("");
      setRealtimeStatus("off");
      return [];
    }
    setLoading(true);
    setErrorMessage("");
    try {
      const nextEvents = await fetchSaturdayMeetings({ includeCancelled });
      if (currentRequestId === requestId.current) {
        setEvents(nextEvents.filter((event) => event.status !== "cancelled"));
        setCancelledEvents(includeCancelled ? nextEvents.filter((event) => event.status === "cancelled") : []);
        setMutationErrorMessage("");
      }
      return nextEvents;
    } catch (error) {
      if (currentRequestId === requestId.current) {
        setEvents([]);
        setCancelledEvents([]);
        setErrorMessage("정모 일정을 불러오지 못했어요. 이 기기의 기존 일정을 표시합니다.");
      }
      throw error;
    } finally {
      if (currentRequestId === requestId.current) setLoading(false);
    }
  }, [enabled, includeCancelled]);

  const runMutation = useCallback(async (mutation) => {
    setSaving(true);
    setMutationErrorMessage("");
    try {
      const result = await mutation();
      try {
        await refresh();
      } catch {
        setMutationErrorMessage("정모는 저장됐지만 최신 목록을 다시 불러오지 못했어요.");
      }
      return result;
    } catch (error) {
      setMutationErrorMessage(getMeetingMutationErrorMessage(error));
      throw error;
    } finally {
      setSaving(false);
    }
  }, [refresh]);

  const createMeeting = useCallback(
    (event) => runMutation(() => createSaturdayMeeting(event)),
    [runMutation],
  );
  const updateMeeting = useCallback(
    (meetingId, event) => runMutation(() => updateSaturdayMeeting(meetingId, event)),
    [runMutation],
  );
  const updateCourtCount = useCallback(
    (meetingId, courtCount) => runMutation(() => updateSaturdayMeetingCourtCount(meetingId, courtCount)),
    [runMutation],
  );
  const updateMeetingType = useCallback(
    (meetingId, meetingType) => runMutation(() => updateSaturdayMeetingType(meetingId, meetingType)),
    [runMutation],
  );
  const deleteMeeting = useCallback(
    (meetingId) => runMutation(() => archiveSaturdayMeeting(meetingId)),
    [runMutation],
  );
  const restoreMeeting = useCallback(
    (meetingId) => runMutation(() => restoreSaturdayMeeting(meetingId)),
    [runMutation],
  );

  useEffect(() => {
    void refresh().catch(() => {});
    return () => { requestId.current += 1; };
  }, [refresh]);

  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;
    setRealtimeStatus("connecting");
    const channel = subscribeToSaturdayMeetings({
      onChange: () => {
        if (!active) return;
        window.clearTimeout(realtimeRefreshTimer.current);
        realtimeRefreshTimer.current = window.setTimeout(() => {
          void refresh().catch(() => { if (active) setRealtimeStatus("error"); });
        }, 120);
      },
      onStatus: (status) => {
        if (!active) return;
        if (status === "SUBSCRIBED") setRealtimeStatus("connected");
        else if (["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(status)) setRealtimeStatus("error");
      },
    });
    return () => {
      active = false;
      window.clearTimeout(realtimeRefreshTimer.current);
      if (channel) void removeSaturdayMeetingsChannel(channel);
    };
  }, [enabled, refresh]);

  useEffect(() => {
    if (!enabled) return undefined;
    const refreshOnFocus = () => { void refresh().catch(() => {}); };
    const refreshWhenVisible = () => { if (document.visibilityState === "visible") refreshOnFocus(); };
    window.addEventListener("focus", refreshOnFocus);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      window.removeEventListener("focus", refreshOnFocus);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [enabled, refresh]);

  return { events, cancelledEvents, loading, saving, errorMessage, mutationErrorMessage, realtimeStatus, refresh, createMeeting, updateMeeting, updateCourtCount, updateMeetingType, deleteMeeting, restoreMeeting };
}
