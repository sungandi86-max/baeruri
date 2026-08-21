import { useCallback, useEffect, useRef, useState } from "react";
import { createMemberAvatarUrl } from "../lib/memberAvatars";
import { adaptSupabaseMember } from "../lib/memberAdapter";
import { isSupabaseConfigured, supabase } from "../lib/supabase";

export function useSupabaseAuth() {
  const [session, setSession] = useState(undefined);
  const [memberRow, setMemberRow] = useState(null);
  const [currentMember, setCurrentMember] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const memberLoadId = useRef(0);

  const loadMember = useCallback(async (authUser) => {
    const loadId = ++memberLoadId.current;
    if (!supabase || !authUser) {
      setMemberRow(null);
      setCurrentMember(null);
      return;
    }
    const { data, error } = await supabase
      .from("members")
      .select("id, auth_user_id, name, level, birth_year, avatar_path, member_type, sponsor_type, role, approval_status, status, approved_at, withdrawn_at, created_at, updated_at")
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
    try { await loadMember(session.user); }
    catch { setErrorMessage("회원 정보를 불러오지 못했어요. 잠시 후 다시 시도해주세요."); }
  }, [loadMember, session]);

  useEffect(() => {
    if (!supabase) {
      setSession(null);
      setLoading(false);
      return undefined;
    }
    let active = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) {
        setErrorMessage("로그인 상태를 확인하지 못했어요. 잠시 후 다시 시도해주세요.");
        setLoading(false);
        return;
      }
      setSession(data.session || null);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (active) setSession(nextSession || null);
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
      setMemberRow(null);
      setCurrentMember(null);
      setLoading(false);
      return () => { active = false; };
    }
    setLoading(true);
    loadMember(session.user)
      .catch(() => { if (active) setErrorMessage("회원 정보를 불러오지 못했어요. 잠시 후 다시 시도해주세요."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [loadMember, session]);

  const signInWithKakao = async () => {
    setErrorMessage("");
    if (!supabase) {
      setErrorMessage("Supabase 연결 정보가 설정되지 않았어요.");
      return;
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "kakao",
      options: {
        redirectTo: `${window.location.origin}/`,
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
    setSession(null);
    setMemberRow(null);
    setCurrentMember(null);
  };

  return {
    configured: isSupabaseConfigured,
    session: session || null,
    authUser: session?.user || null,
    memberRow,
    currentMember,
    loading,
    errorMessage,
    setErrorMessage,
    signInWithKakao,
    signOut,
    refreshMember,
  };
}
