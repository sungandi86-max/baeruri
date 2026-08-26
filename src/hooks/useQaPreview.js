import { useEffect, useState } from "react";
import { isStaffRole, normalizeUserRoles } from "../constants/roles";
import { QA_PREVIEW_MODE, getQaPreviewView } from "../constants/qaPreview";
import { getWritePermissions } from "../components/layout/appShellPermissions";

export function useQaPreview({ authMember, legacyRoles, onSignOut, setActiveTab }) {
  const actualRoles = normalizeUserRoles(authMember?.role || legacyRoles);
  const actualIsStaff = isStaffRole(actualRoles);
  const actualPermissions = getWritePermissions(authMember, actualIsStaff);
  const [mode, setMode] = useState(QA_PREVIEW_MODE.actual);
  const preview = getQaPreviewView({ mode, actualMember: authMember, actualRoles, actualPermissions });

  useEffect(() => setMode(QA_PREVIEW_MODE.actual), [authMember?.authUserId]);
  useEffect(() => {
    if (!authMember?.qaRoleSwitch && mode !== QA_PREVIEW_MODE.actual) setMode(QA_PREVIEW_MODE.actual);
  }, [authMember?.qaRoleSwitch, mode]);

  const changeMode = (nextMode) => {
    const next = getQaPreviewView({ mode: nextMode, actualMember: authMember, actualRoles, actualPermissions });
    setMode(next.mode);
    setActiveTab("홈");
  };
  const signOut = async () => {
    setMode(QA_PREVIEW_MODE.actual);
    await onSignOut?.();
  };

  return { actualRoles, actualIsStaff, actualPermissions, mode, preview, changeMode, signOut };
}
