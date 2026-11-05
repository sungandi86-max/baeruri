import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const migrationsDirectory = path.resolve("supabase/migrations");
const migrationNames = fs.readdirSync(migrationsDirectory)
  .filter((name) => name.endsWith("_persist_court_match_results.sql"));

assert.equal(migrationNames.length, 1, "exactly one result migration must exist");

const migrationName = migrationNames[0];
const sql = fs.readFileSync(path.join(migrationsDirectory, migrationName), "utf8");
const preflight = fs.readFileSync(new URL("court-db-post-migration-preflight.sql", import.meta.url), "utf8");
const schemaSql = sql.slice(0, sql.indexOf("create function public.mutate_court_match"));
let assertions = 1;

const has = (pattern, message) => {
  assertions += 1;
  assert.match(sql, pattern, message);
};

const lacks = (pattern, message) => {
  assertions += 1;
  assert.doesNotMatch(sql, pattern, message);
};

has(/add column result_code text/i, "nullable result column");
has(/constraint court_matches_result_code_check[\s\S]*result_code is null[\s\S]*team_a[\s\S]*team_b[\s\S]*no_record/i, "result allowlist constraint");
has(/constraint court_matches_result_status_check[\s\S]*result_code is null[\s\S]*status = 'finished'/i, "result/status consistency constraint");
lacks(/result_code\s+text\s+not null/i, "historical rows remain nullable");
assertions += 1;
assert.doesNotMatch(schemaSql, /update public\.court_matches[\s\S]*set result_code/i, "historical results are not inferred");

has(/revoke all on function public\.mutate_court_match\(text, uuid, uuid, bigint, integer, integer, uuid\[\]\)\s+from public, anon, authenticated/i, "old overload execute revoked");
has(/drop function public\.mutate_court_match\(text, uuid, uuid, bigint, integer, integer, uuid\[\]\)/i, "old overload removed");
has(/create function public\.mutate_court_match\(\s*p_operation text,\s*p_meeting_id uuid,\s*p_match_id uuid,\s*p_expected_version bigint,\s*p_match_number integer,\s*p_court_number integer,\s*p_player_ids uuid\[\],\s*p_result_code text\s*\) returns public\.court_matches/i, "exact eight-argument function created without defaults");
lacks(/create function public\.mutate_court_match\([\s\S]*default null[\s\S]*\) returns public\.court_matches/i, "seven-input calls cannot resolve through defaults");
has(/security definer[\s\S]*set search_path = ''[\s\S]*set lock_timeout = '3s'/i, "privileged function remains bounded");

has(/select sm\.status, sm\.court_count\s+into meeting_status, meeting_court_count[\s\S]*where sm\.id = p_meeting_id[\s\S]*for update/i, "meeting status and court boundary lock preserved");
has(/p_operation in \('create', 'start', 'replace'\)[\s\S]*meeting_status not in \('scheduled', 'open'\)[\s\S]*COURT_MATCH_MEETING_CLOSED[\s\S]*55000/i, "closed meeting guard preserved");
has(/p_court_number > meeting_court_count[\s\S]*COURT_MATCH_COURT_OUT_OF_RANGE[\s\S]*22023/i, "court range guard preserved");
has(/auth\.uid\(\) is null[\s\S]*errcode = '42501'/i, "authentication check preserved");
has(/public\.has_baeruri_permission\('attendance_manage'\)/i, "fresh operator permission preserved");
has(/baeruri\.court_match\.operations\.v1/i, "global mutation lock preserved");
has(/baeruri\.court_match\.meeting\./i, "meeting mutation lock preserved");
has(/p_expected_version is distinct from target_match\.mutation_version[\s\S]*errcode = '40001'/i, "stale version remains serializable failure");
has(/when 'finish'[\s\S]*target_match\.status <> 'playing'[\s\S]*p_result_code is null[\s\S]*p_result_code not in \('team_a', 'team_b', 'no_record'\)[\s\S]*errcode = '22023'/i, "finish requires an allowed result after state validation");
has(/p_operation <> 'finish' and p_result_code is not null[\s\S]*errcode = '22023'/i, "non-finish result rejected");
has(/when 'finish'[\s\S]*target_match\.status <> 'playing'[\s\S]*errcode = '55000'/i, "already-finished match rejected");
has(/when 'finish'[\s\S]*update public\.court_matches[\s\S]*status = 'finished'[\s\S]*result_code = p_result_code[\s\S]*finished_at = pg_catalog\.clock_timestamp\(\)[\s\S]*mutation_version = mutation_version \+ 1/i, "finish persists result atomically");
has(/when 'cancel'[\s\S]*status = 'cancelled'[\s\S]*result_code = null/i, "cancel keeps result empty");

has(/revoke all on function public\.mutate_court_match\(text, uuid, uuid, bigint, integer, integer, uuid\[\], text\)\s+from public, anon/i, "new overload public and anon execute revoked");
has(/grant execute on function public\.mutate_court_match\(text, uuid, uuid, bigint, integer, integer, uuid\[\], text\)\s+to authenticated/i, "authenticated execute granted on new overload");
has(/revoke insert, update, delete on public\.court_matches from authenticated/i, "direct writes remain closed");
lacks(/grant execute[^;]+to public/i, "PUBLIC execute is never granted");
lacks(/user_metadata|raw_user_meta_data|auth\.jwt\s*\(/i, "authorization does not trust mutable JWT metadata");
assertions += 1;
assert.match(preflight, /COURT_MATCH_SEVEN_INPUT_CALL_ACCEPTED[\s\S]*when undefined_function then null/i, "runtime preflight rejects a seven-input invocation");

console.log(JSON.stringify({ status: "PASS", migration: migrationName, assertions }));
