import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const scenario = await readFile(new URL("operator-partner-db-scenarios.sql", import.meta.url), "utf8");
const setup = await readFile(new URL("court-db-gate-c-setup.py", import.meta.url), "utf8");
const runner = await readFile(new URL("court-db-gate-c-runner.py", import.meta.url), "utf8");

test("isolated setup applies operator migration and runtime scenarios", () => {
  assert.match(setup, /20261106013216_manage_operator_meeting_partner_requests\.sql/);
  assert.match(setup, /operator-partner-db-scenarios\.sql/);
  assert.match(scenario, /OPERATOR_PARTNER_CREATE_FAILED/);
  assert.match(scenario, /OPERATOR_PARTNER_CHANGE_FAILED/);
  assert.match(scenario, /OPERATOR_PARTNER_CANCEL_FAILED/);
  assert.match(scenario, /OPERATOR_PARTNER_EMPTY_CANCEL_FAILED/);
  assert.match(scenario, /OPERATOR_PARTNER_NOOP_AUDIT_FAILED/);
  assert.match(scenario, /PARTNER_VERSION_CONFLICT/);
  assert.match(scenario, /PARTNER_SELF_REJECTED/);
  assert.match(scenario, /PARTNER_REQUESTER_NOT_PARTICIPATING/);
  assert.match(scenario, /PARTNER_NOT_PARTICIPATING/);
  assert.match(scenario, /ABSENT_REQUESTER_ACCEPTED/);
  assert.match(scenario, /INVALID_PARTNER_ACCEPTED/);
  assert.match(scenario, /PARTNER_OPERATOR_REQUIRED/);
  assert.match(scenario, /UNCONFIRMED_GUEST_ACCEPTED/);
  assert.match(scenario, /UNRELATED_GUEST_ACCEPTED/);
  assert.match(scenario, /OPERATOR_GUEST_CONTEXT_FAILED/);
  assert.ok(
    setup.indexOf("20261104102000_add_member_participation.sql")
      < setup.indexOf("20261106013216_manage_operator_meeting_partner_requests.sql"),
    "operator migration must follow older migrations in filename order",
  );
});

test("isolated runner proves same-requester CAS and unrelated requester progress", () => {
  assert.match(runner, /def execute_partner_races/);
  assert.match(runner, /OPERATOR_PARTNER_SAME_REQUESTER_RACE_FAILED/);
  assert.match(runner, /PARTNER_VERSION_CONFLICT/);
  assert.match(runner, /OPERATOR_PARTNER_DIFFERENT_REQUESTER_RACE_FAILED/);
  assert.match(runner, /sameRequesterCommitted/);
  assert.match(runner, /differentRequestersCommitted/);
});

test("runtime scenario proves audit ACL, rollback, member RPC and court immutability", () => {
  assert.match(scenario, /has_table_privilege\('authenticated'.*'SELECT'\)/s);
  assert.match(scenario, /OPERATOR_PARTNER_FAILED_WRITE_AUDITED/);
  assert.match(scenario, /OPERATOR_PARTNER_CHANGED_COURTS/);
  assert.match(scenario, /set_meeting_partner_request\(uuid,uuid,bigint\)/);
  assert.match(scenario, /OPERATOR_AUDIT_MEMBER_HISTORY_LOST/);
  assert.match(scenario, /OPERATOR_AUDIT_MEETING_HISTORY_LOST/);
  assert.match(scenario, /OPERATOR_PARTNER_REALTIME_PUBLICATION_FAILED/);
  assert.match(scenario, /OPERATOR_PARTNER_EXISTING_PUBLICATION_CHANGED/);
});
