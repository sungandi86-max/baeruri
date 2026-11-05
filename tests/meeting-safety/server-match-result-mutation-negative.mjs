import assert from "node:assert/strict";
import fs from "node:fs";

const migrationUrl = new URL("../../supabase/migrations/20261105140000_persist_court_match_results.sql", import.meta.url);
const sql = fs.readFileSync(migrationUrl, "utf8");
const preflight = fs.readFileSync(new URL("court-db-post-migration-preflight.sql", import.meta.url), "utf8");

function validate(source, preflightSource = preflight) {
  assert.match(source, /drop function public\.mutate_court_match\(text, uuid, uuid, bigint, integer, integer, uuid\[\]\)/i);
  assert.match(source, /p_match_id uuid,\s*p_expected_version bigint,\s*p_match_number integer,\s*p_court_number integer,\s*p_player_ids uuid\[\],\s*p_result_code text/i);
  assert.doesNotMatch(source, /create function public\.mutate_court_match\([\s\S]*default null[\s\S]*\) returns public\.court_matches/i);
  assert.match(source, /p_operation <> 'finish' and p_result_code is not null[\s\S]*22023/i);
  assert.match(source, /p_result_code is null or p_result_code not in \('team_a', 'team_b', 'no_record'\)[\s\S]*22023/i);
  assert.match(source, /when 'finish'[\s\S]*status = 'finished'[\s\S]*result_code = p_result_code[\s\S]*finished_at = pg_catalog\.clock_timestamp\(\)[\s\S]*mutation_version = mutation_version \+ 1/i);
  assert.match(source, /p_expected_version is distinct from target_match\.mutation_version[\s\S]*40001/i);
  assert.match(source, /when 'finish'[\s\S]*target_match\.status <> 'playing'[\s\S]*55000/i);
  assert.match(source, /select sm\.status, sm\.court_count[\s\S]*meeting_status not in \('scheduled', 'open'\)/i);
  assert.match(source, /p_court_number > meeting_court_count[\s\S]*22023/i);
  assert.match(source, /revoke all on function public\.mutate_court_match\(text, uuid, uuid, bigint, integer, integer, uuid\[\], text\)[\s\S]*from public, anon/i);
  assert.match(source, /grant execute on function public\.mutate_court_match\(text, uuid, uuid, bigint, integer, integer, uuid\[\], text\)[\s\S]*to authenticated/i);
  assert.match(source, /revoke insert, update, delete on public\.court_matches from authenticated/i);
  assert.match(preflightSource, /select public\.mutate_court_match\([\s\S]*null::uuid\[\][\s\S]*COURT_MATCH_SEVEN_INPUT_CALL_ACCEPTED[\s\S]*when undefined_function then null/i);
}

validate(sql);

const mutations = {
  old_overload_retained: sql.replace("drop function public.mutate_court_match", "retain function public.mutate_court_match"),
  result_parameter_removed: sql.replace("p_result_code text", "p_ignored_result text"),
  seven_input_default_restored: sql.replace("p_result_code text", "p_result_code text default null"),
  result_on_create_allowed: sql.replace("p_operation <> 'finish' and p_result_code is not null", "false"),
  missing_result_allowed: sql.replace("p_result_code is null or p_result_code not in ('team_a', 'team_b', 'no_record')", "false"),
  atomic_result_removed: sql.replace("result_code = p_result_code,", "result_code = null,"),
  stale_guard_removed: sql.replace("p_expected_version is distinct from target_match.mutation_version", "false"),
  duplicate_finish_allowed: sql.replace("when 'finish' then\n      if target_match.status <> 'playing'", "when 'finish' then\n      if false"),
  closed_meeting_guard_removed: sql.replace("meeting_status not in ('scheduled', 'open')", "false"),
  court_range_guard_removed: sql.replace("p_court_number > meeting_court_count", "false"),
  anonymous_execute_allowed: sql.replace("from public, anon;", "from public;"),
  authenticated_execute_removed: sql.replace("to authenticated;", "to anon;"),
  direct_write_reopened: sql.replace("revoke insert, update, delete", "grant insert, update, delete"),
};

for (const [id, source] of Object.entries(mutations)) {
  assert.throws(() => validate(source), undefined, id);
}

assert.throws(
  () => validate(sql, preflight.replace("when undefined_function then null", "when others then null")),
  undefined,
  "seven_input_runtime_preflight_weakened",
);

process.stdout.write(`${Object.keys(mutations).length + 1}/${Object.keys(mutations).length + 1} PASS\n`);
