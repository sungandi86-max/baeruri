import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const migrationUrl = new URL("../../supabase/migrations/20261105130000_guard_court_rpc_boundaries.sql", import.meta.url);
const lifecycleUrl = new URL("court-db-lifecycle-scenarios.sql", import.meta.url);
const setupUrl = new URL("court-db-gate-c-setup.py", import.meta.url);

function assertBoundaryGuards(sql) {
  assert.match(sql, /select sm\.status, sm\.court_count\s+into meeting_status, meeting_court_count[\s\S]*where sm\.id = p_meeting_id[\s\S]*for update/i);
  assert.match(sql, /p_operation in \('create', 'start', 'replace'\)[\s\S]*meeting_status not in \('scheduled', 'open'\)[\s\S]*COURT_MATCH_MEETING_CLOSED[\s\S]*55000/i);
  assert.match(sql, /p_court_number > meeting_court_count[\s\S]*COURT_MATCH_COURT_OUT_OF_RANGE[\s\S]*22023/i);
}

test("additive court boundary migration preserves RPC security and signature", () => {
  assert.equal(fs.existsSync(migrationUrl), true, "boundary migration must exist");
  const sql = fs.readFileSync(migrationUrl, "utf8");
  assert.match(sql, /create or replace function public\.mutate_court_match\s*\(\s*p_operation text,\s*p_meeting_id uuid,\s*p_match_id uuid default null,\s*p_expected_version bigint default null,\s*p_match_number integer default null,\s*p_court_number integer default null,\s*p_player_ids uuid\[\] default null/sim);
  assertBoundaryGuards(sql);
  assert.match(sql, /when 'finish'[\s\S]*when 'cancel'/i);
  assert.doesNotMatch(sql, /p_operation in \('finish', 'cancel'\)[\s\S]*COURT_MATCH_MEETING_CLOSED/i);
  assert.match(sql, /security definer[\s\S]*set search_path = ''[\s\S]*set lock_timeout = '3s'/i);
  assert.match(sql, /COURT_MATCH_OPERATOR_REQUIRED[\s\S]*42501/i);
  assert.match(sql, /COURT_MATCH_STALE_VERSION[\s\S]*40001/i);
  assert.match(sql, /revoke all on function public\.mutate_court_match\(text, uuid, uuid, bigint, integer, integer, uuid\[\]\) from public, anon/i);
  assert.match(sql, /grant execute on function public\.mutate_court_match\(text, uuid, uuid, bigint, integer, integer, uuid\[\]\) to authenticated/i);
  assert.match(sql, /revoke insert, update, delete on public\.court_matches from authenticated/i);
});

test("mutation-negative variants cannot remove either boundary guard", () => {
  const sql = fs.readFileSync(migrationUrl, "utf8");
  const variants = [
    sql.replace("meeting_status not in ('scheduled', 'open')", "false"),
    sql.replace("p_court_number > meeting_court_count", "false"),
    sql.replace("select sm.status, sm.court_count", "select sm.status, null::integer"),
  ];
  for (const variant of variants) assert.throws(() => assertBoundaryGuards(variant));
});

test("isolated lifecycle scenarios reject invalid courts and closed mutations while allowing cleanup", () => {
  const sql = fs.readFileSync(lifecycleUrl, "utf8");
  for (const id of [
    "COURT_OUT_OF_RANGE_REJECTED",
    "CLOSED_CREATE_REJECTED",
    "FINISHED_START_REJECTED",
    "CLOSED_REPLACE_REJECTED",
    "CLOSED_FINISH_ALLOWED",
    "FINISHED_CANCEL_ALLOWED",
  ]) assert.match(sql, new RegExp(`'${id}'`, "i"), id);
  assert.match(sql, /COURT_OUT_OF_RANGE_REJECTED[\s\S]*'22023'/i);
  assert.match(sql, /(CLOSED_CREATE_REJECTED|FINISHED_START_REJECTED|CLOSED_REPLACE_REJECTED)[\s\S]*'55000'/i);
});

test("Gate C setup applies boundary then result migration before preflight", () => {
  const setup = fs.readFileSync(setupUrl, "utf8");
  assert.match(setup, /20261027120000_allocate_court_match_numbers\.sql[\s\S]*20261105130000_guard_court_rpc_boundaries\.sql[\s\S]*20261105140000_persist_court_match_results\.sql[\s\S]*court-db-post-migration-preflight\.sql/);
});
