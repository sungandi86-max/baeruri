import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

import {
  buildSupabaseCourts,
  canReduceCourtCount,
  resolveCourtQueueRows,
  selectActiveCourts,
} from "../src/hooks/court/courtModel.js";

test("Server queue ignores poisoned Legacy rows when remote loading or failed", () => {
  const poisonedLegacy = ["legacy-player"];

  assert.deepEqual(resolveCourtQueueRows({ supabaseMode: true, source: "loading", remoteRows: [], legacyRows: poisonedLegacy }), []);
  assert.deepEqual(resolveCourtQueueRows({ supabaseMode: true, source: "degraded", remoteRows: [], legacyRows: poisonedLegacy }), []);
});

test("Server queue uses remote rows and Legacy mode keeps its existing rows", () => {
  const remoteRows = ["server-player"];
  const legacyRows = ["legacy-player"];

  assert.deepEqual(resolveCourtQueueRows({ supabaseMode: true, source: "remote", remoteRows, legacyRows }), remoteRows);
  assert.deepEqual(resolveCourtQueueRows({ supabaseMode: false, source: "legacy", remoteRows, legacyRows }), legacyRows);
});

test("in-flight remote courts remain visible and block reducing configured courts", () => {
  const courts = buildSupabaseCourts([
    {
      id: "match-3",
      court_number: 3,
      status: "playing",
      player1_member_id: "p1",
      player2_member_id: "p2",
      player3_member_id: "p3",
      player4_member_id: "p4",
      started_at: "2026-11-07T06:00:00.000Z",
    },
  ], 2);

  assert.equal(courts.length, 3);
  assert.equal(selectActiveCourts(courts, 2).at(-1).gameId, "match-3");
  assert.equal(canReduceCourtCount(courts, 2), false);
});

test("both staff and member Server error surfaces expose a retry action", () => {
  const liveCourtSource = fs.readFileSync("src/components/screens/LiveCourt/index.jsx", "utf8");
  const connectionStatusSource = fs.readFileSync("src/components/screens/LiveCourt/CourtConnectionStatus.jsx", "utf8");
  const memberStatusSource = fs.readFileSync("src/components/screens/LiveCourt/MemberGameStatus.jsx", "utf8");

  assert.match(liveCourtSource, /onRetry=\{retryCourtConnection\}/);
  assert.match(connectionStatusSource, /onClick=\{onRetry\}/);
  assert.match(memberStatusSource, /onClick=\{onRetry\}/);
  assert.match(memberStatusSource, />다시 시도<\/button>/);
});
