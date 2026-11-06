import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { test } from "node:test";

const migrationDirectory = new URL("../supabase/migrations/", import.meta.url);
const migrationName = (await readdir(migrationDirectory)).find((name) =>
  name.endsWith("_manage_operator_meeting_partner_requests.sql"),
);
assert.ok(migrationName, "operator preferred-partner migration is required");
const sql = await readFile(new URL(migrationName, migrationDirectory), "utf8");
const original = await readFile(
  new URL("../supabase/migrations/20261104100000_add_meeting_partner_requests.sql", import.meta.url),
  "utf8",
);
const rollout = await readFile(
  new URL("../docs/operator-preferred-partner-management.md", import.meta.url),
  "utf8",
);

test("rollout inventory and canonical migration hash match the current tree", async () => {
  const migrations = (await readdir(migrationDirectory)).filter((name) => name.endsWith(".sql")).sort();
  const normalizedHash = createHash("sha256").update(sql.replace(/\r\n/g, "\n"), "utf8").digest("hex");
  assert.equal(migrations.length, 68);
  assert.equal(migrations.at(-1), migrationName);
  assert.match(rollout, /총 68개/);
  assert.match(rollout, new RegExp(`LF 정규화 UTF-8 본문 SHA-256[^\\n]+${normalizedHash}`));
});

test("member self-service RPC remains a separate unchanged contract", () => {
  assert.match(
    original,
    /create function public\.set_meeting_partner_request\(target_meeting_id uuid, target_partner_id uuid, expected_version bigint default 0\)/i,
  );
  assert.doesNotMatch(sql, /create\s+or\s+replace\s+function\s+public\.set_meeting_partner_request/i);
  assert.doesNotMatch(sql, /drop\s+function[^;]*set_meeting_partner_request/i);
});

test("operator read context is separate, permission-gated, and is the only guest-note surface", () => {
  assert.match(sql, /create function public\.get_operator_meeting_partner_context\(target_meeting_id uuid\)/i);
  assert.match(sql, /public\.has_baeruri_permission\('attendance_manage'\)/i);
  assert.match(sql, /PARTNER_OPERATOR_REQUIRED/);
  assert.match(sql, /'guest_note'\s*,\s*g\.note/i);
  assert.match(sql, /revoke all on function public\.get_operator_meeting_partner_context\(uuid\) from public, anon/i);
  assert.match(sql, /grant execute on function public\.get_operator_meeting_partner_context\(uuid\) to authenticated/i);
  assert.doesNotMatch(original, /guest_note/i);
});

test("operator mutation is CAS-protected, meeting-first, and rejects unsafe targets", () => {
  assert.match(
    sql,
    /create function public\.manage_meeting_partner_request\(\s*target_meeting_id uuid,\s*target_requester_id uuid,\s*target_partner_id uuid,\s*expected_version bigint\s*\)/i,
  );
  assert.match(sql, /security definer set search_path\s*=\s*''/i);
  assert.match(sql, /from public\.saturday_meetings[^;]+for update/i);
  assert.match(sql, /from public\.meeting_partner_requests[^;]+for update/i);
  assert.match(sql, /coalesce\(previous\.request_version,\s*0\)\s+is distinct from expected_version/i);
  for (const code of [
    "PARTNER_OPERATOR_REQUIRED",
    "PARTNER_MEETING_INVALID",
    "PARTNER_MEETING_CLOSED",
    "PARTNER_SELF_REJECTED",
    "PARTNER_REQUESTER_NOT_PARTICIPATING",
    "PARTNER_NOT_PARTICIPATING",
    "PARTNER_VERSION_CONFLICT",
  ]) assert.match(sql, new RegExp(code));
  assert.match(sql, /member_type='guest'[\s\S]*status in \('approved','attended'\)[\s\S]*status='selected'[\s\S]*confirmed_at is not null/i);
  assert.match(sql, /revoke all on function public\.manage_meeting_partner_request\(uuid,uuid,uuid,bigint\) from public, anon/i);
  assert.match(sql, /grant execute on function public\.manage_meeting_partner_request\(uuid,uuid,uuid,bigint\) to authenticated/i);
});

test("empty cancellation is a no-op with no null-row or audit noise", () => {
  assert.match(sql, /target_partner_id is null and previous\.partner_id is null/i);
  assert.match(sql, /if previous\.requester_id is null then return null/i);
  const noOp = sql.match(/if target_partner_id is null and previous\.partner_id is null then([\s\S]*?)end if;/i)?.[1] || "";
  assert.doesNotMatch(noOp, /insert into public\.meeting_partner_request_audit/i);
  assert.doesNotMatch(noOp, /insert into public\.meeting_partner_requests/i);
});

test("minimal audit is append-only and inaccessible to API roles", () => {
  const auditDefinition = sql.match(
    /create table public\.meeting_partner_request_audit\s*\(([\s\S]*?)\);/i,
  )?.[1] || "";
  assert.ok(auditDefinition, "minimal audit table definition is required");
  for (const column of [
    "id", "meeting_id", "requester_id", "old_partner_id", "new_partner_id",
    "old_request_version", "new_request_version", "operator_member_id", "action", "created_at",
  ]) assert.match(auditDefinition, new RegExp("\\b" + column + "\\b", "i"));
  assert.match(auditDefinition, /id\s+uuid\s+primary key\s+default\s+gen_random_uuid\(\)/i);
  assert.doesNotMatch(auditDefinition, /\b(note|comment|auth_user_id|jwt|token|name)\b/i);
  assert.match(sql, /alter table public\.meeting_partner_request_audit enable row level security/i);
  assert.match(sql, /revoke all on public\.meeting_partner_request_audit from public, anon, authenticated/i);
  assert.doesNotMatch(sql, /grant[^;]+meeting_partner_request_audit[^;]+to (anon|authenticated)/i);
  assert.match(sql, /insert into public\.meeting_partner_request_audit/i);
});

test("audit stores stable UUID snapshots without blocking parent deletion", () => {
  const auditDefinition = sql.match(
    /create table public\.meeting_partner_request_audit\s*\(([\s\S]*?)\);/i,
  )?.[1] || "";
  assert.doesNotMatch(auditDefinition, /\breferences\b/i);
  assert.doesNotMatch(auditDefinition, /\bon delete\b/i);
});

test("operator contract is local-only and does not add notification or network side effects", () => {
  assert.doesNotMatch(sql, /cron\.|net\.http_|http_post|vault\.|https:\/\/|notifications|push/i);
  assert.doesNotMatch(sql, /grant\s+(insert|update|delete|all)\b[^;]*meeting_partner_requests[^;]*to authenticated/i);
});

test("operator context dependencies are registered idempotently without new read grants", () => {
  assert.match(sql, /pg_catalog\.pg_publication_tables/i);
  assert.match(sql, /pubname='supabase_realtime'[\s\S]*tablename='guest_applications'/i);
  assert.match(sql, /alter publication supabase_realtime add table public\.guest_applications/i);
  assert.match(sql, /pubname='supabase_realtime'[\s\S]*tablename='members'/i);
  assert.match(sql, /alter publication supabase_realtime add table public\.members/i);
  assert.match(sql, /PARTNER_REALTIME_PUBLICATION_MISSING/);
  assert.doesNotMatch(sql, /grant\s+select\b[^;]*(guest_applications|members)[^;]*to\s+(anon|authenticated)/i);
});
