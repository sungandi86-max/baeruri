import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createMemberAvatarUrl } from "../lib/memberAvatars";
import {
  cancelGuestApplication,
  decideSharedGuestApplication,
  finalizeGuestSelection,
  submitGuestApplication,
  fetchGuestApplications,
  GUEST_APPLICATION_LABELS,
  getGuestApplicationLabel,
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
  const savingRef = useRef(false);

  const beginSaving = () => {
    if (savingRef.current) return false;
    savingRef.current = true;
    setSaving(true);
    return true;
  };

  const endSaving = () => {
    savingRef.current = false;
    setSaving(false);
  };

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
    if (ownApplication && !["cancelled", "rejected"].includes(ownApplication.status)) return { ok: false, message: `${getGuestApplicationLabel(ownApplication)} 상태예요.` };
    if (!beginSaving()) return { ok: false, message: "처리 중인 신청이 있어요." };
    setErrorMessage("");
    try {
      await submitGuestApplication({ meetingId: meeting.id, note });
      await refresh();
      return { ok: true, message: "게스트 대기 신청이 접수됐어요. 운영진 선정 후 입금 안내가 진행됩니다." };
    } catch (error) {
      if (isDuplicateApplicationError(error)) {
        await refresh();
        return { ok: false, message: "이미 이 정모에 신청 내역이 있어요." };
      }
      const message = String(error?.message || "");
      if (["guest application unavailable", "active meeting required", "guest waitlist closed", "guest recruitment closed"].some((code) => message.includes(code))) return { ok: false, message: "현재 신청할 수 없는 정모예요. 정모 일정을 다시 확인해주세요." };
      if (message.includes("meeting capacity reached")) return { ok: false, message: "잔여 자리가 없어 신청할 수 없어요." };
      return { ok: false, message: "게스트 신청을 저장하지 못했어요. 잠시 후 다시 시도해주세요." };
    } finally {
      endSaving();
    }
  };

  const cancel = async () => {
    if (!ownApplication || !currentMember?.id) return { ok: false, message: "취소할 신청이 없어요." };
    if (!beginSaving()) return { ok: false, message: "처리 중인 신청이 있어요." };
    try {
      await cancelGuestApplication({ applicationId: ownApplication.id, memberId: currentMember.id });
      await refresh();
      return { ok: true, message: "게스트 신청을 취소했어요." };
    } catch {
      return { ok: false, message: "현재 상태에서는 신청을 취소할 수 없어요." };
    } finally {
      endSaving();
    }
  };

  const changeStatus = async (applicationId, status) => {
    if (!beginSaving()) return { ok: false, message: "처리 중인 상태 변경이 있어요." };
    try {
      await setGuestApplicationStatus(applicationId, status);
      await refresh();
      return { ok: true, message: `게스트 신청을 ${GUEST_APPLICATION_LABELS[status]} 상태로 변경했어요.` };
    } catch (error) {
      return { ok: false, message: getGuestStatusErrorMessage(error) };
    } finally {
      endSaving();
    }
  };

  const finalizeSelection = async (applicationIds) => {
    if (!meeting) return { ok: false, message: "선정할 정모 연결을 확인해주세요." };
    const requestedIds = [...new Set((applicationIds || []).map((id) => String(id)).filter(Boolean))];
    if (!requestedIds.length) return { ok: false, message: "선정할 대기 신청을 선택해주세요." };
    const waitingIds = new Set(applications.filter((application) => application.application_source !== "shared_invite" && application.status === "waiting").map((application) => String(application.id)));
    const selectedApplicationIds = requestedIds.filter((id) => waitingIds.has(id));
    if (!selectedApplicationIds.length) return { ok: false, message: "현재 대기 상태인 신청만 선정할 수 있어요." };
    if (!beginSaving()) return { ok: false, message: "처리 중인 선정 작업이 있어요." };
    try {
      await finalizeGuestSelection({ meetingId: meeting.id, applicationIds: selectedApplicationIds });
      await refresh();
      return { ok: true, message: `${selectedApplicationIds.length}명의 게스트를 선정했어요. 입금 확인 후 참석 확정으로 표시됩니다.` };
    } catch (error) {
      await refresh();
      return { ok: false, message: getGuestFinalizeErrorMessage(error) };
    } finally {
      endSaving();
    }
  };

  const decideShared = async (application, action) => {
    if (application?.application_source !== "shared_invite") return { ok: false, message: "공유 초대 참가 확인 요청만 처리할 수 있어요." };
    if (!beginSaving()) return { ok: false, message: "처리 중인 참가 확인 요청이 있어요." };
    try {
      await decideSharedGuestApplication({ applicationId: application.id, action, expectedVersion: application.request_version });
      await refresh();
      const successMessage = { approve: "초대 대상 확인·승인을 완료했어요.", reject: "참가 확인 요청을 거절했어요.", revoke: "참가 승인을 철회했어요." };
      return { ok: true, message: successMessage[action] };
    } catch (error) {
      await refresh();
      const message = String(error?.message || "");
      if (error?.code === "PT409" || message.includes("STALE")) return { ok: false, message: "신청 상태가 바뀌었어요. 최신 상태를 다시 확인해주세요." };
      if (error?.code === "55000" || message.includes("ACTIVE_MATCH")) return { ok: false, message: "진행 중인 경기 참가자는 승인을 철회할 수 없어요." };
      if (error?.code === "42501") return { ok: false, message: "운영진 권한을 확인해주세요." };
      return { ok: false, message: "참가 확인 요청을 처리하지 못했어요. 현재 상태를 확인해주세요." };
    } finally {
      endSaving();
    }
  };

  return { meeting, applications, ownApplication, feeSetting, loading, saving, errorMessage, refresh, apply, cancel, changeStatus, finalizeSelection, decideShared };
}

export function getGuestStatusErrorMessage(error) {
  const message = String(error?.message || "");
  if (message.includes("meeting capacity reached")) return "잔여 자리가 없어 승인할 수 없어요.";
  if (message.includes("fee settings required for meeting month")) return "승인할 정모 월의 회비 설정이 필요해요. 회비 관리에서 해당 월의 게스트비를 먼저 설정해주세요.";
  return "신청 상태를 변경하지 못했어요. 권한과 현재 상태를 확인해주세요.";
}

export function getGuestFinalizeErrorMessage(error) {
  const message = String(error?.message || "");
  if (message.includes("meeting capacity reached") || message.includes("capacity")) return "잔여석보다 많은 게스트를 선정할 수 없어요.";
  if (message.includes("fee settings required for meeting month")) return "선정할 정모 월의 게스트비 설정이 필요해요. 회비 관리에서 해당 월의 게스트비를 먼저 설정해주세요.";
  if (message.includes("waiting") || message.includes("stale")) return "대기 신청 상태가 바뀌었어요. 새로고침 후 다시 확인해주세요.";
  return "게스트 선정을 완료하지 못했어요. 권한과 대기 상태를 확인해주세요.";
}
