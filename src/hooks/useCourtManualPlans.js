import { useCallback, useEffect, useRef, useState } from "react";
import { fetchCourtManualPlans, manageCourtManualPlan, reorderCourtManualPlans } from "../services/courtManualPlans";
import { subscribeFieldOperationsRefresh } from "../utils/fieldOperationsRefresh";

export function useCourtManualPlans({ meetingId, enabled }) {
  const [rows, setRows] = useState([]);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(Boolean(enabled));
  const [error, setError] = useState("");
  const request = useRef(0);
  const busy = useRef(false);
  const refresh = useCallback(async () => {
    const sequence = ++request.current;
    if (!enabled || !meetingId) {
      setRows([]); setLoading(false); setError("");
      return [];
    }
    try {
      const next = await fetchCourtManualPlans(meetingId);
      if (sequence === request.current) {
        setRows(next);
        setError("");
      }
      return next;
    } catch {
      if (sequence === request.current) setError("예정 경기 목록을 불러오지 못했어요.");
      return null;
    } finally {
      if (sequence === request.current) setLoading(false);
    }
  }, [enabled, meetingId]);
  useEffect(() => {
    setRows([]);
    setLoading(Boolean(enabled));
    setError("");
    void refresh();
    if (!enabled || !meetingId) return () => { request.current += 1; };
    const onFocus = () => { void refresh(); };
    const timer = window.setInterval(onFocus, 5000);
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onFocus);
    const onVisible = () => { if (document.visibilityState === "visible") onFocus(); };
    document.addEventListener("visibilitychange", onVisible);
    const stopRefresh = subscribeFieldOperationsRefresh({
      meetingId,
      sources: ["matches"],
      onRefresh: onFocus,
    });
    return () => {
      request.current += 1;
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
      stopRefresh();
    };
  }, [enabled, meetingId, refresh]);
  const mutate = async (operation, args, successMessage) => {
    if (!enabled || !meetingId || busy.current) return { ok: false, message: "저장 중이거나 연결되지 않았어요." };
    busy.current = true;
    setSaving(true);
    try {
      await manageCourtManualPlan({ operation, meetingId, ...args });
      await refresh();
      return { ok: true, message: successMessage };
    } catch (cause) {
      await refresh();
      const code = String(cause?.message || "");
      const message = code.includes("MANUAL_PLAN_PLAYER_NOT_AVAILABLE") ? "선수가 다른 예정 경기, 진행 경기 또는 휴식 상태에 있어요. 최신 목록을 확인해주세요."
        : code.includes("MANUAL_PLAN_COURT_BUSY") ? "선택한 코트가 아직 경기 중이에요."
        : code.includes("MANUAL_PLAN_STALE") ? "다른 운영진이 예정 경기를 변경했어요. 최신 목록을 확인해주세요."
        : code.includes("MANUAL_PLAN_MEETING_CLOSED") ? "오늘 진행하는 정모에서만 자유대진을 예약할 수 있어요."
        : "예정 경기 변경을 저장하지 못했어요. 최신 상태를 확인해주세요.";
      return { ok: false, message };
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };
  const reorder = async (planIds) => {
    if (!enabled || !meetingId || busy.current) return { ok: false, message: "저장 중이거나 연결되지 않았어요." };
    busy.current = true;
    setSaving(true);
    try {
      await reorderCourtManualPlans(meetingId, planIds);
      await refresh();
      return { ok: true, message: "예정 경기 순서를 변경했어요." };
    } catch (cause) {
      await refresh();
      return { ok: false, message: String(cause?.message || "").includes("MANUAL_PLAN_STALE")
        ? "다른 운영진이 예정 경기를 변경했어요. 최신 목록을 확인해주세요."
        : "경기 순서를 변경하지 못했어요. 다시 시도해주세요." };
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };
  return {
    rows, saving, loading, error, refresh, reorder,
    create: (players) => mutate("create", { players }, "자유대진을 예정 경기 목록에 저장했어요."),
    update: (planId, players) => mutate("update", { planId, players }, "예정 경기를 수정했어요."),
    start: (planId, courtNumber) => mutate("start", { planId, courtNumber }, "예정 경기를 시작했어요."),
    cancel: (planId) => mutate("cancel", { planId }, "예정 경기를 취소했어요."),
  };
}
