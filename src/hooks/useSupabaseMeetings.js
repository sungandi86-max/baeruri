import { useCallback, useEffect, useRef, useState } from "react";
import {
  createSaturdayMeeting,
  archiveSaturdayMeeting,
  fetchSaturdayMeetings,
  updateSaturdayMeeting,
} from "../services/meetings";

export function useSupabaseMeetings({ enabled }) {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(Boolean(enabled));
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [mutationErrorMessage, setMutationErrorMessage] = useState("");
  const requestId = useRef(0);

  const refresh = useCallback(async () => {
    const currentRequestId = ++requestId.current;
    if (!enabled) {
      setEvents([]);
      setLoading(false);
      setErrorMessage("");
      setMutationErrorMessage("");
      return [];
    }
    setLoading(true);
    setErrorMessage("");
    try {
      const nextEvents = await fetchSaturdayMeetings();
      if (currentRequestId === requestId.current) {
        setEvents(nextEvents);
        setMutationErrorMessage("");
      }
      return nextEvents;
    } catch (error) {
      if (currentRequestId === requestId.current) {
        setEvents([]);
        setErrorMessage("정모 일정을 불러오지 못했어요. 이 기기의 기존 일정을 표시합니다.");
      }
      throw error;
    } finally {
      if (currentRequestId === requestId.current) setLoading(false);
    }
  }, [enabled]);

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
      setMutationErrorMessage("정모 일정을 저장하지 못했어요. 권한과 연결 상태를 확인해주세요.");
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
  const deleteMeeting = useCallback(
    (meetingId) => runMutation(() => archiveSaturdayMeeting(meetingId)),
    [runMutation],
  );

  useEffect(() => {
    void refresh().catch(() => {});
    return () => { requestId.current += 1; };
  }, [refresh]);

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

  return { events, loading, saving, errorMessage, mutationErrorMessage, refresh, createMeeting, updateMeeting, deleteMeeting };
}
