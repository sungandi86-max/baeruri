import { useCallback, useEffect, useRef, useState } from "react";
import { guestInviteRedirect } from "../utils/guestInviteRoute";
import { createMemberAvatarUrl } from "../lib/memberAvatars";
import { adaptSupabaseMember } from "../lib/memberAdapter";
import { isSupabaseConfigured, supabase } from "../lib/supabase";

export function useSupabaseAuth() {
  const [session, setSession] = useState(undefined);
  const [memberRow, setMemberRow] = useState(null);
  const [currentMember, setCurrentMember] = useState(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshingMember, setRefreshingMember] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const memberLoadId = useRef(0);
  const loadedAuthUserId = useRef(null);

  const loadMember = useCallback(async (authUser) => {
    const loadId = ++memberLoadId.current;
    if (!supabase || !authUser) {
      setMemberRow(null);
      setCurrentMember(null);
      return;
    }
    const { data, error } = await supabase
      .from("members")
      .select("id, auth_user_id, name, level, birth_date, birth_year, gender, avatar_path, referral_source, referral_source_detail, member_type, sponsor_type, role, approval_status, status, approved_at, withdrawn_at, member_manage, attendance_manage, fee_manage, guest_payment_manage, qa_role_switch, created_at, updated_at")
      .eq("auth_user_id", authUser.id)
      .maybeSingle();
    if (error) throw error;
    if (loadId !== memberLoadId.current) return;
    setMemberRow(data || null);
    if (!data) {
      setCurrentMember(null);
      return;
    }
    let avatarUrl = "";
    if (data.avatar_path) {
      try { avatarUrl = await createMemberAvatarUrl(data.avatar_path); }
      catch { avatarUrl = ""; }
    }
    if (loadId !== memberLoadId.current) return;
    setCurrentMember(adaptSupabaseMember(data, avatarUrl));
  }, []);

  const refreshMember = useCallback(async () => {
    if (!session?.user) return;
    setErrorMessage("");
    setRefreshingMember(true);
    try { await loadMember(session.user); }
    catch { setErrorMessage("회원 정보를 불러오지 못했어요. 잠시 후 다시 시도해주세요."); }
    finally { setRefreshingMember(false); }
  }, [loadMember, session]);

  useEffect(() => {
    if (!supabase) {
      setSession(null);
      setInitialLoading(false);
      return undefined;
    }
    let active = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) {
        setErrorMessage("로그인 상태를 확인하지 못했어요. 잠시 후 다시 시도해주세요.");
        setInitialLoading(false);
        return;
      }
      setSession(data.session || null);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return;
      const nextAuthUserId = nextSession?.user?.id || null;
      const isNewUser = Boolean(nextAuthUserId && loadedAuthUserId.current !== nextAuthUserId);
      if (event === "SIGNED_OUT" || !nextAuthUserId) {
        loadedAuthUserId.current = null;
      } else if (isNewUser) {
        setInitialLoading(true);
      }
      setSession(nextSession || null);
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    let active = true;
    setErrorMessage("");
    if (session === undefined) return () => { active = false; };
    if (!session?.user) {
      memberLoadId.current += 1;
      loadedAuthUserId.current = null;
      setMemberRow(null);
      setCurrentMember(null);
      setRefreshingMember(false);
      setInitialLoading(false);
      return () => { active = false; };
    }
    const isInitialUserLoad = loadedAuthUserId.current !== session.user.id;
    if (isInitialUserLoad) {
      setMemberRow(null);
      setCurrentMember(null);
      setInitialLoading(true);
    } else {
      setRefreshingMember(true);
    }
    loadMember(session.user)
      .catch(() => { if (active) setErrorMessage("회원 정보를 불러오지 못했어요. 잠시 후 다시 시도해주세요."); })
      .finally(() => {
        if (!active) return;
        loadedAuthUserId.current = session.user.id;
        setInitialLoading(false);
        setRefreshingMember(false);
      });
    return () => { active = false; };
  }, [loadMember, session]);

  const signInWithKakao = async (options = {}) => {
    setErrorMessage("");
    if (!supabase) {
      setErrorMessage("Supabase 연결 정보가 설정되지 않았어요.");
      return;
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "kakao",
      options: {
        redirectTo: guestInviteRedirect(window.location.origin, options.returnPath),
        scopes: "profile_nickname profile_image",
      },
    });
    if (error) setErrorMessage("카카오 로그인을 시작하지 못했어요. 잠시 후 다시 시도해주세요.");
  };

  const signOut = async () => {
    setErrorMessage("");
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) {
      setErrorMessage("로그아웃하지 못했어요. 잠시 후 다시 시도해주세요.");
      return;
    }
    memberLoadId.current += 1;
    loadedAuthUserId.current = null;
    setSession(null);
    setMemberRow(null);
    setCurrentMember(null);
    setRefreshingMember(false);
    setInitialLoading(false);
  };

  return {
    configured: isSupabaseConfigured,
    session: session || null,
    authUser: session?.user || null,
    memberRow,
    currentMember,
    initialLoading,
    refreshingMember,
    errorMessage,
    setErrorMessage,
    signInWithKakao,
    signOut,
    refreshMember,
  };
}
