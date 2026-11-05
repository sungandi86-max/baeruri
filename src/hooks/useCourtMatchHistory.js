import { useCallback, useEffect, useRef, useState } from "react";
import { fetchCourtMatches, removeCourtMatchesChannel, subscribeToCourtMatches } from "../services/courtMatches";

const initialDirectory = (enabled) => ({
  source: enabled ? "server" : "legacy",
  matches: [],
  loading: Boolean(enabled),
  errorMessage: "",
  realtimeStatus: enabled ? "connecting" : "off",
});

export function useCourtMatchHistory({ events = [], enabled = false }) {
  const meetingIds = [...new Set(events.map((event) => String(event?.id || "")).filter(Boolean))];
  const meetingKey = meetingIds.join("|");
  const [state, setState] = useState(() => initialDirectory(enabled));
  const loadId = useRef(0);
  const refreshTimer = useRef(null);

  const refresh = useCallback(async () => {
    const requestId = ++loadId.current;
    if (!enabled) {
      setState(initialDirectory(false));
      return [];
    }
    if (!meetingKey) {
      setState({ ...initialDirectory(true), loading: false, realtimeStatus: "unavailable" });
      return [];
    }
    setState((current) => ({ ...current, source: "server", loading: true, errorMessage: "" }));
    try {
      const matches = (await Promise.all(meetingIds.map(fetchCourtMatches))).flat();
      if (requestId === loadId.current) {
        setState((current) => ({ ...current, source: "server", matches, loading: false, errorMessage: "" }));
      }
      return matches;
    } catch {
      if (requestId === loadId.current) {
        setState({
          source: "server",
          matches: [],
          loading: false,
          errorMessage: "서버 경기 기록을 불러오지 못했어요. 다시 시도해주세요.",
          realtimeStatus: "error",
        });
      }
      return [];
    }
  }, [enabled, meetingKey]);

  useEffect(() => {
    let active = true;
    const channels = [];
    void refresh();
    if (enabled) {
      meetingIds.forEach((meetingId) => {
        const channel = subscribeToCourtMatches({
          meetingId,
          onChange: () => {
            if (!active) return;
            window.clearTimeout(refreshTimer.current);
            refreshTimer.current = window.setTimeout(() => { if (active) void refresh(); }, 120);
          },
          onStatus: (status) => {
            if (!active) return;
            if (status === "SUBSCRIBED") setState((current) => ({ ...current, realtimeStatus: "connected" }));
            if (["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(status)) {
              setState((current) => ({ ...current, realtimeStatus: "error" }));
            }
          },
        });
        if (channel) channels.push(channel);
      });
    }
    return () => {
      active = false;
      loadId.current += 1;
      window.clearTimeout(refreshTimer.current);
      channels.forEach((channel) => { void removeCourtMatchesChannel(channel); });
    };
  }, [enabled, meetingKey, refresh]);

  return { ...state, refresh };
}
