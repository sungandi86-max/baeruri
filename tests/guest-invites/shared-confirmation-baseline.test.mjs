import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const sharedSql = readFileSync(
  new URL("../../supabase/migrations/20261111121000_share_meeting_guest_invite.sql", import.meta.url),
  "utf8",
);

function functionBody(name) {
  const match = sharedSql.match(new RegExp(
    `create or replace function (?:public|baeruri_guest_private)\\.${name}\\([\\s\\S]*?end \\$\\$;`,
    "i",
  ));
  assert.ok(match, `missing baseline function ${name}`);
  return match[0];
}

test("deployed baseline already supports one shared link with independent Kakao admissions", () => {
  assert.match(sharedSql, /drop constraint if exists meeting_guest_admissions_invite_id_key/i);
  assert.match(sharedSql, /unique index meeting_guest_invites_one_active_per_meeting[\s\S]*where revoked_at is null/i);
  assert.doesNotMatch(functionBody("invite_for_token"), /claimed_by\s*=\s*auth\.uid/i);
  assert.match(
    functionBody("submit_meeting_guest_invite"),
    /auth_user_id=auth\.uid\(\) and meeting_id=i\.meeting_id/i,
  );
});

test("deployed baseline retries do not overwrite an accepted guest profile", () => {
  const submit = functionBody("submit_meeting_guest_invite");
  assert.match(submit, /if a\.id is not null then/);
  assert.match(submit, /return;\s*-- Retry cannot change an accepted profile/i);
  assert.doesNotMatch(submit, /update public\.members set/i);
});

test("deployed baseline rotates links under the meeting lock and preserves admissions", () => {
  const create = functionBody("create_meeting_guest_invite");
  assert.match(create, /from public\.saturday_meetings where id=p_meeting_id for update/i);
  assert.match(create, /update public\.meeting_guest_admissions set invite_id=saved\.id/i);
  assert.match(create, /revoked_by=coalesce\(revoked_by,operator_id\)/i);
});
