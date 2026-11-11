import React, { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import { MemberProfileForm } from "./MemberProfileForm";
import { AuthStatusScreen } from "./AuthStatusScreen";
import { AppShell } from "../layout/AppShell";
import { hasRequiredMemberProfile } from "../../utils/identity";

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
    if (guestCheck.value) return <main className="mx-auto max-w-xl space-y-4 p-6"><h1 className="text-2xl font-semibold">정모 한정 게스트 계정</h1><p className="text-sm leading-6">운영진에게 받은 초대 링크에서 신청 상태와 본인 코트를 확인해주세요. 회원 가입이나 다른 정모 접근 권한은 부여되지 않습니다.</p><button className="min-h-12 px-4 underline" onClick={auth.signOut}>로그아웃</button></main>;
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
