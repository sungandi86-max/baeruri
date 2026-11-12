import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const migrationsDir = join(here, "..", "..", "supabase", "migrations");
const runtimeScenario = readFileSync(join(here, "shared-confirmation.sql"), "utf8");
const migrationSources = readdirSync(migrationsDir)
  .filter((name) => /^\d+_.+\.sql$/.test(name) && name > "20261111121000_share_meeting_guest_invite.sql")
  .sort()
  .map((name) => ({ name, sql: readFileSync(join(migrationsDir, name), "utf8") }));
const sql = migrationSources.map(({ sql: source }) => source).join("\n");

function body(name) {
  const start = new RegExp(`create(?: or replace)? function public\\.${name}\\(`, "i").exec(sql);
  assert.ok(start, `missing new function ${name}`);
  const tail = sql.slice(start.index);
  const next = tail.slice(start[0].length).search(/\ncreate(?: or replace)? function public\./i);
  return next < 0 ? tail : tail.slice(0, start[0].length + next);
}

test("new guest confirmation state is additive, versioned, and source-scoped", () => {
  assert.match(sql, /alter table public\.guest_applications[\s\S]*application_source/i);
  assert.match(sql, /request_version\s+bigint\s+not null/i);
  assert.match(sql, /shared_invite/i);
  assert.match(sql, /create table public\.meeting_guest_confirmation_audit/i);
  assert.match(sql, /somoim_preconfirmed/i);
});

test("one operator decision atomically confirms attendance without fabricating payment", () => {
  const decide = body("decide_meeting_guest_invite_application");
  assert.match(decide, /is_baeruri_operator\(\)/i);
  assert.match(decide, /from public\.saturday_meetings[\s\S]*for update/i);
  assert.match(decide, /request_version[\s\S]*p_expected_version/i);
  assert.match(decide, /p_expected_version\s+is\s+null/i);
  assert.match(decide, /errcode\s*=\s*'PT409'/i);
  assert.match(decide, /errcode\s*=\s*'P0002'/i);
  assert.match(decide, /status\s*=\s*'approved'/i);
  assert.match(decide, /confirmed_at\s*=\s*coalesce\(confirmed_at\s*,\s*now\(\)\)/i);
  assert.match(decide, /insert into public\.attendance/i);
  assert.match(decide, /attendance_type[\s\S]*'attending'/i);
  assert.match(decide, /checked_in[\s\S]*false/i);
  assert.doesNotMatch(decide, /insert into public\.fee_payments/i);
  assert.doesNotMatch(decide, /update public\.fee_payments/i);
  assert.doesNotMatch(decide, /set_guest_fee_paid|finalize_guest_selection/i);
});

test("rejection and revocation remove future eligibility without rewriting matches", () => {
  const decide = body("decide_meeting_guest_invite_application");
  assert.match(decide, /'reject'|'rejected'/i);
  assert.match(decide, /'revoke'|'revoked'/i);
  assert.match(decide, /meeting_guest_confirmation_audit/i);
  assert.match(decide, /public\.attendance/i);
  assert.match(decide, /public\.court_wait_queue/i);
  assert.doesNotMatch(decide, /update public\.court_matches/i);
  assert.doesNotMatch(decide, /delete from public\.court_matches/i);
  assert.doesNotMatch(decide, /delete from public\.guest_applications/i);
});

test("new RPC and audit table expose only explicit authenticated operator boundaries", () => {
  assert.match(sql, /revoke all on function public\.decide_meeting_guest_invite_application/i);
  assert.match(sql, /grant execute on function public\.decide_meeting_guest_invite_application[\s\S]*to authenticated/i);
  assert.match(sql, /alter table public\.meeting_guest_confirmation_audit enable row level security/i);
  assert.match(sql, /revoke all on (?:table )?public\.meeting_guest_confirmation_audit from public\s*,?\s*anon\s*,?\s*authenticated/i);
});

test("legacy selection cannot select or mass-reject shared invite applications", () => {
  const finalize = body("finalize_guest_selection");
  assert.match(finalize, /application_source\s*(?:(?:<>|!=)\s*'legacy'|=\s*'shared_invite')[\s\S]*errcode\s*=\s*'42501'/i);
  assert.ok(
    (finalize.match(/application_source\s*=\s*'legacy'/gi) ?? []).length >= 3,
    "legacy selection counts, selected-row loop, and unrelated rejection must all be legacy-scoped",
  );
  assert.doesNotMatch(finalize, /meeting_guest_confirmation_audit/i);
});

test("legacy status and fee RPCs cannot route shared invite state", () => {
  for (const name of ["set_guest_application_status", "set_guest_fee_paid"]) {
    const source = body(name);
    assert.match(source, /(?:application_source|\bsource)\s*(?:(?:<>|!=)\s*'legacy'|=\s*'shared_invite')[\s\S]*errcode\s*=\s*'42501'/i);
    assert.doesNotMatch(source, /meeting_guest_confirmation_audit/i);
    assert.doesNotMatch(source, /request_version\s*=\s*request_version\s*\+/i);
  }
});

test("runtime active-match fixture checks in every otherwise eligible player", () => {
  assert.match(runtimeScenario, /manage_member_attendance\([\s\S]*:'guest_a'[\s\S]*'attending'\s*,\s*true\s*\)/i);
  assert.match(runtimeScenario, /count\(\*\)\s*=\s*4[\s\S]*participation_checked_in/i);
});

test("runtime fixture uses initial mutation version zero for every direct match insert", () => {
  const inserts = [...runtimeScenario.matchAll(/insert into public\.court_matches[\s\S]*?;/gi)]
    .map((match) => match[0]);
  assert.equal(inserts.length, 2, "fixture should create exactly active and finished history rows");
  for (const statement of inserts) {
    assert.match(statement, /,\s*0\s*\);\s*$/i);
  }
});
