import React from "react";
import { useSupabaseAuth } from "../../hooks/useSupabaseAuth";
import { MemberProfileForm } from "./MemberProfileForm";
import { AuthStatusScreen } from "./AuthStatusScreen";
import { AppShell } from "../layout/AppShell";
import { hasRequiredMemberProfile } from "../../utils/identity";

export function AuthGate() {
  const auth = useSupabaseAuth();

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
