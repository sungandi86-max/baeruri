import { useCallback, useEffect, useRef, useState } from "react";
import {
  addCourtWaitQueueMember,
  fetchCourtWaitQueue,
  moveCourtWaitQueueMember,
  removeCourtWaitQueueChannel,
  removeCourtWaitQueueMember,
  setCourtWaitQueuePaused,
  subscribeToCourtWaitQueue,
  syncCourtWaitQueue,
} from "../services/courtWaitQueue";
import { emitFieldOperationsRefresh } from "../utils/fieldOperationsRefresh";

export function useCourtWaitQueue({ meetingId, enabled, canManage = false }) {
  const [rows, setRows] = useState([]);
  const [source, setSource] = useState(enabled ? "loading" : "legacy");
  const [loading, setLoading] = useState(Boolean(enabled));
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [writeErrorMessage, setWriteErrorMessage] = useState("");
  const [realtimeStatus, setRealtimeStatus] = useState(enabled ? "connecting" : "off");
  const requestId = useRef(0);
  const activeMeetingId = useRef(meetingId || null);
  const realtimeRefreshTimer = useRef(null);

  activeMeetingId.current = meetingId || null;

  const refresh = useCallback(async ({ silent = false } = {}) => {
    if (!enabled || !meetingId) return null;
    const currentRequestId = ++requestId.current;
    if (!silent) setLoading(true);
    setErrorMessage("");
    try {
      const nextRows = await fetchCourtWaitQueue(meetingId);
      if (currentRequestId !== requestId.current || activeMeetingId.current !== meetingId) return null;
      setRows(nextRows);
      setSource("remote");
      return nextRows;
    } catch {
      if (currentRequestId === requestId.current && activeMeetingId.current === meetingId) {
        setSource("degraded");
        setErrorMessage("대기열을 불러오지 못했어요. 로컬 기록은 표시하지 않습니다. 다시 시도해주세요.");
        setRealtimeStatus("error");
      }
      return null;
    } finally {
      if (!silent && currentRequestId === requestId.current) setLoading(false);
    }
  }, [enabled, meetingId]);

  useEffect(() => {
    let active = true;
    let channel = null;
    requestId.current += 1;
    window.clearTimeout(realtimeRefreshTimer.current);
    setRows([]);
    setSaving(false);
    setWriteErrorMessage("");

    if (!enabled) {
      setSource("legacy");
      setLoading(false);
      setErrorMessage("");
      setRealtimeStatus("off");
      return undefined;
    }
    if (!meetingId) {
      setSource("loading");
      setLoading(true);
      setErrorMessage("");
      setRealtimeStatus("connecting");
      return undefined;
    }

    setSource("loading");
    setRealtimeStatus("connecting");
    let subscriptionReady = false;
    const scheduleRefresh = () => {
      if (!subscriptionReady) return;
      window.clearTimeout(realtimeRefreshTimer.current);
      realtimeRefreshTimer.current = window.setTimeout(() => {
        if (active) void refresh({ silent: true });
      }, 120);
    };
    refresh().then((loadedRows) => {
      if (!active || loadedRows == null) return;
      subscriptionReady = true;
      channel = subscribeToCourtWaitQueue({
        meetingId,
        onChange: () => {
          if (!active) return;
          emitFieldOperationsRefresh({ meetingId, source: "queue" });
          scheduleRefresh();
        },
        onStatus: (status) => {
          if (!active) return;
          if (status === "SUBSCRIBED") { setRealtimeStatus("connected"); scheduleRefresh(); }
          if (["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(status)) setRealtimeStatus("error");
        },
      });
    });
    const recover = () => { if (document.visibilityState === "visible") scheduleRefresh(); };
    window.addEventListener("focus", scheduleRefresh);
    window.addEventListener("online", scheduleRefresh);
    document.addEventListener("visibilitychange", recover);

    return () => {
      active = false;
      requestId.current += 1;
      window.clearTimeout(realtimeRefreshTimer.current);
      window.removeEventListener("focus", scheduleRefresh);
      window.removeEventListener("online", scheduleRefresh);
      document.removeEventListener("visibilitychange", recover);
      if (channel) removeCourtWaitQueueChannel(channel);
    };
  }, [enabled, meetingId, refresh]);

  const runMutation = async (operation) => {
    if (!canManage) return { ok: false, message: "운영진만 대기열을 변경할 수 있어요." };
    if (source !== "remote" || !meetingId) return { ok: false, message: "Supabase 대기열 연결을 확인한 뒤 다시 시도해주세요." };
    const mutationMeetingId = meetingId;
    setSaving(true);
    setWriteErrorMessage("");
    try {
      const nextRows = await operation(mutationMeetingId);
      if (activeMeetingId.current !== mutationMeetingId) return { ok: false, message: "선택한 정모가 변경되어 대기열을 다시 불러왔어요." };
      setRows(nextRows);
      return { ok: true, rows: nextRows };
    } catch {
      const message = "대기열 변경을 저장하지 못했어요. 운영진 권한과 연결 상태를 확인해주세요.";
      if (activeMeetingId.current === mutationMeetingId) setWriteErrorMessage(message);
      return { ok: false, message };
    } finally {
      if (activeMeetingId.current === mutationMeetingId) setSaving(false);
    }
  };

  const ensureWaiting = (memberId) => runMutation(async (id) => {
    const currentRows = await fetchCourtWaitQueue(id);
    const existing = currentRows.find((row) => String(row.member_id) === String(memberId));
    if (!existing) return addCourtWaitQueueMember(id, memberId);
    if (existing.status === "paused") return setCourtWaitQueuePaused(id, memberId, false);
    return currentRows;
  });

  const ensurePaused = (memberId) => runMutation(async (id) => {
    const currentRows = await fetchCourtWaitQueue(id);
    const existing = currentRows.find((row) => String(row.member_id) === String(memberId));
    if (!existing) await addCourtWaitQueueMember(id, memberId);
    return setCourtWaitQueuePaused(id, memberId, true);
  });

  return {
    rows,
    source,
    loading,
    saving,
    errorMessage,
    writeErrorMessage,
    realtimeStatus,
    refresh,
    add: (memberId) => runMutation((id) => addCourtWaitQueueMember(id, memberId)),
    remove: (memberId) => runMutation((id) => removeCourtWaitQueueMember(id, memberId)),
    setPaused: (memberId, paused) => runMutation((id) => setCourtWaitQueuePaused(id, memberId, paused)),
    ensureWaiting,
    ensurePaused,
    move: (memberId, position) => runMutation((id) => moveCourtWaitQueueMember(id, memberId, position)),
    sync: (memberIds) => runMutation((id) => syncCourtWaitQueue(id, memberIds)),
  };
}
