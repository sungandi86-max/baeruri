import { useCallback, useEffect, useRef, useState } from "react";
import { createMemberAvatarUrl } from "../lib/memberAvatars";
import { adaptSupabaseMember } from "../lib/memberAdapter";
import { fetchApprovedMembers } from "../services/members";

export function useSupabaseMembers({ enabled, currentAuthUserId }) {
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(Boolean(enabled));
  const [errorMessage, setErrorMessage] = useState("");
  const requestId = useRef(0);

  const refresh = useCallback(async () => {
    const currentRequestId = ++requestId.current;
    if (!enabled) {
      setMembers([]);
      setLoading(false);
      setErrorMessage("");
      return;
    }
    setLoading(true);
    setErrorMessage("");
    try {
      const rows = await fetchApprovedMembers();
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
        setMembers([]);
        setErrorMessage("승인 회원 목록을 불러오지 못했어요. 기존 저장 목록을 표시합니다.");
      }
    } finally {
      if (currentRequestId === requestId.current) setLoading(false);
    }
  }, [currentAuthUserId, enabled]);

  useEffect(() => {
    void refresh();
    return () => { requestId.current += 1; };
  }, [refresh]);

  return { members, loading, errorMessage, refresh };
}
