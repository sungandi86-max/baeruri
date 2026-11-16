import { supabase } from "../lib/supabase";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fetchMeetingAttendance, manageMemberAttendance, submitMemberAttendance, undoMemberCheckIn, restoreCancelledMemberAttendance, updateMeetingParticipantLevel } from "../services/attendance";

let attendanceChannelSequence = 0;

const ATTENDANCE_VOTE_MAP = Object.freeze({
  attending: "참석",
  waiting: "대기신청",
  absent: "불참",
  cancelled: "불참",
});

export function useMeetingAttendance({ enabled, events }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(Boolean(enabled));
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const loadId = useRef(0);
  const meetingIds = useMemo(() => events.map((event) => String(event.id)).filter(isUuid), [events]);
  const meetingKey = meetingIds.join("|");

  const refresh = useCallback(async () => {
    const requestId = ++loadId.current;
    if (!enabled || !meetingIds.length) {
      setRows([]);
      setLoading(false);
      setErrorMessage("");
      return;
    }
    setLoading(true);
    setErrorMessage("");
    try {
      const nextRows = await fetchMeetingAttendance(meetingIds);
      if (requestId === loadId.current) setRows(nextRows);
    } catch {
      if (requestId === loadId.current) setErrorMessage("참석 정보를 불러오지 못했어요. 기존 저장 정보를 표시합니다.");
    } finally {
      if (requestId === loadId.current) setLoading(false);
    }
  }, [enabled, meetingKey]);

  useEffect(() => {
    refresh();
    return () => { loadId.current += 1; };
  }, [refresh]);

  useEffect(() => {
    if (!enabled) return undefined;
    const onFocus = () => refresh();
    const onVisibility = () => { if (document.visibilityState === "visible") refresh(); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [enabled, refresh]);

  useEffect(() => {
    if (!enabled || !meetingKey) return;
    const onSaved = () => { void refresh(); };
    window.addEventListener("baeruri:attendance-updated", onSaved);
    const channel = supabase?.channel(`attendance-level:${++attendanceChannelSequence}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "attendance" }, onSaved)
      .subscribe();
    return () => {
      window.removeEventListener("baeruri:attendance-updated", onSaved);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [enabled, meetingKey, refresh]);

  const submit = useCallback(async ({ meetingId, attendanceType, absenceReason = null, participantLevel = null }) => {
    setSaving(true);
    setErrorMessage("");
    try {
      const row = await submitMemberAttendance({ meetingId, attendanceType, absenceReason, participantLevel });
      ++loadId.current;
      setLoading(false);
      setRows((current) => [...current.filter((item) => String(item.id) !== String(row.id)), row]);
      return { ok: true, row };
    } catch (error) {
      const message = String(error?.message || "");
      if (error?.code === "PT409") { await refresh(); return { ok: false, message: "이미 신청 정보가 저장됐어요. 최신 급수를 확인해주세요." }; }
      if (message.includes("absence reason required")) return { ok: false, message: "불참 사유를 입력해주세요." };
      if (message.includes("formal member required")) return { ok: false, message: "스폰·미스폰 회원만 정모 참석을 신청할 수 있어요." };
      if (message.includes("meeting application unavailable")) return { ok: false, message: "취소·종료되었거나 지난 정모에는 신청할 수 없어요." };
      return { ok: false, message: "참석 상태를 저장하지 못했어요. 잠시 후 다시 시도해주세요." };
    } finally {
      setSaving(false);
    }
  }, [refresh]);

  const updateLevel = useCallback(async (input) => {
    setSaving(true);
    try {
      const row = await updateMeetingParticipantLevel(input);
      ++loadId.current;
      setLoading(false);
      setRows((current) => [...current.filter((item) => String(item.id) !== String(row.id)), row]);
      window.dispatchEvent(new CustomEvent("baeruri:attendance-updated", { detail: { meetingId: input.meetingId } }));
      return { ok: true, row };
    } catch (error) {
      await refresh();
      return { ok: false, message: error?.code === "PT409"
        ? "다른 변경이 먼저 저장됐어요. 최신 급수를 확인하고 다시 저장해주세요."
        : "참가급수를 저장하지 못했어요. 권한과 정모 상태를 확인해주세요." };
    } finally { setSaving(false); }
  }, [refresh]);

  const manage = useCallback(async ({ meetingId, memberId, attendanceType, checkedIn = false }) => {
    setSaving(true);
    setErrorMessage("");
    try {
      const row = await manageMemberAttendance({ meetingId, memberId, attendanceType, checkedIn });
      ++loadId.current;
      setLoading(false);
      setRows((current) => [...current.filter((item) => String(item.id) !== String(row.id)), row]);
      return { ok: true, row };
    } catch {
      return { ok: false, message: "참석 상태를 변경하지 못했어요. 운영진 권한과 연결 상태를 확인해주세요." };
    } finally {
      setSaving(false);
    }
  }, []);

  const restoreCancelled = useCallback(async ({ meetingId, memberId }) => {
    setSaving(true);
    try {
      const row = await restoreCancelledMemberAttendance({ meetingId, memberId });
      setRows((current) => [...current.filter((item) => String(item.id) !== String(row.id)), row]);
      window.dispatchEvent(new CustomEvent("baeruri:attendance-updated", { detail: { meetingId } }));
      return { ok: true, row };
    } catch (error) {
      const message = String(error?.message || "");
      return { ok: false, message: message.includes("STATE") ? "이미 출석 상태가 변경됐어요. 새로고침해주세요." : "취소 철회에 실패했어요. 정모 상태와 권한을 확인해주세요." };
    } finally { setSaving(false); }
  }, []);

  const undoCheckIn = useCallback(async ({ meetingId, memberId }) => {
    setSaving(true);
    setErrorMessage("");
    try {
      const row = await undoMemberCheckIn({ meetingId, memberId });
      if (row) setRows((current) => [...current.filter((item) => String(item.id) !== String(row.id)), row]);
      await refresh();
      return { ok: true, row };
    } catch (error) {
      const code = String(error?.message || "");
      const message = code.includes("CHECKIN_MATCH_ASSIGNED") ? "진행 중이거나 배정된 경기가 있어요. 경기 취소·선수 교체 후 다시 시도해주세요."
        : code.includes("CHECKIN_MEETING_CLOSED") ? "지난 정모의 현장 출석은 취소할 수 없어요."
        : "출석 취소를 저장하지 못했어요. 권한과 경기 상태를 확인해주세요.";
      return { ok: false, message };
    } finally { setSaving(false); }
  }, [refresh]);

  return { rows, ...buildAttendanceMaps(rows), loading, saving, errorMessage, refresh, submit, manage, updateLevel, undoCheckIn, restoreCancelled };
}

function buildAttendanceMaps(rows) {
  const voteMap = {};
  const onsiteMap = {};
  const absenceReasons = {};
  const attendanceTypes = {};
  rows.forEach((row) => {
    if (!row.member_id) return;
    const meetingId = String(row.meeting_id);
    const memberId = String(row.member_id);
    voteMap[meetingId] = { ...(voteMap[meetingId] || {}), [memberId]: ATTENDANCE_VOTE_MAP[row.attendance_type] || "미신청" };
    attendanceTypes[meetingId] = { ...(attendanceTypes[meetingId] || {}), [memberId]: row.attendance_type };
    onsiteMap[`${meetingId}-${memberId}`] = row.checked_in ? "출석" : null;
    if (row.attendance_type === "absent" && row.absence_reason) {
      absenceReasons[meetingId] = { ...(absenceReasons[meetingId] || {}), [memberId]: row.absence_reason };
    }
  });
  return { voteMap, onsiteMap, absenceReasons, attendanceTypes };
}

function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || ""));
}

