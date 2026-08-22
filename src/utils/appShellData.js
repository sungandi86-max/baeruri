export function getPrimaryEvent(events) {
  const sorted = [...events].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  return sorted.find((event) => event.date >= today) || sorted.at(-1);
}

export function mergeAuthenticatedMember(members, authMember, preferExisting = false) {
  if (!authMember) return members;
  const existingIndex = members.findIndex((member) => String(member.id) === String(authMember.id) || (member.authUserId && member.authUserId === authMember.authUserId));
  if (existingIndex < 0) return [authMember, ...members];
  return members.map((member, index) => {
    if (index !== existingIndex) return member;
    if (!preferExisting) return { ...member, ...authMember };
    return {
      ...authMember,
      ...member,
      authUserId: member.authUserId || authMember.authUserId,
      isCurrentUser: true,
    };
  });
}

export function mergeAttendanceVotes(legacyVotes, attendanceVotes) {
  const merged = { ...(legacyVotes || {}) };
  Object.entries(attendanceVotes || {}).forEach(([meetingId, meetingVotes]) => {
    merged[meetingId] = { ...(merged[meetingId] || {}), ...meetingVotes };
  });
  return merged;
}

export function mergeAttendanceStatus(legacyAttendance, canonicalAttendance) {
  const merged = { ...(legacyAttendance || {}) };
  Object.entries(canonicalAttendance || {}).forEach(([key, value]) => {
    if (value) merged[key] = value;
    else delete merged[key];
  });
  return merged;
}
