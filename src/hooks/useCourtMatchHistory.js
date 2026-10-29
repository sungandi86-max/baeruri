import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fetchCourtMatches, removeCourtMatchesChannel, subscribeToCourtMatchHistory } from "../services/courtMatches";

export function useCourtMatchHistory({ events = [], enabled = false }) {
  const meetingIds = useMemo(() => [...new Set((events || []).map((event) => String(event?.id || "")).filter(Boolean))], [events]);
  const meetingKey = meetingIds.join("|");
  const meetingIdSet = useMemo(() => new Set(meetingIds), [meetingKey]);
  const [state, setState] = useState({
    source: enabled ? "server" : "legacy",
    matches: [],
    loading: Boolean(enabled),
    errorMessage: "",
    realtimeStatus: enabled ? "connecting" : "off",
  });
  const loadId = useRef(0);
  const refreshTimer = useRef(null);

  const refresh = useCallback(async () => {
    const requestId = ++loadId.current;
    if (!enabled) {
      setState({ source: "legacy", matches: [], loading: false, errorMessage: "", realtimeStatus: "off" });
      return [];
    }
    if (meetingIds.length === 0) {
      setState({ source: "server", matches: [], loading: false, errorMessage: "", realtimeStatus: "unavailable" });
      return [];
    }
    setState((current) => ({ ...current, source: "server", loading: true, errorMessage: "" }));
    try {
      const groups = await Promise.all(meetingIds.map((meetingId) => fetchCourtMatches(meetingId)));
      const matches = groups.flat();
      if (requestId === loadId.current) setState((current) => ({ ...current, source: "server", matches, loading: false, errorMessage: "" }));
      return matches;
    } catch {
      if (requestId === loadId.current) {
        setState((current) => ({ ...current, source: "server", matches: [], loading: false, errorMessage: "서버 경기 기록을 불러오지 못했어요. 다시 시도해주세요.", realtimeStatus: "error" }));
      }
      return [];
    }
  }, [enabled, meetingKey]);

  useEffect(() => {
    let active = true;
    let channel = null;
    void refresh();
    if (enabled && meetingIds.length > 0) {
      channel = subscribeToCourtMatchHistory({
        channelKey: meetingKey,
        onChange: (payload) => {
          if (!active) return;
          const changedMeetingId = String(payload?.new?.meeting_id || payload?.old?.meeting_id || "");
          if (changedMeetingId && !meetingIdSet.has(changedMeetingId)) return;
          window.clearTimeout(refreshTimer.current);
          refreshTimer.current = window.setTimeout(() => { if (active) void refresh(); }, 120);
        },
        onStatus: (status) => {
          if (!active) return;
          if (status === "SUBSCRIBED") setState((current) => ({ ...current, realtimeStatus: "connected" }));
          else if (["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(status)) setState((current) => ({ ...current, realtimeStatus: "error" }));
        },
      });
    }
    return () => {
      active = false;
      loadId.current += 1;
      window.clearTimeout(refreshTimer.current);
      if (channel) removeCourtMatchesChannel(channel);
    };
  }, [enabled, meetingKey, refresh]);

  return { ...state, refresh };
}
