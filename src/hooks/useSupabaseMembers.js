import { useCallback, useEffect, useRef, useState } from "react";
import { createMemberAvatarUrl } from "../lib/memberAvatars";
import { adaptSupabaseMember, getDatabaseMemberType, getDatabaseRole } from "../lib/memberAdapter";
import { fetchApprovedMembers, transferClubLeader as transferClubLeaderRequest, updateApprovedMemberRole, updateApprovedMemberType, updateApprovedGuestAgeGroup, expelApprovedMember } from "../services/members";

export function useSupabaseMembers({ enabled, currentAuthUserId, managementMode = false, onCurrentMemberRefresh = null }) {
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(Boolean(enabled));
  const [errorMessage, setErrorMessage] = useState("");
  const [mutationErrorMessage, setMutationErrorMessage] = useState("");
  const [savingMemberIds, setSavingMemberIds] = useState([]);
  const [savingRoleMemberIds, setSavingRoleMemberIds] = useState([]);
  const [expellingMemberIds, setExpellingMemberIds] = useState([]);
  const [savingGuestAgeIds, setSavingGuestAgeIds] = useState([]);
  const [transferringLeaderMemberIds, setTransferringLeaderMemberIds] = useState([]);
  const requestId = useRef(0);

  const loadMembers = useCallback(async ({ preserveMembersOnError = false } = {}) => {
    const currentRequestId = ++requestId.current;
    if (!enabled) {
      setMembers([]);
      setLoading(false);
      setErrorMessage("");
      setMutationErrorMessage("");
      return;
    }
    setLoading(true);
    setErrorMessage("");
    try {
      const rows = await fetchApprovedMembers({ managementMode });
      const adapted = await Promise.all(rows.map(async (row) => {
        let avatarUrl = "";
        if (row.avatar_path) {
          try { avatarUrl = await createMemberAvatarUrl(row.avatar_path); }
          catch { avatarUrl = ""; }
        }
        return adaptSupabaseMember(row, avatarUrl, currentAuthUserId);
      }));
      if (currentRequestId === requestId.current) setMembers(adapted);
    } catch {
      if (currentRequestId === requestId.current) {
        if (!preserveMembersOnError) setMembers([]);
        setErrorMessage("승인 회원 목록을 불러오지 못했어요. 기존 저장 목록을 표시합니다.");
      }
    } finally {
      if (currentRequestId === requestId.current) setLoading(false);
    }
  }, [currentAuthUserId, enabled, managementMode]);

  const refresh = useCallback(() => loadMembers(), [loadMembers]);

  const updateMemberType = useCallback(async (memberId, memberType) => {
    const memberKey = String(memberId);
    setSavingMemberIds((current) => current.includes(memberKey) ? current : [...current, memberKey]);
    setMutationErrorMessage("");
    try {
      const updatedRow = await updateApprovedMemberType(memberId, getDatabaseMemberType(memberType));
      setMembers((current) => current.map((member) => String(member.id) === memberKey
        ? adaptSupabaseMember(updatedRow, member.profileImage || member.avatarUrl || "", currentAuthUserId)
        : member));
      await loadMembers({ preserveMembersOnError: true });
    } catch {
      setMutationErrorMessage("회원 유형을 변경하지 못했어요. 권한과 연결 상태를 확인해주세요.");
    } finally {
      setSavingMemberIds((current) => current.filter((id) => id !== memberKey));
    }
  }, [currentAuthUserId, loadMembers]);

  const updateMemberRole = useCallback(async (memberId, role) => {
    const memberKey = String(memberId);
    setSavingRoleMemberIds((current) => current.includes(memberKey) ? current : [...current, memberKey]);
    setMutationErrorMessage("");
    try {
      const updatedRow = await updateApprovedMemberRole(memberId, getDatabaseRole(role));
      setMembers((current) => current.map((member) => String(member.id) === memberKey
        ? adaptSupabaseMember(updatedRow, member.profileImage || member.avatarUrl || "", currentAuthUserId)
        : member));
      await loadMembers({ preserveMembersOnError: true });
      return updatedRow;
    } catch {
      setMutationErrorMessage("앱 권한을 변경하지 못했어요. 운영진 권한, 대상 상태와 연결을 확인해주세요.");
      return null;
    } finally {
      setSavingRoleMemberIds((current) => current.filter((id) => id !== memberKey));
    }
  }, [currentAuthUserId, loadMembers]);

  const expelMember = useCallback(async (memberId) => {
    const key = String(memberId);
    setExpellingMemberIds((current) => current.includes(key) ? current : [...current, key]);
    setMutationErrorMessage("");
    try {
      await expelApprovedMember(memberId);
      setMembers((current) => current.filter((member) => String(member.id) !== key));
      await loadMembers({ preserveMembersOnError: true });
      return true;
    } catch (error) {
      const detail = String(error?.message || "");
      const message = detail.includes("active game") ? "진행 중인 경기를 종료하거나 취소한 뒤 강퇴해주세요."
        : detail.includes("club leader") ? "모임장은 다른 운영진에게 모임장 권한을 이전한 뒤 강퇴할 수 있어요."
        : detail.includes("cannot expel yourself") ? "본인은 강퇴할 수 없어요."
        : "강퇴하지 못했어요. 권한과 회원 상태를 다시 확인해주세요.";
      setMutationErrorMessage(message);
      return false;
    } finally {
      setExpellingMemberIds((current) => current.filter((id) => id !== key));
    }
  }, [loadMembers]);

  const updateGuestAgeGroup = useCallback(async (memberId, ageGroup) => {
    const memberKey = String(memberId);
    setSavingGuestAgeIds((current) => current.includes(memberKey) ? current : [...current, memberKey]);
    setMutationErrorMessage("");
    try {
      const updated = await updateApprovedGuestAgeGroup(memberId, ageGroup);
      setMembers((current) => current.map((member) => String(member.id) === memberKey
        ? { ...member, guestAgeGroup: updated.guest_age_group, supabaseMember: updated }
        : member));
      return true;
    } catch {
      setMutationErrorMessage("게스트 연령대를 저장하지 못했어요. 권한과 연결 상태를 확인해주세요.");
      return false;
    } finally {
      setSavingGuestAgeIds((current) => current.filter((id) => id !== memberKey));
    }
  }, []);

  const transferClubLeader = useCallback(async (memberId) => {
    const memberKey = String(memberId);
    setTransferringLeaderMemberIds((current) => current.includes(memberKey) ? current : [...current, memberKey]);
    setMutationErrorMessage("");
    try {
      const updatedRow = await transferClubLeaderRequest(memberId);
      await loadMembers({ preserveMembersOnError: true });
      await onCurrentMemberRefresh?.();
      return updatedRow;
    } catch {
      setMutationErrorMessage("대표 모임장을 변경하지 못했어요. 대상이 승인된 활동 운영진인지 확인해주세요.");
      return null;
    } finally {
      setTransferringLeaderMemberIds((current) => current.filter((id) => id !== memberKey));
    }
  }, [loadMembers, onCurrentMemberRefresh]);

  useEffect(() => {
    void refresh();
    return () => { requestId.current += 1; };
  }, [refresh]);

  return {
    members,
    loading,
    errorMessage,
    mutationErrorMessage,
    savingMemberIds,
    savingRoleMemberIds,
    expellingMemberIds,
    savingGuestAgeIds,
    transferringLeaderMemberIds,
    refresh,
    updateMemberType,
    updateMemberRole,
    expelMember,
    updateGuestAgeGroup,
    transferClubLeader,
  };
}

