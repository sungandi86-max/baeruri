import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const source = fs.readFileSync("src/services/courtMatchHistoryModel.js", "utf8");
const context = vm.createContext({ Date });
const module = new vm.SourceTextModule(source, { context, identifier: "services/courtMatchHistoryModel.js" });
await module.link(() => { throw new Error("The history model must remain dependency-free"); });
await module.evaluate();
const plain = (value) => JSON.parse(JSON.stringify(value));

const player = (id, name) => ({ id, name });
const base = {
  meeting_id: "meeting-1",
  court_number: 1,
  match_number: 1,
  player1_member_id: "p1",
  player2_member_id: "p2",
  player3_member_id: "p3",
  player4_member_id: "p4",
  player1: player("p1", "가람"),
  player2: player("p2", "나래"),
  player3: player("p3", "다온"),
  player4: player("p4", "라온"),
  mutation_version: 2,
  started_at: "2026-10-28T05:00:00Z",
  finished_at: "2026-10-28T05:10:00Z",
};
const matches = [
  { ...base, id: "a", result_code: "team_a", status: "finished", finished_at: "2026-10-28T05:10:00Z" },
  { ...base, id: "b", result_code: "team_b", status: "finished", finished_at: "2026-10-28T05:20:00Z" },
  { ...base, id: "n", result_code: "no_record", status: "finished", finished_at: "2026-10-28T05:30:00Z" },
  { ...base, id: "null", result_code: null, status: "finished", finished_at: "2026-10-28T05:40:00Z" },
  { ...base, id: "cancel", result_code: null, status: "cancelled", finished_at: "2026-10-28T05:50:00Z" },
  { ...base, id: "play", result_code: null, status: "playing", finished_at: null },
  { ...base, id: "wait", result_code: null, status: "waiting", finished_at: null },
  { ...base, id: "other", meeting_id: "meeting-2", result_code: "team_a", status: "finished", finished_at: "2026-10-28T06:00:00Z" },
];

assert.equal(module.namespace.getCourtMatchResultLabel("team_a"), "A팀 승");
assert.equal(module.namespace.getCourtMatchResultLabel("team_b"), "B팀 승");
assert.equal(module.namespace.getCourtMatchResultLabel("no_record"), "무기록");
assert.equal(module.namespace.getCourtMatchResultLabel(null), "결과 미기록");

const readModels = module.namespace.buildServerCourtMatchReadModels(matches, { meetingIds: ["meeting-1"] });
assert.equal(readModels.length, 7);
assert.deepEqual(plain(readModels[0].a), ["가람", "나래"]);
assert.deepEqual(plain(readModels[0].b), ["다온", "라온"]);
assert.deepEqual(plain(readModels[0].teamAIds), ["p1", "p2"]);
assert.equal(readModels[0].meetingId, "meeting-1");
assert.equal(readModels[0].mutationVersion, 2);

const history = module.namespace.selectCompletedCourtMatchHistory(readModels);
assert.deepEqual(plain(history.map((match) => match.id)), ["null", "n", "b", "a"]);
assert.deepEqual(plain(history.map((match) => match.resultLabel)), ["결과 미기록", "무기록", "B팀 승", "A팀 승"]);

const totals = module.namespace.summarizeCourtMatchHistory(history);
assert.deepEqual(plain(totals), {
  games: 4,
  decidedGames: 2,
  noRecordGames: 2,
  playerGames: 16,
  wins: 4,
  losses: 4,
});
assert.deepEqual(plain(module.namespace.summarizeMemberCourtMatches(history, "p1")), {
  games: 4,
  wins: 1,
  losses: 1,
  noRecord: 2,
});

const legacy = module.namespace.buildLegacyCourtMatchReadModels([{ id: "legacy-1", eventId: "meeting-1", court: "2코트", a: ["가람", "나래"], b: ["다온", "라온"], winner: "A팀 승", endedAt: "2026. 10. 28." }]);
assert.equal(legacy[0].source, "legacy");
assert.equal(legacy[0].resultCode, "team_a");
assert.deepEqual(plain(module.namespace.selectCourtMatchSource({ source: "server", serverMatches: history, legacyMatches: legacy })), plain(history));
assert.deepEqual(plain(module.namespace.selectCourtMatchSource({ source: "server", serverMatches: [], legacyMatches: legacy })), []);
assert.deepEqual(plain(module.namespace.selectCourtMatchSource({ source: "legacy", serverMatches: history, legacyMatches: legacy })), plain(legacy));

const memberRowsSource = fs.readFileSync("src/components/screens/memberExerciseRows.js", "utf8");
const memberRowsModule = new vm.SourceTextModule(memberRowsSource, { context, identifier: "components/screens/memberExerciseRows.js" });
await memberRowsModule.link(async (specifier) => {
  if (specifier.endsWith("/courtMatchHistoryModel.js")) return module;
  if (specifier.endsWith("/identity.js")) {
    return new vm.SourceTextModule("export function getMemberDisplayName(person,{fallback='' }={}){return person?.name||fallback}", { context, identifier: specifier });
  }
  throw new Error(`Unexpected member rows import: ${specifier}`);
});
await memberRowsModule.evaluate();

const member = { id: "p1", name: "가람", supabaseMember: { id: "p1" } };
const legacyConflict = [{ id: "local", eventId: "meeting-1", a: ["p1", "p2"], b: ["p3", "p4"], winner: "B팀 승", endedAt: "2026-10-28" }];
const serverRows = memberRowsModule.namespace.resolveMemberExerciseRows({ member, events: [{ id: "meeting-1", title: "정모" }], gameResults: legacyConflict, remote: { source: "server", matches } });
assert.equal(serverRows.some((row) => row.id === "legacy-local"), false);
assert.equal(serverRows.some((row) => row.id === "remote-cancel"), false);
assert.equal(serverRows.find((row) => row.id === "remote-a")?.result, "A팀 승");
assert.equal(serverRows.find((row) => row.id === "remote-b")?.outcome, "loss");
assert.equal(serverRows.find((row) => row.id === "remote-null")?.result, "결과 미기록");
const failedServerRows = memberRowsModule.namespace.resolveMemberExerciseRows({ member, gameResults: legacyConflict, remote: { source: "server", matches: [] } });
assert.deepEqual(plain(failedServerRows), []);
const legacyOnlyRows = memberRowsModule.namespace.resolveMemberExerciseRows({ member, gameResults: legacyConflict, remote: { source: "legacy", matches: [] } });
assert.equal(legacyOnlyRows.length, 1);
assert.equal(legacyOnlyRows[0].outcome, "loss");

const hookSource = fs.readFileSync("src/hooks/useCourtMatchHistory.js", "utf8");
assert.doesNotMatch(hookSource, /fallback/i);
assert.match(hookSource, /source: "server"/);
assert.match(hookSource, /subscribeToCourtMatches/);
assert.match(hookSource, /matches: \[\]/);
assert.match(fs.readFileSync("src/components/screens/MemberExercise.jsx", "utf8"), /다시 시도/);
assert.match(fs.readFileSync("src/components/screens/LiveCourt/GameHistory.jsx", "utf8"), /source === "legacy"/);
assert.match(fs.readFileSync("src/components/screens/StatsView.jsx", "utf8"), /summarizeCourtMatchHistory/);
assert.match(fs.readFileSync("src/components/screens/EventDetail.jsx", "utf8"), /serverEventResults/);
assert.match(fs.readFileSync("src/components/screens/LiveCourt/index.jsx", "utf8"), /supabaseMode \? serverGameResults : gameResults/);
assert.match(fs.readFileSync("src/components/layout/AppScreenRouter.jsx", "utf8"), /StatsView[^;]+currentMember=\{viewer\.authMember\}/);
assert.match(fs.readFileSync("src/services/courtMatches.js", "utf8"), /status, result_code, mutation_version/);

console.log(JSON.stringify({ assertions: 43, status: "PASS" }));
