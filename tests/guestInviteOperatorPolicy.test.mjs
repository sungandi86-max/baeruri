import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(
  new URL("../supabase/migrations/20261110235405_meeting_guest_invitations.sql", import.meta.url),
  "utf8",
);
const permissionMigration = readFileSync(
  new URL("../supabase/migrations/20260821023836_prepare_members_for_kakao_auth.sql", import.meta.url),
  "utf8",
);
const guestScreen = readFileSync(
  new URL("../src/components/screens/guest/SupabaseGuestRecruitment.jsx", import.meta.url),
  "utf8",
);

function functionBody(name) {
  const match = migration.match(new RegExp(`create function public\\.${name}\\b[\\s\\S]*?end \\$\\$;`, "i"));
  assert.ok(match, `${name} must exist in the pending guest migration`);
  return match[0];
}

test("all approved active operator roles share guest invite management", () => {
  assert.match(permissionMigration, /role in \('operator', 'representative_operator'\)/);
  for (const name of ["create_meeting_guest_invite", "revoke_meeting_guest_invite", "list_meeting_guest_invites"]) {
    const body = functionBody(name);
    assert.match(body, /public\.is_baeruri_operator\(\)/);
    assert.doesNotMatch(body, /has_baeruri_permission\('attendance_manage'\)/);
  }
  assert.match(guestScreen, /const canManageGuestInvites = adminMode/);
  assert.match(guestScreen, /\["operator", "representative_operator"\]\.includes\(currentMember\?\.supabaseMember\?\.role\)/);
  assert.match(guestScreen, /\{canManageGuestInvites \? <MeetingGuestInviteManager/);
  assert.doesNotMatch(guestScreen, /adminMode && currentMember\?\.permissions\?\.attendanceManage \? <MeetingGuestInviteManager/);
});

test("guest invite mutations retain server denial and minimal actor audit", () => {
  assert.match(migration, /GUEST_INVITE_OPERATOR_REQUIRED[^;]+errcode='42501'/);
  assert.match(migration, /revoked_by uuid references public\.members\(id\)/);
  assert.match(functionBody("revoke_meeting_guest_invite"), /revoked_by=coalesce\(revoked_by,public\.current_member_id\(\)\)/);
  assert.match(migration, /revoke all on function public\.create_meeting_guest_invite[\s\S]+from public,anon,authenticated/);
});
