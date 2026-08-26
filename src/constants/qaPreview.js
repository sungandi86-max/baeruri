import { CLUB_LEADER_ROLE, MEMBER_ROLE, OPERATOR_ROLE } from "./roles";

const NO_PERMISSIONS = Object.freeze({ memberManage: false, attendanceManage: false, feeManage: false, guestPaymentManage: false });

export const QA_PREVIEW_MODE = Object.freeze({
  actual: "actual",
  guest: "guest",
  member: "member",
  operator: "operator",
  memberManager: "member-manager",
  attendanceManager: "attendance-manager",
  feeManager: "fee-manager",
  guestPaymentManager: "guest-payment-manager",
  fullOperator: "full-operator",
  representativeOperator: "representative-operator",
});

export const QA_PREVIEW_GROUPS = Object.freeze([
  { id: "member-views", title: "사용자 화면", options: [
    { mode: QA_PREVIEW_MODE.guest, label: "게스트로 보기" },
    { mode: QA_PREVIEW_MODE.member, label: "정회원으로 보기" },
    { mode: QA_PREVIEW_MODE.operator, label: "운영진으로 보기" },
  ] },
  { id: "management-views", title: "관리 권한 화면", options: [
    { mode: QA_PREVIEW_MODE.memberManager, label: "회원관리자로 보기" },
    { mode: QA_PREVIEW_MODE.attendanceManager, label: "출석관리자로 보기" },
    { mode: QA_PREVIEW_MODE.feeManager, label: "회비관리자로 보기" },
    { mode: QA_PREVIEW_MODE.guestPaymentManager, label: "게스트 입금관리자로 보기" },
    { mode: QA_PREVIEW_MODE.fullOperator, label: "전체 권한 운영진으로 보기" },
    { mode: QA_PREVIEW_MODE.representativeOperator, label: "대표운영자로 보기" },
  ] },
]);

export const QA_PROFILE_PREVIEW_OPTIONS = Object.freeze(
  QA_PREVIEW_GROUPS.flatMap((group) => group.options.map((option) => ({
    mode: option.mode,
    label: `${getQaPreviewLabel(option.mode)} 마이페이지`,
  }))),
);

export function getQaPreviewLabel(mode) {
  if (mode === QA_PREVIEW_MODE.guest) return "게스트";
  if (mode === QA_PREVIEW_MODE.member) return "정회원";
  if (mode === QA_PREVIEW_MODE.operator) return "운영진";
  if (mode === QA_PREVIEW_MODE.memberManager) return "회원관리자";
  if (mode === QA_PREVIEW_MODE.attendanceManager) return "출석관리자";
  if (mode === QA_PREVIEW_MODE.feeManager) return "회비관리자";
  if (mode === QA_PREVIEW_MODE.guestPaymentManager) return "게스트 입금관리자";
  if (mode === QA_PREVIEW_MODE.fullOperator) return "전체 권한 운영진";
  if (mode === QA_PREVIEW_MODE.representativeOperator) return "대표운영자";
  return "실제 권한";
}

export function getQaPreviewViewingLabel(mode) {
  const label = getQaPreviewLabel(mode);
  return [QA_PREVIEW_MODE.operator, QA_PREVIEW_MODE.fullOperator].includes(mode) ? `${label}으로` : `${label}로`;
}

export function getQaPreviewView({ mode, actualMember, actualRoles, actualPermissions = NO_PERMISSIONS }) {
  const safeMode = getSafeQaPreviewMode(mode, actualMember);
  if (safeMode === QA_PREVIEW_MODE.actual) {
    return { mode: safeMode, member: actualMember, roles: actualRoles, permissions: actualPermissions };
  }

  const memberView = safeMode === QA_PREVIEW_MODE.guest || safeMode === QA_PREVIEW_MODE.member;
  const memberType = safeMode === QA_PREVIEW_MODE.guest ? "게스트" : "스폰";
  const databaseMemberType = safeMode === QA_PREVIEW_MODE.guest ? "guest" : "sponsor";
  const representativeView = safeMode === QA_PREVIEW_MODE.representativeOperator;
  const roles = memberView ? [MEMBER_ROLE] : representativeView ? [CLUB_LEADER_ROLE] : [OPERATOR_ROLE];
  return {
    mode: safeMode,
    roles,
    permissions: getPreviewPermissions(safeMode),
    member: memberView ? {
      ...actualMember,
      memberType,
      feeType: memberType,
      role: roles,
      supabaseMember: {
        ...(actualMember?.supabaseMember || {}),
        member_type: databaseMemberType,
      },
    } : representativeView ? { ...actualMember, role: [CLUB_LEADER_ROLE], isRepresentativeOperator: true } : actualMember,
  };
}

export function getSafeQaPreviewMode(mode, actualMember) {
  if (!actualMember?.qaRoleSwitch) return QA_PREVIEW_MODE.actual;
  if (!Object.values(QA_PREVIEW_MODE).includes(mode)) return QA_PREVIEW_MODE.actual;
  return mode;
}

function getPreviewPermissions(mode) {
  if (mode === QA_PREVIEW_MODE.memberManager) return { ...NO_PERMISSIONS, memberManage: true };
  if (mode === QA_PREVIEW_MODE.attendanceManager) return { ...NO_PERMISSIONS, attendanceManage: true };
  if (mode === QA_PREVIEW_MODE.feeManager) return { ...NO_PERMISSIONS, feeManage: true };
  if (mode === QA_PREVIEW_MODE.guestPaymentManager) return { ...NO_PERMISSIONS, guestPaymentManage: true };
  if ([QA_PREVIEW_MODE.fullOperator, QA_PREVIEW_MODE.representativeOperator].includes(mode)) return { memberManage: true, attendanceManage: true, feeManage: true, guestPaymentManage: true };
  return { ...NO_PERMISSIONS };
}
