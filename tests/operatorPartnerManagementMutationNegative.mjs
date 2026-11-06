import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { test } from "node:test";

const migrationDirectory = new URL("../supabase/migrations/", import.meta.url);
const migrationName = (await readdir(migrationDirectory)).find((name) =>
  name.endsWith("_manage_operator_meeting_partner_requests.sql"),
);
assert.ok(migrationName, "operator preferred-partner migration is required");
const migration = await readFile(new URL(migrationName, migrationDirectory), "utf8");

const extractFunction = (sql, name) => {
  const start = sql.indexOf(`create function public.${name}(`);
  assert.notEqual(start, -1, `${name} function must exist`);
  const tail = sql.slice(start);
  const terminator = /\r?\n\$\$;/.exec(tail);
  assert.ok(terminator, `${name} function terminator must exist`);
  return tail.slice(0, terminator.index + terminator[0].length);
};

const mutateManageFunction = (pattern, replacement) => {
  const body = extractFunction(migration, "manage_meeting_partner_request");
  const mutatedBody = body.replace(pattern, replacement);
  assert.notEqual(mutatedBody, body, "manage function mutation must change its body");
  const start = migration.indexOf(body);
  return migration.slice(0, start) + mutatedBody + migration.slice(start + body.length);
};

const validate = (sql) => {
  const body = sql.match(/create function public\.manage_meeting_partner_request\([\s\S]*?\n\$\$;/i)?.[0] || "";
  assert.match(body, /public\.has_baeruri_permission\('attendance_manage'\)/i);
  assert.match(body, /coalesce\(previous\.request_version,\s*0\)\s+is distinct from expected_version/i);
  assert.match(body, /from public\.saturday_meetings[^;]+for update;/i);
  assert.match(body, /from public\.meeting_partner_requests[^;]+for update;/i);
  assert.match(body, /insert into public\.meeting_partner_request_audit/i);
  assert.match(sql, /revoke all on function public\.manage_meeting_partner_request\(uuid,uuid,uuid,bigint\) from public, anon/i);
  assert.doesNotMatch(sql, /grant\s+(insert|update|delete|all)[^;]*meeting_partner_request_audit[^;]*to authenticated/i);
};

const mutations = new Map([
  ["permission", migration.replaceAll("public.has_baeruri_permission('attendance_manage')", "true")],
  ["cas", migration.replace("coalesce(previous.request_version,0) is distinct from expected_version", "false")],
  ["meeting lock", mutateManageFunction(/where id=target_meeting_id\r?\n  for update;/, "where id=target_meeting_id;")],
  ["request lock", mutateManageFunction(/where meeting_id=target_meeting_id and requester_id=target_requester_id\r?\n  for update;/, "where meeting_id=target_meeting_id and requester_id=target_requester_id;")],
  ["audit", migration.replace("insert into public.meeting_partner_request_audit", "insert into public.missing_partner_audit")],
  ["execute ACL", migration.replace("revoke all on function public.manage_meeting_partner_request(uuid,uuid,uuid,bigint) from public, anon;", "")],
  ["audit ACL", `${migration}\ngrant update on public.meeting_partner_request_audit to authenticated;`],
]);

test("every security-contract mutation is rejected", () => {
  validate(migration);
  const meetingLockMutation = mutations.get("meeting lock");
  assert.equal(
    extractFunction(meetingLockMutation, "get_operator_meeting_partner_context"),
    extractFunction(migration, "get_operator_meeting_partner_context"),
    "meeting-lock mutation must leave the read RPC untouched",
  );
  assert.doesNotMatch(
    extractFunction(meetingLockMutation, "manage_meeting_partner_request"),
    /where id=target_meeting_id\r?\n  for update;/,
    "meeting-lock mutation must remove the manage RPC lock",
  );
  for (const [name, mutated] of mutations) {
    assert.notEqual(mutated, migration, `${name} mutation must change the migration source`);
    assert.throws(() => validate(mutated), undefined, name);
  }
});
