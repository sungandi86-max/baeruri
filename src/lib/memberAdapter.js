const ROLE_MAP = {
  member: ["회원"],
  operator: ["운영진"],
  representative_operator: ["운영진"],
};

const ROLE_DB_MAP = {
  회원: "member",
  운영진: "operator",
};

const MEMBER_TYPE_MAP = {
  guest: "게스트",
  sponsor: "스폰",
  non_sponsor: "미스폰",
};

const MEMBER_TYPE_DB_MAP = {
  게스트: "guest",
  스폰: "sponsor",
  미스폰: "non_sponsor",
};

const GENDER_MAP = {
  female: "여",
  male: "남",
};

const PERMISSION_DB_MAP = {
  memberManage: "member_manage",
  attendanceManage: "attendance_manage",
  feeManage: "fee_manage",
  guestPaymentManage: "guest_payment_manage",
};

export function getLegacyRoles(role) {
  return ROLE_MAP[role] || ROLE_MAP.member;
}

export function getDatabaseRole(role) {
  const databaseRole = ROLE_DB_MAP[role];
  if (!databaseRole) throw new Error("INVALID_MEMBER_ROLE");
  return databaseRole;
}

export function getLegacyMemberType(memberType) {
  return MEMBER_TYPE_MAP[memberType] || "게스트";
}

export function getDatabaseMemberType(memberType) {
  return MEMBER_TYPE_DB_MAP[memberType] || "guest";
}

export function adaptSupabaseMember(member, avatarUrl = "", currentAuthUserId = member?.auth_user_id) {
  if (!member) return null;
  const memberType = getLegacyMemberType(member.member_type || member.sponsor_type);
  return {
    id: member.id,
    authUserId: member.auth_user_id,
    name: member.name,
    nick: member.nickname || "",
    level: member.level || "",
    guestAgeGroup: member.guest_age_group || "",
    guestMeetingId: member.guest_meeting_id || null,
    birthDate: member.birth_date || "",
    birthYear: member.birth_date ? String(member.birth_date).slice(0, 4) : member.birth_year ? String(member.birth_year) : "",
    birth: member.birth_date ? formatBirthDate(member.birth_date) : member.birth_year ? String(member.birth_year) : "",
    gender: GENDER_MAP[member.gender] || "",
    genderCode: member.gender || "",
    avatarPath: member.avatar_path || "",
    profileImage: avatarUrl,
    referralSource: member.referral_source || "",
    referralSourceDetail: member.referral_source_detail || "",
    memberType,
    feeType: memberType,
    role: getLegacyRoles(member.role),
    isRepresentativeOperator: member.role === "representative_operator",
    status: member.status === "withdrawn" ? "탈퇴" : member.status === "leave" ? "휴회" : "활동중",
    approvalStatus: member.approval_status,
    permissions: adaptMemberPermissions(member),
    qaRoleSwitch: Boolean(member.qa_role_switch),
    isCurrentUser: Boolean(currentAuthUserId && member.auth_user_id === currentAuthUserId),
    supabaseMember: member,
  };
}

export function adaptMemberPermissions(member) {
  return Object.fromEntries(
    Object.entries(PERMISSION_DB_MAP).map(([frontendKey, databaseKey]) => [
      frontendKey,
      Boolean(member?.[databaseKey]),
    ]),
  );
}

function formatBirthDate(value) {
  const [year, month, day] = String(value).split("-");
  return year && month && day ? `${year}.${month}.${day}` : String(value || "");
}
