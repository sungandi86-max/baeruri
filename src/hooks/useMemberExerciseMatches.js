import { useEffect, useMemo, useRef, useState } from "react";
import { fetchMemberExerciseCourtMatches } from "../services/memberExercise";

export function useMemberExerciseMatches({ member, events }) {
  const memberId = member?.supabaseMember?.id || "";
  const enabled = Boolean(memberId);
  const meetingIds = useMemo(() => (events || []).map((event) => String(event.id || "")).filter(Boolean), [events]);
  const meetingKey = meetingIds.join("|");
  const [state, setState] = useState({ loading: enabled, errorMessage: "", matches: [], source: enabled ? "remote" : "legacy" });
  const loadId = useRef(0);

  useEffect(() => {
    const requestId = ++loadId.current;
    if (!enabled) {
      setState({ loading: false, errorMessage: "", matches: [], source: "legacy" });
      return undefined;
    }

    setState((current) => ({ ...current, loading: true, errorMessage: "", source: "remote" }));
    fetchMemberExerciseCourtMatches({ meetingIds, memberId })
      .then((matches) => {
        if (requestId === loadId.current) setState({ loading: false, errorMessage: "", matches, source: "remote" });
      })
      .catch(() => {
        if (requestId === loadId.current) setState({ loading: false, errorMessage: "Supabase 경기 기록을 불러오지 못해 이 기기의 기존 기록을 표시합니다.", matches: [], source: "fallback" });
      });

    return () => { loadId.current += 1; };
  }, [enabled, meetingKey, memberId]);

  return state;
}
