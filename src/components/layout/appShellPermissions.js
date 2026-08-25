const DEFAULT_WRITE_PERMISSIONS = Object.freeze({
  memberManage: false,
  attendanceManage: false,
  feeManage: false,
  guestPaymentManage: false,
});

export function getWritePermissions(authMember, isStaff) {
  if (authMember) return { ...DEFAULT_WRITE_PERMISSIONS, ...(authMember?.permissions || {}) };
  return {
    memberManage: isStaff,
    attendanceManage: isStaff,
    feeManage: isStaff,
    guestPaymentManage: isStaff,
  };
}
