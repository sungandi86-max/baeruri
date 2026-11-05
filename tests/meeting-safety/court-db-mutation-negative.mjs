import assert from "node:assert/strict";
import fs from "node:fs";

const read = (name) => fs.readFileSync(new URL(name, import.meta.url), "utf8");
const runner = read("court-db-gate-c-runner.py");
const sql = read("court-db-lifecycle-scenarios.sql");
const setup = read("court-db-gate-c-setup.py");

function validate(runnerSource, sqlSource, setupSource = setup) {
  assert.doesNotMatch(runnerSource, /order by created_at/i);
  assert.match(runnerSource, /public\.court_wait_queue/);
  assert.match(runnerSource, /expected_queue_rows/);
  assert.match(runnerSource, /expected_tail_rows/);
  assert.match(runnerSource, /def run_race_children/);
  assert.match(runnerSource, /child\.kill\(\)/);
  assert.match(runnerSource, /child\.wait\(timeout=5\)/);
  assert.match(runnerSource, /"cleanup": "DEFERRED_TO_OWNER"/);
  assert.doesNotMatch(runnerSource, /"cleanup": "PASS"/);
  assert.match(runnerSource, /docker", "inspect"/);
  assert.match(runnerSource, /labels\.get\("baeruri\.todo"\) != "5"/);
  assert.match(runnerSource, /labels\.get\("baeruri\.run"\) != run_id/);
  for (let index = 1; index <= 4; index += 1) {
    assert.match(sqlSource, new RegExp(`\\(row\\)\\.player${index}_member_id=:'AUTO_P${index}'`));
  }
  assert.match(sqlSource, /select\s+public\.create_preferred_partner_match\s*\(/i);
  assert.match(sqlSource, /:'AUTO_REVISION'/);
  assert.match(runnerSource, /meeting_partner_requests/);
  assert.match(runnerSource, /partner_request_revision/);
  assert.match(setupSource, /20261104100000_add_meeting_partner_requests\.sql/);
  assert.match(setupSource, /20261104101000_guard_preferred_partner_matches\.sql/);
  assert.match(setupSource, /20261105140000_persist_court_match_results\.sql/);
  assert.match(setupSource, /court-db-preferred-partner-fixture\.sql/);
  assert.match(sqlSource, /AUTO_FINISH[\s\S]*result_code='team_a'/i);
  assert.match(sqlSource, /MANUAL_FINISH_B[\s\S]*result_code='team_b'/i);
  assert.match(sqlSource, /CLOSED_FINISH_ALLOWED[\s\S]*result_code='no_record'/i);
}

validate(runner, sql);
const mutations = {
  created_at_lookup: [runner.replace("and match_number={after['match_number']}", "order by created_at desc limit 1"), sql],
  attendance_queue: [runner.replaceAll("public.court_wait_queue", "public.attendance"), sql],
  payload_order: [runner, sql.replace("and (row).player4_member_id=:'AUTO_P4'::uuid", "")],
  name_only_ownership: [runner.replace('labels.get("baeruri.todo") != "5" or labels.get("baeruri.run") != run_id or ', ""), sql],
  queue_shape: [runner.replaceAll("expected_queue_rows", "unchecked_queue_rows"), sql],
  tail_requeue: [runner.replaceAll("expected_tail_rows", "unchecked_tail_rows"), sql],
  child_cleanup: [runner.replaceAll("child.kill()", "pass # cleanup removed"), sql],
  cleanup_claim: [runner.replace('"cleanup": "DEFERRED_TO_OWNER"', '"cleanup": "PASS"'), sql],
  auto_direct_create: [runner, sql.replace("select public.create_preferred_partner_match", "select public.mutate_court_match")],
  auto_revision_removed: [runner.replaceAll("partner_request_revision", "unchecked_revision"), sql],
  partner_migrations_removed: [runner, sql, setup.replace("20261104101000_guard_preferred_partner_matches.sql", "missing_partner_guard.sql")],
  result_migration_removed: [runner, sql, setup.replace("20261105140000_persist_court_match_results.sql", "missing_result_contract.sql")],
  result_assertion_removed: [runner, sql.replaceAll("result_code='team_a'", "result_code is null")],
};
for (const [id, sources] of Object.entries(mutations)) {
  assert.throws(() => validate(...sources), undefined, id);
}
process.stdout.write(`${Object.keys(mutations).length}/${Object.keys(mutations).length} PASS\n`);
