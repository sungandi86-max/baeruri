import { useCallback, useEffect, useRef, useState } from "react";
import { createMemberAvatarUrl } from "../lib/memberAvatars";
import { supabase } from "../lib/supabase";

export function usePendingMembers(enabled) {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const requestId = useRef(0);

  const refresh = useCallback(async () => {
    const currentRequestId = ++requestId.current;
    if (!supabase || !enabled) {
      setRequests([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMessage("");
    const { data, error } = await supabase
      .from("members")
      .select("id, auth_user_id, name, level, birth_date, birth_year, gender, avatar_path, referral_source, referral_source_detail, member_type, approval_status, created_at")
      .eq("approval_status", "pending")
      .order("created_at", { ascending: true });
    if (currentRequestId !== requestId.current) return;
    if (error) {
      setErrorMessage("가입 승인 목록을 불러오지 못했어요.");
      setLoading(false);
      return;
    }
    const withAvatars = await Promise.all((data || []).map(async (request) => {
      if (!request.avatar_path) return { ...request, avatarUrl: "" };
      try { return { ...request, avatarUrl: await createMemberAvatarUrl(request.avatar_path) }; }
      catch { return { ...request, avatarUrl: "" }; }
    }));
    if (currentRequestId !== requestId.current) return;
    setRequests(withAvatars);
    setLoading(false);
  }, [enabled]);

  useEffect(() => {
    void refresh();
    return () => { requestId.current += 1; };
  }, [refresh]);

  return { requests, loading, errorMessage, refresh };
}
