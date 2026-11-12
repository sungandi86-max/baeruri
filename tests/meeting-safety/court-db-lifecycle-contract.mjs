import assert from "node:assert/strict";
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";

const read = (name) => fs.readFileSync(new URL(name, import.meta.url), "utf8");

test("isolated PostgreSQL lifecycle scenarios cover the live meeting contract", () => {
  const sql = read("court-db-lifecycle-scenarios.sql");
  const required = [
    "AUTO_CREATE_START",
    "AUTO_REPLACE",
    "AUTO_FINISH",
    "AUTO_FINISH_REQUERY",
    "AUTO_FINISH_REUSE",
    "MANUAL_CREATE_START",
    "MANUAL_FINISH_B",
    "MANUAL_FINISH_REUSE",
    "MANUAL_CANCEL",
    "AUTO_MANUAL_ALTERNATION",
    "WAITING_START",
    "RESTING_PLAYER_REJECTED",
    "FINISHED_PLAYER_REJECTED",
    "UNCHECKED_PLAYER_REJECTED",
    "UNATTENDING_PLAYER_REJECTED",
    "PLAYING_PLAYER_REJECTED",
    "STALE_REPLACE_REJECTED",
    "STALE_FINISH_REJECTED",
    "FAILED_REQUEST_ATOMIC",
    "DIRECT_WRITE_REJECTED",
  ];
  required.forEach((id) => assert.match(sql, new RegExp(`'${id}'`, "i"), id));
  assert.match(sql, /started_at\s+is\s+not\s+null/i);
  assert.match(sql, /finished_at\s+is\s+not\s+null/i);
  assert.match(sql, /AUTO_FINISH[\s\S]*result_code='team_a'/i);
  assert.match(sql, /MANUAL_FINISH_B[\s\S]*result_code='team_b'/i);
  assert.match(sql, /CLOSED_FINISH_ALLOWED[\s\S]*result_code='no_record'/i);
  assert.match(sql, /MANUAL_CANCEL[\s\S]*result_code is null/i);
  assert.match(sql, /AUTO_FINISH_REQUERY[\s\S]*mutation_version=2/i);
  assert.match(sql, /status\s+in\s*\('waiting',\s*'playing'\)/i);
  assert.match(sql, /STALE_REPLACE_REJECTED[\s\S]*'40001'/i);
  assert.match(sql, /DIRECT_WRITE_REJECTED[\s\S]*'42501'/i);
  assert.match(sql, /court_lifecycle_atomic_snapshot/i);
  assert.match(sql, /queue_snapshot/i);
  assert.match(sql, /jsonb_agg\(jsonb_build_object\('member_id',member_id::text,'status',status,'queue_position',queue_position\)/i);
  assert.doesNotMatch(sql, /queue_snapshot[\s\S]{0,200}public\.attendance/i);
  assert.match(sql, /match_number/i);
  assert.match(sql, /active_players/i);
});

test("concurrency matrix separates court and player races", () => {
  const cases = JSON.parse(read("court-db-concurrency-cases.json"));
  assert.deepEqual(cases.map(({ id }) => id), [
    "SAME_COURT_DISTINCT_PLAYERS",
    "DISTINCT_COURTS_SHARED_PLAYER",
    "SAME_COURT_SHARED_PLAYER",
  ]);
  cases.forEach((item) => {
    assert.equal(item.expectedCommitted, 1);
    assert.equal(item.expectedRejected, 1);
    assert.ok(item.allowedSqlstates.includes("23505"));
    assert.equal(item.assertNoPartialState, true);
  });
});

test("Gate C compatible runner consumes lifecycle SQL and every concurrency case", () => {
  const runner = read("court-db-gate-c-runner.py");
  const setup = read("court-db-gate-c-setup.py");
  const fixture = read("court-db-fixture-extension.sql");
  assert.match(runner, /court-db-lifecycle-scenarios\.sql/);
  assert.match(runner, /court-db-concurrency-cases\.json/);
  assert.match(runner, /for case in concurrency_cases/);
  assert.match(runner, /ThreadPoolExecutor\(max_workers=2\)/);
  assert.match(runner, /timeout=20/);
  assert.match(runner, /expectedCommitted/);
  assert.match(runner, /expectedRejected/);
  assert.match(runner, /allowedSqlstates/);
  assert.match(runner, /assertNoPartialState/);
  assert.match(runner, /active_players/);
  assert.match(runner, /match_number/);
  assert.match(runner, /queue_snapshot/);
  assert.match(runner, /cleanup/);
  assert.doesNotMatch(runner, /order by created_at/i);
  assert.match(runner, /public\.court_wait_queue/);
  assert.match(runner, /queue_members/);
  assert.match(runner, /seed_queue/);
  assert.match(runner, /match_number=\{after\[['"]match_number['"]\]\}/);
  assert.match(runner, /verify_owned_container\(container, run_id\)/);
  assert.match(runner, /docker", "inspect"/);
  assert.match(runner, /baeruri\.todo/);
  assert.match(runner, /baeruri\.run/);
  assert.match(setup, /ordered_sql = \[\s*legacy_fixture,[\s\S]*court-db-fixture-extension\.sql[\s\S]*20261027090000_harden_court_match_mutations\.sql[\s\S]*20261027120000_allocate_court_match_numbers\.sql[\s\S]*court-db-attendance-checked-in-fixture\.sql[\s\S]*20261104100000_add_meeting_partner_requests\.sql[\s\S]*20261104101000_guard_preferred_partner_matches\.sql[\s\S]*20261104102000_add_member_participation\.sql[\s\S]*20261105130000_guard_court_rpc_boundaries\.sql[\s\S]*20261105140000_persist_court_match_results\.sql[\s\S]*court-db-preferred-partner-fixture\.sql[\s\S]*court-db-post-migration-preflight\.sql[\s\S]*for sql_path in ordered_sql[\s\S]*subprocess\.run\(\["python", "-I", "-B", str\(runner_path\)\]/);
  assert.match(fixture, /add column if not exists status text not null default 'waiting'/i);
  assert.match(fixture, /fixture_court_match_queue_trigger\(\)/i);
  assert.match(fixture, /COURT_LIFECYCLE_QUEUE_FIXTURE_INCOMPLETE/);
  assert.match(runner, /expected_queue_rows/);
  assert.match(runner, /expected_tail_rows/);
  assert.match(runner, /run_race_children/);
  assert.match(runner, /child\.kill\(\)/);
  assert.match(runner, /child\.wait\(timeout=5\)/);
  assert.doesNotMatch(runner, /list\(range\(1, len\(actual_positions\)/);
});

test("bounded child cleanup test proves timed-out sessions are killed and reaped", () => {
  const result = spawnSync("python", [fileURLToPath(new URL("court-db-child-cleanup-test.py", import.meta.url))], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /CHILD_CLEANUP_PASS/);
});

test("mutation-negative harness rejects removal of each executable guard", () => {
  const harness = read("court-db-mutation-negative.mjs");
  for (const id of ["created_at_lookup", "attendance_queue", "payload_order", "name_only_ownership", "queue_shape", "tail_requeue", "child_cleanup", "cleanup_claim", "auto_direct_create", "auto_revision_removed", "partner_migrations_removed", "result_migration_removed", "result_assertion_removed"]) {
    assert.match(harness, new RegExp(id));
  }
  const result = spawnSync(process.execPath, [fileURLToPath(new URL("court-db-mutation-negative.mjs", import.meta.url))], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /13\/13 PASS/);
});

test("automatic recommendation payload is generated by the product draw engine", () => {
  const runner = read("court-db-gate-c-runner.py");
  const generator = read("court-db-recommendation-payload.mjs");
  const sql = read("court-db-lifecycle-scenarios.sql");
  assert.match(runner, /court-db-recommendation-payload\.mjs/);
  assert.match(generator, /makeNext/);
  assert.match(generator, /planPreferredPartners/);
  assert.match(generator, /preferredQuota/);
  assert.match(sql, /:'AUTO_P1'/);
  assert.match(sql, /create_preferred_partner_match\s*\(/i);
  assert.match(sql, /:'AUTO_REVISION'/);
  assert.match(runner, /partner_request_revision/);
  assert.match(runner, /AUTO_REVISION/);
  assert.match(runner, /meeting_partner_requests/);
  assert.match(runner, /payload\["a"\]\[0\]/);
  assert.match(runner, /payload\["a"\]\[1\]/);
  assert.match(sql, /AUTO_REPLACE[\s\S]*mutate_court_match\('replace'/i);
  assert.match(sql, /AUTO_FINISH[\s\S]*mutate_court_match\('finish'/i);
  assert.match(sql, /AUTO_FINISH[\s\S]*'team_a'/i);
  assert.match(sql, /MANUAL_FINISH_B[\s\S]*'team_b'/i);
  assert.match(sql, /CLOSED_FINISH_ALLOWED[\s\S]*'no_record'/i);
  assert.match(sql, /MANUAL_CREATE_START[\s\S]*mutate_court_match\('create'/i);
  assert.match(sql, /\(row\)\.player1_member_id=:'AUTO_P1'/);
  assert.match(sql, /\(row\)\.player2_member_id=:'AUTO_P2'/);
  assert.match(sql, /\(row\)\.player3_member_id=:'AUTO_P3'/);
  assert.match(sql, /\(row\)\.player4_member_id=:'AUTO_P4'/);
  assert.doesNotMatch(sql, /Automatic recommendation hands four eligible IDs/);
});

test("production migrations keep lifecycle authorization and eligibility fail closed", () => {
  const mutation = read("../../supabase/migrations/20261027090000_harden_court_match_mutations.sql");
  const numbering = read("../../supabase/migrations/20261027120000_allocate_court_match_numbers.sql");
  const participation = read("../../supabase/migrations/20261104102000_add_member_participation.sql");
  const partner = read("../../supabase/migrations/20261104101000_guard_preferred_partner_matches.sql");
  assert.match(mutation, /p_operation not in \('create', 'start', 'replace', 'finish', 'cancel'\)/i);
  assert.match(mutation, /COURT_MATCH_PLAYER_ALREADY_ACTIVE[\s\S]*23505/i);
  assert.match(mutation, /COURT_MATCH_STALE_VERSION[\s\S]*40001/i);
  assert.match(mutation, /mutation_version\s*=\s*mutation_version\s*\+\s*1/i);
  assert.match(mutation, /revoke insert, update, delete on public\.court_matches from authenticated/i);
  assert.match(numbering, /coalesce\(max\(cm\.match_number\), 0\) \+ 1/i);
  assert.match(participation, /public\.participation_checked_in\(new\.meeting_id,player\)/i);
  assert.match(participation, /p\.state<>'ACTIVE'/i);
  assert.match(participation, /PARTICIPATION_PLAYER_UNAVAILABLE/i);
  assert.match(participation, /create trigger court_matches_participation_guard/i);
  assert.match(partner, /create function public\.create_preferred_partner_match/i);
  assert.match(partner, /expected_partner_revision is distinct from public\.partner_request_revision/i);
});
