import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createMemberAvatarUrl } from "../lib/memberAvatars";
import {
  cancelGuestApplication,
  submitGuestApplication,
  fetchGuestApplications,
  GUEST_APPLICATION_LABELS,
  isDuplicateApplicationError,
  resolveSupabaseMeeting,
  setGuestApplicationStatus,
} from "../services/guestApplications";
import { fetchFeeSetting } from "../services/fees";

export function useGuestApplications({ event, currentMember, enabled = true }) {
  const [meeting, setMeeting] = useState(null);
  const [applications, setApplications] = useState([]);
  const [feeSetting, setFeeSetting] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const loadId = useRef(0);

  const refresh = useCallback(async () => {
    const requestId = ++loadId.current;
    if (!enabled) {
      setMeeting(null);
      setApplications([]);
      setFeeSetting(null);
      setLoading(false);
      setErrorMessage("");
      return;
    }
    setLoading(true);
    setErrorMessage("");
    try {
      const resolvedMeeting = await resolveSupabaseMeeting(event);
      if (requestId !== loadId.current) return;
      setMeeting(resolvedMeeting);
      if (!resolvedMeeting) {
        setApplications([]);
        setFeeSetting(null);
        return;
      }
      const meetingDate = new Date(`${resolvedMeeting.meeting_date}T00:00:00`);
      const [rows, nextFeeSetting] = await Promise.all([
        fetchGuestApplications(resolvedMeeting.id),
        fetchFeeSetting(meetingDate.getFullYear(), meetingDate.getMonth() + 1),
      ]);
      const hydrated = await Promise.all(rows.map(async (row) => {
        if (!row.member?.avatar_path) return { ...row, avatarUrl: "" };
        try { return { ...row, avatarUrl: await createMemberAvatarUrl(row.member.avatar_path) }; }
        catch { return { ...row, avatarUrl: "" }; }
      }));
      if (requestId === loadId.current) {
        setApplications(hydrated);
        setFeeSetting(nextFeeSetting);
      }
    } catch {
      if (requestId === loadId.current) setErrorMessage("게스트 신청 정보를 불러오지 못했어요. 잠시 후 다시 시도해주세요.");
    } finally {
      if (requestId === loadId.current) setLoading(false);
    }
  }, [enabled, event]);

  useEffect(() => {
    refresh();
    return () => { loadId.current += 1; };
  }, [refresh]);

  const ownApplication = useMemo(
    () => applications.find((row) => String(row.member_id) === String(currentMember?.id)) || null,
    [applications, currentMember?.id],
  );

  const apply = async (note = "") => {
    if (!meeting || !currentMember?.id) return { ok: false, message: "신청할 정모 연결을 확인해주세요." };
    if (ownApplication && !["cancelled", "rejected"].includes(ownApplication.status)) return { ok: false, message: GUEST_APPLICATION_LABELS[ownApplication.status] || "이미 신청한 정모예요." };
    setSaving(true);
    setErrorMessage("");
    try {
      await submitGuestApplication({ meetingId: meeting.id, note });
      await refresh();
      return { ok: true, message: "게스트 신청이 접수됐어요. 운영진 승인 후 참가가 확정됩니다." };
    } catch (error) {
      if (isDuplicateApplicationError(error)) {
        await refresh();
        return { ok: false, message: "이미 이 정모에 신청 내역이 있어요." };
      }
      const message = String(error?.message || "");
      if (message.includes("guest recruitment closed")) return { ok: false, message: "현재는 게스트 신청 기간이 아니에요." };
      if (message.includes("meeting capacity reached")) return { ok: false, message: "잔여 자리가 없어 신청할 수 없어요." };
      return { ok: false, message: "게스트 신청을 저장하지 못했어요. 잠시 후 다시 시도해주세요." };
    } finally {
      setSaving(false);
    }
  };

  const cancel = async () => {
    if (!ownApplication || !currentMember?.id) return { ok: false, message: "취소할 신청이 없어요." };
    setSaving(true);
    try {
      await cancelGuestApplication({ applicationId: ownApplication.id, memberId: currentMember.id });
      await refresh();
      return { ok: true, message: "게스트 신청을 취소했어요." };
    } catch {
      return { ok: false, message: "현재 상태에서는 신청을 취소할 수 없어요." };
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async (applicationId, status) => {
    setSaving(true);
    try {
      await setGuestApplicationStatus(applicationId, status);
      await refresh();
      return { ok: true, message: `게스트 신청을 ${GUEST_APPLICATION_LABELS[status]} 상태로 변경했어요.` };
    } catch (error) {
      return { ok: false, message: getGuestStatusErrorMessage(error) };
    } finally {
      setSaving(false);
    }
  };

  return { meeting, applications, ownApplication, feeSetting, loading, saving, errorMessage, refresh, apply, cancel, changeStatus };
}

export function getGuestStatusErrorMessage(error) {
  const message = String(error?.message || "");
  if (message.includes("meeting capacity reached")) return "잔여 자리가 없어 승인할 수 없어요.";
  if (message.includes("fee settings required for meeting month")) return "승인할 정모 월의 회비 설정이 필요해요. 회비 관리에서 해당 월의 게스트비를 먼저 설정해주세요.";
  return "신청 상태를 변경하지 못했어요. 권한과 현재 상태를 확인해주세요.";
}
