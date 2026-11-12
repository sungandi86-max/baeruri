import React, { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import { MemberProfileForm } from "./MemberProfileForm";
import { AuthStatusScreen } from "./AuthStatusScreen";
import { AppShell } from "../layout/AppShell";
import { hasRequiredMemberProfile } from "../../utils/identity";

function ScopedGuestRedirect() {
  useEffect(() => { window.location.replace('/guest/meetings'); }, []);
  return <AuthStatusScreen mode="loading" />;
}

export function AuthGate({ auth }) {
  const [guestCheck,setGuestCheck] = useState({userId:null,value:null,error:false});
  useEffect(()=>{
    let active=true;
    if(!auth.authUser || auth.memberRow?.approval_status==='approved') return ()=>{active=false;};
    setGuestCheck({userId:auth.authUser.id,value:null,error:false});
    supabase?.rpc('is_meeting_invite_guest').then(({data,error})=>{
      if(active)setGuestCheck({userId:auth.authUser.id,value:data===true,error:Boolean(error)});
    });
    return ()=>{active=false;};
  },[auth.authUser?.id,auth.memberRow?.approval_status]);

  if (auth.initialLoading) return <AuthStatusScreen mode="loading" />;

  if (!auth.session) {
    return (
      <AuthStatusScreen
        mode="signedOut"
        configured={auth.configured}
        errorMessage={auth.errorMessage}
        onPrimary={auth.signInWithKakao}
      />
    );
  }

  if (auth.errorMessage && !auth.memberRow) {
    return <AuthStatusScreen mode="error" errorMessage={auth.errorMessage} onPrimary={auth.refreshMember} onSignOut={auth.signOut} />;
  }

  if (auth.memberRow?.approval_status !== "approved") {
    if (guestCheck.userId !== auth.authUser?.id || guestCheck.value === null) return <AuthStatusScreen mode="loading" />;
    if (guestCheck.error) return <AuthStatusScreen mode="error" errorMessage="계정 접근 범위를 확인하지 못했어요. 새로고침해주세요." onSignOut={auth.signOut} />;
    if (guestCheck.value) return <ScopedGuestRedirect />;
  }

  if (!auth.memberRow) {
    return <MemberProfileForm authUser={auth.authUser} onSubmitted={auth.refreshMember} onSignOut={auth.signOut} />;
  }

  if (auth.memberRow.approval_status === "pending") {
    if (!hasRequiredMemberProfile(auth.currentMember, { requireExtended: true, requireReferral: true }) || !auth.currentMember?.avatarPath) {
      return <MemberProfileForm authUser={auth.authUser} existingMember={auth.currentMember} onSubmitted={auth.refreshMember} onSignOut={auth.signOut} />;
    }
    return <AuthStatusScreen mode="pending" onSignOut={auth.signOut} />;
  }

  if (auth.memberRow.approval_status === "rejected") {
    return <AuthStatusScreen mode="rejected" onSignOut={auth.signOut} />;
  }

  if (auth.memberRow.approval_status !== "approved") {
    return <AuthStatusScreen mode="error" errorMessage="회원 승인 상태를 확인하지 못했어요." onSignOut={auth.signOut} />;
  }

  return <AppShell authMember={auth.currentMember} onRefreshAuthMember={auth.refreshMember} onSignOut={auth.signOut} />;
}
