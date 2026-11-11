import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const sql=readFileSync(new URL("../supabase/migrations/20261111121000_share_meeting_guest_invite.sql",import.meta.url),"utf8");
const ui=readFileSync(new URL("../src/components/screens/guest/MeetingGuestInviteManager.jsx",import.meta.url),"utf8");
const service=readFileSync(new URL("../src/services/meetingGuestInvites.js",import.meta.url),"utf8");
function body(name){const escaped=name.replace(/[.*+?^$()|[\]{}]/g,"\\$&");const regex=new RegExp("create or replace function (?:public|baeruri_guest_private)\\."+escaped+"\\([\\s\\S]*?end \\$\\$;","i");const match=sql.match(regex);assert.ok(match,"missing "+name);return match[0];}
test("one active shared link per meeting and one unique account per meeting",()=>{
  assert.match(sql,/create unique index meeting_guest_invites_one_active_per_meeting[\s\S]*where revoked_at is null/i);
  assert.match(sql,/drop constraint if exists meeting_guest_admissions_invite_id_key/);
  assert.doesNotMatch(sql,/drop constraint[^;]*auth_user_id.*meeting_id/);
  assert.match(body("create_meeting_guest_invite"),/for update/);
  assert.match(body("create_meeting_guest_invite"),/if old_invite\.id is not null and p_replace_id is null/);
  assert.match(body("create_meeting_guest_invite"),/old_invite\.token_hash=encode\(extensions\.digest\(token,'sha256'\),'hex'\)/);
});
test("shared token does not bind to one Kakao account; admission stays account and meeting scoped",()=>{
  assert.doesNotMatch(body("invite_for_token"),/g\.claimed_by is null or g\.claimed_by=auth\.uid\(\)/);
  assert.doesNotMatch(body("submit_meeting_guest_invite"),/set claimed_by/);
  assert.match(body("submit_meeting_guest_invite"),/auth_user_id=auth\.uid\(\) and meeting_id=i\.meeting_id/);
  assert.match(body("submit_meeting_guest_invite"),/GUEST_INVITE_KAKAO_REQUIRED/);
});
test("operator gets identical link; revocation and reissue are audited and limited",()=>{
  assert.match(body("list_meeting_guest_invites"),/is_baeruri_operator/);
  assert.match(body("list_meeting_guest_invites"),/application_count/);
  assert.match(body("create_meeting_guest_invite"),/revoked_by=coalesce/);
  assert.match(sql,/revoke all on function public\.create_meeting_guest_invite/);
  assert.match(ui,/공유 링크/);
  assert.match(ui,/active\.token\?'공유 링크 재발급'/);
  assert.match(service,/create: \(meetingId, replaceId = null\)/);
});
