import { useEffect, useState } from "react";
import { isStaffRole, normalizeUserRoles } from "../constants/roles";
import { QA_PREVIEW_MODE, getQaPreviewView } from "../constants/qaPreview";
import { getWritePermissions } from "../components/layout/appShellPermissions";

export function useQaPreview({ authMember, legacyRoles, onSignOut, setActiveTab }) {
  const actualRoles = normalizeUserRoles(authMember?.role || legacyRoles);
  const actualIsStaff = isStaffRole(actualRoles);
  const actualPermissions = getWritePermissions(authMember, actualIsStaff);
  const [mode, setMode] = useState(QA_PREVIEW_MODE.actual);
  const [surface, setSurface] = useState("screen");
  const preview = getQaPreviewView({ mode, actualMember: authMember, actualRoles, actualPermissions });

  useEffect(() => {
    setMode(QA_PREVIEW_MODE.actual);
    setSurface("screen");
  }, [authMember?.authUserId]);
  useEffect(() => {
    if (!authMember?.qaRoleSwitch && mode !== QA_PREVIEW_MODE.actual) setMode(QA_PREVIEW_MODE.actual);
  }, [authMember?.qaRoleSwitch, mode]);

  const changeMode = (nextMode, targetTab = "홈") => {
    const next = getQaPreviewView({ mode: nextMode, actualMember: authMember, actualRoles, actualPermissions });
    setMode(next.mode);
    setSurface(next.mode !== QA_PREVIEW_MODE.actual && targetTab === "마이페이지" ? "profile" : "screen");
    setActiveTab(next.mode === QA_PREVIEW_MODE.actual ? "홈" : targetTab);
  };
  const leaveProfile = (targetTab = "더보기") => {
    setSurface("screen");
    setActiveTab(targetTab);
  };
  const signOut = async () => {
    setMode(QA_PREVIEW_MODE.actual);
    setSurface("screen");
    await onSignOut?.();
  };

  return { actualRoles, actualIsStaff, actualPermissions, mode, surface, preview, changeMode, leaveProfile, signOut };
}
