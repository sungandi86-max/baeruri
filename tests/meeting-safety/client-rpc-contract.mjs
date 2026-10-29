import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { transformWithOxc } from "vite";

const serviceSource = fs.readFileSync("src/services/courtMatches.js", "utf8");
const hookSource = fs.readFileSync("src/hooks/useCourtMatches.js", "utf8");
const actionsSource = fs.readFileSync("src/hooks/court/createGameActions.js", "utf8");
const boardSource = fs.readFileSync("src/components/screens/LiveCourt/CourtBoard.jsx", "utf8");
const liveCourtSource = fs.readFileSync("src/components/screens/LiveCourt/index.jsx", "utf8");
const drawRecommendSource = fs.readFileSync("src/components/screens/LiveCourt/DrawRecommend.jsx", "utf8");
const attendanceManageSource = fs.readFileSync("src/components/screens/AttendanceManage.jsx", "utf8");
const toastSource = fs.readFileSync("src/hooks/useToast.jsx", "utf8");
const badgeSource = fs.readFileSync("src/components/ui/Badge.jsx", "utf8");

assert.match(serviceSource, /mutation_version/);
assert.match(serviceSource, /result_code/);
assert.match(serviceSource, /supabase\.rpc\("mutate_court_match"/);
assert.doesNotMatch(serviceSource, /\.from\("court_matches"\)\s*\n?\s*\.insert\(/);
assert.doesNotMatch(serviceSource, /\.from\("court_matches"\)\s*\n?\s*\.update\(/);
assert.match(hookSource, /matchesRef/);
assert.match(hookSource, /mutationInFlightRef/);
assert.match(hookSource, /mutationInFlightRef\.current\.has\(key\)/);
assert.match(hookSource, /mutationInFlightRef\.current\.add\(key\)/);
assert.match(hookSource, /mutationInFlightRef\.current\.delete\(key\)/);
assert.match(hookSource, /finish = async \(matchId, resultCode\)/);
assert.match(hookSource, /\["40001", "23505", "23514", "55000", "P0002"\]\.includes\(error\?\.code\)\) await refresh\(\)/);
assert.match(hookSource, /!Number\.isInteger\(incomingVersion\)/);
assert.doesNotMatch(actionsSource, /replacePlayers\(court\.gameId, \[\.\.\.court\.a/);
assert.match(actionsSource, /supabaseCourt\.finish\(gameId, resultCode\)/);
const cancelBody = actionsSource.match(/const cancelGame = async[\s\S]*?\n  };/)?.[0] || "";
assert.match(cancelBody, /supabaseCourt\.cancel\(court\.gameId\)/);
assert.doesNotMatch(cancelBody, /setGameResults|applyCompletedGameToPartnerRequests|setRecentPairs/);
assert.match(boardSource, /window\.confirm/);
assert.match(boardSource, /disabled=\{saving\}/);
assert.match(liveCourtSource, /saving: courtSaving/);
assert.match(drawRecommendSource, /disabled=\{saving\} onClick=\{startGame\}/);
assert.match(drawRecommendSource, /saving \? "경기 저장 중" : "경기 시작"/);
assert.match(badgeSource, /shrink-0/);
assert.match(badgeSource, /whitespace-nowrap/);
for (const tone of ["slate", "navy", "blue", "sky", "pink", "green", "amber", "red", "gray", "plain"]) {
  assert.match(badgeSource, new RegExp(`\\s${tone}:`));
}
assert.match(badgeSource, /sky: tones\.blue/);
assert.match(badgeSource, /gray: tones\.slate/);
assert.match(badgeSource, /plain: tones\.slate/);
assert.match(attendanceManageSource, /<Badge[^>]*>\{row\.participantType\}<\/Badge>/);
assert.match(attendanceManageSource, /게스트 참가자/);
assert.match(drawRecommendSource, /<Badge tone="navy">파트너 요청 적용<\/Badge>/);
assert.match(toastSource, /w-\[calc\(100%-32px\)\] max-w-sm/);
assert.match(toastSource, /min-w-0 flex-1 break-keep \[overflow-wrap:anywhere\]/);

const transformedDrawRecommend = await transformWithOxc(drawRecommendSource, "DrawRecommend.jsx", { lang: "jsx" });
const renderContext = vm.createContext({});
const drawModule = new vm.SourceTextModule(transformedDrawRecommend.code, { context: renderContext, identifier: "DrawRecommend.jsx" });
await drawModule.link(async (specifier) => {
  if (specifier === "react/jsx-runtime") {
    return new vm.SourceTextModule(`
      export const Fragment = Symbol.for("react.fragment");
      export function jsx(type, props) { return { type, props: props || {} }; }
      export const jsxs = jsx;
    `, { context: renderContext, identifier: "react/jsx-runtime" });
  }
  if (specifier === "react") {
    return new vm.SourceTextModule(`
      const Fragment = Symbol.for("react.fragment");
      function createElement(type, props, ...children) {
        return { type, props: { ...(props || {}), children: children.length <= 1 ? children[0] : children } };
      }
      const React = { createElement, Fragment };
      export { Fragment, createElement };
      export default React;
    `, { context: renderContext, identifier: "react" });
  }
  if (specifier.endsWith("/Button")) return new vm.SourceTextModule("export function Button(){}", { context: renderContext, identifier: specifier });
  if (specifier.endsWith("/Card")) return new vm.SourceTextModule("export function Card(){};export function CardContent(){}", { context: renderContext, identifier: specifier });
  if (specifier.endsWith("/Badge")) return new vm.SourceTextModule("export function Badge(){}", { context: renderContext, identifier: specifier });
  if (specifier.endsWith("/EmptyState")) return new vm.SourceTextModule("export function EmptyState(){}", { context: renderContext, identifier: specifier });
  throw new Error(`Unexpected DrawRecommend import: ${specifier}`);
});
await drawModule.evaluate();

const actionContext = vm.createContext({});
const actionModule = new vm.SourceTextModule(actionsSource, { context: actionContext, identifier: "hooks/court/createGameActions.js" });
await actionModule.link(async (specifier) => {
  if (specifier.endsWith("/drawSafety")) return new vm.SourceTextModule("export function validateDrawPlayers(){}", { context: actionContext, identifier: specifier });
  if (specifier.endsWith("/partnerRequests")) return new vm.SourceTextModule("export function applyCompletedGameToPartnerRequests(){}", { context: actionContext, identifier: specifier });
  if (specifier.endsWith("/courtModel")) return new vm.SourceTextModule("export function parseCourtNumber(){}", { context: actionContext, identifier: specifier });
  throw new Error(`Unexpected createGameActions import: ${specifier}`);
});
await actionModule.evaluate();
assert.equal(actionModule.namespace.toCourtMatchResultCode("A팀 승"), "team_a");
assert.equal(actionModule.namespace.toCourtMatchResultCode("B팀 승"), "team_b");
assert.equal(actionModule.namespace.toCourtMatchResultCode("무기록"), "no_record");
assert.equal(actionModule.namespace.toCourtMatchResultCode(""), null);
assert.equal(actionModule.namespace.toCourtMatchResultCode("A승"), null);

function createServerFinishHarness(finishResult = null) {
  const finishCalls = [];
  const toasts = [];
  let legacyResultWrites = 0;
  let postSuccessUpdates = 0;
  const context = {
    activeCourts: [{ name: "1코트", status: "경기중", gameId: "match-1", a: ["p1", "p2"], b: ["p3", "p4"] }],
    canManage: true,
    matchType: "성별무관",
    selectedEvent: { id: "meeting-1", title: "테스트 정모" },
    setGameResults() { legacyResultWrites += 1; },
    setPartnerRequests() { postSuccessUpdates += 1; },
    setRecentPairs() { postSuccessUpdates += 1; },
    showToast(message, tone) { toasts.push({ message, tone }); },
    supabaseCourt: {
      async finish(matchId, resultCode) {
        finishCalls.push({ matchId, resultCode });
        return finishResult || { ok: true, match: { id: matchId, result_code: resultCode } };
      },
    },
    supabaseMode: true,
    supabaseQueue: { async refresh() {} },
  };
  context.getCurrentState = () => context;
  return {
    actions: actionModule.namespace.createGameActions(context), finishCalls, toasts,
    get legacyResultWrites() { return legacyResultWrites; },
    get postSuccessUpdates() { return postSuccessUpdates; },
  };
}

for (const [winner, resultCode] of [["A팀 승", "team_a"], ["B팀 승", "team_b"], ["무기록", "no_record"]]) {
  const harness = createServerFinishHarness();
  await harness.actions.endGame("1코트", winner);
  assert.deepEqual(harness.finishCalls, [{ matchId: "match-1", resultCode }]);
  assert.equal(harness.legacyResultWrites, 0);
  assert.equal(harness.postSuccessUpdates, 2);
  assert.equal(harness.toasts.at(-1)?.message, `1코트 경기 종료 · ${winner}`);
}
for (const winner of [undefined, null, "", "A승"]) {
  const harness = createServerFinishHarness();
  await harness.actions.endGame("1코트", winner);
  assert.equal(harness.finishCalls.length, 0);
  assert.deepEqual(harness.toasts, [{ message: "경기 결과를 다시 선택해주세요.", tone: "amber" }]);
  assert.equal(harness.legacyResultWrites, 0);
  assert.equal(harness.postSuccessUpdates, 0);
}
const failedFinish = createServerFinishHarness({ ok: false, message: "다른 운영진이 먼저 변경했어요. 최신 상태를 불러왔습니다." });
await failedFinish.actions.endGame("1코트", "A팀 승");
assert.equal(failedFinish.finishCalls.length, 1);
assert.equal(failedFinish.legacyResultWrites, 0);
assert.equal(failedFinish.postSuccessUpdates, 0);
assert.deepEqual(failedFinish.toasts, [{ message: "다른 운영진이 먼저 변경했어요. 최신 상태를 불러왔습니다.", tone: "amber" }]);

function findNodes(node, predicate, found = []) {
  if (!node || typeof node !== "object") return found;
  if (predicate(node)) found.push(node);
  const children = node.props?.children;
  for (const child of Array.isArray(children) ? children : [children]) findNodes(child, predicate, found);
  return found;
}

let startCalls = 0;
const drawProps = {
  next: { court: "1코트", a: ["a", "b"], b: ["c", "d"] }, activeQueue: [], currentCourtPlayers: [], partnerRequests: [],
  partnerA: "", setPartnerA() {}, partnerB: "", setPartnerB() {}, partnerRequestType: "normal", setPartnerRequestType() {},
  addPartnerRequest() {}, removePartnerRequest() {}, startGame() { startCalls += 1; }, displayName: String,
  displayTeam: (team) => team.join(" + "), teamScore: () => 2, getGender: () => "여", matchType: "성별무관", nextHasUnknownGuestGender: false,
};
const savingTree = drawModule.namespace.DrawRecommend({ ...drawProps, saving: true });
const savingStart = findNodes(savingTree, (node) => node.type?.name === "Button" && node.props?.onClick === drawProps.startGame)[0];
assert.equal(savingStart.props.disabled, true);
assert.equal(savingStart.props.children, "경기 저장 중");
if (!savingStart.props.disabled) savingStart.props.onClick();
assert.equal(startCalls, 0);
const readyTree = drawModule.namespace.DrawRecommend({ ...drawProps, saving: false });
const readyStart = findNodes(readyTree, (node) => node.type?.name === "Button" && node.props?.onClick === drawProps.startGame)[0];
assert.equal(readyStart.props.disabled, false);
assert.equal(readyStart.props.children, "경기 시작");
if (!readyStart.props.disabled) readyStart.props.onClick();
assert.equal(startCalls, 1);

const hookContext = vm.createContext({});
const testableHookSource = hookSource.replace("function applyRealtimeChange", "export function applyRealtimeChange");
const hookModule = new vm.SourceTextModule(testableHookSource, { context: hookContext, identifier: "hooks/useCourtMatches.js" });
await hookModule.link(async (specifier) => {
  if (specifier === "react") {
    return new vm.SourceTextModule("export const useCallback=()=>{};export const useEffect=()=>{};export const useMemo=()=>{};export const useRef=()=>({current:null});export const useState=()=>[null,()=>{}];", { context: hookContext, identifier: "react" });
  }
  return new vm.SourceTextModule("export const COURT_MATCH_STATUS={};export const cancelCourtMatch=()=>{};export const createCourtMatch=()=>{};export const fetchApprovedCourtMembers=()=>{};export const fetchCourtMatches=()=>{};export const finishCourtMatch=()=>{};export const getCourtMatchMutationErrorMessage=()=>'';export const removeCourtMatchesChannel=()=>{};export const sortCourtMatches=(rows)=>rows;export const startCourtMatch=()=>{};export const subscribeToCourtMatches=()=>{};export const updateCourtMatchPlayers=()=>{};export const resolveSupabaseMeeting=()=>{};", { context: hookContext, identifier: specifier });
});
await hookModule.evaluate();
const currentMatch = { id: "match-1", mutation_version: 4, status: "playing" };
assert.deepEqual(hookModule.namespace.applyRealtimeChange([currentMatch], { eventType: "UPDATE", new: { id: "match-1", status: "cancelled" } }), [currentMatch]);
assert.deepEqual(hookModule.namespace.applyRealtimeChange([currentMatch], { eventType: "UPDATE", new: { id: "match-1", mutation_version: "invalid", status: "cancelled" } }), [currentMatch]);
assert.deepEqual(hookModule.namespace.applyRealtimeChange([currentMatch], { eventType: "UPDATE", new: { id: "match-1", mutation_version: 3, status: "cancelled" } }), [currentMatch]);
assert.equal(hookModule.namespace.applyRealtimeChange([currentMatch], { eventType: "UPDATE", new: { id: "match-1", mutation_version: 5, status: "finished" } })[0].status, "finished");

const calls = [];
const joined = { id: "match-1", meeting_id: "meeting-1", mutation_version: 2, player1: { id: "p1" } };
const supabase = {
  rpc(name, args) {
    calls.push({ kind: "rpc", name, args });
    return Promise.resolve({ data: { id: "match-1" }, error: null });
  },
  from(table) {
    calls.push({ kind: "from", table });
    return {
      select() { return this; },
      eq() { return this; },
      single() { return Promise.resolve({ data: joined, error: null }); },
    };
  },
};
const context = vm.createContext({ __supabase: supabase });
const serviceModule = new vm.SourceTextModule(serviceSource, { context, identifier: "services/courtMatches.js" });
await serviceModule.link(async (specifier) => {
  assert.equal(specifier, "../lib/supabase");
  return new vm.SourceTextModule("export const supabase = globalThis.__supabase;", { context, identifier: "lib/supabase.js" });
});
await serviceModule.evaluate();

const operations = [
  ["createCourtMatch", { meetingId: "meeting-1", matchNumber: 3, courtNumber: 2, playerIds: ["p1", "p2", "p3", "p4"] }, "create"],
  ["startCourtMatch", { meetingId: "meeting-1", matchId: "match-1", expectedVersion: 1 }, "start"],
  ["updateCourtMatchPlayers", { meetingId: "meeting-1", matchId: "match-1", expectedVersion: 1, playerIds: ["p1", "p2", "p3", "p4"] }, "replace"],
  ["finishCourtMatch", { meetingId: "meeting-1", matchId: "match-1", expectedVersion: 1, resultCode: "team_a" }, "finish"],
  ["cancelCourtMatch", { meetingId: "meeting-1", matchId: "match-1", expectedVersion: 1 }, "cancel"],
];

for (const [exportName, input, operation] of operations) {
  calls.length = 0;
  const result = await serviceModule.namespace[exportName](input);
  assert.deepEqual(result, joined);
  const rpc = calls.find((call) => call.kind === "rpc");
  assert.equal(rpc.name, "mutate_court_match");
  assert.equal(rpc.args.p_operation, operation);
  assert.equal(rpc.args.p_meeting_id, "meeting-1");
  const expectedKeys = ["p_court_number", "p_expected_version", "p_match_id", "p_match_number", "p_meeting_id", "p_operation", "p_player_ids"];
  if (operation === "finish") expectedKeys.push("p_result_code");
  assert.deepEqual(Object.keys(rpc.args).sort(), expectedKeys.sort());
  if (operation === "create") {
    assert.equal(rpc.args.p_match_id, null);
    assert.equal(rpc.args.p_expected_version, null);
    assert.equal(rpc.args.p_match_number, 3);
    assert.equal(rpc.args.p_court_number, 2);
  } else {
    assert.equal(rpc.args.p_match_id, "match-1");
    assert.equal(rpc.args.p_expected_version, 1);
  }
  if (operation === "finish") assert.equal(rpc.args.p_result_code, "team_a");
  assert.equal(calls.filter((call) => call.kind === "from" && call.table === "court_matches").length, 1);
}

for (const resultCode of ["team_a", "team_b", "no_record"]) {
  calls.length = 0;
  await serviceModule.namespace.finishCourtMatch({ meetingId: "meeting-1", matchId: "match-1", expectedVersion: 1, resultCode });
  assert.equal(calls.find((call) => call.kind === "rpc").args.p_result_code, resultCode);
}
for (const resultCode of [undefined, null, "", "team_c"]) {
  calls.length = 0;
  await assert.rejects(
    serviceModule.namespace.finishCourtMatch({ meetingId: "meeting-1", matchId: "match-1", expectedVersion: 1, resultCode }),
    (error) => error?.code === "22023",
  );
  assert.equal(calls.length, 0);
}

const messages = new Map([
  ["40001", "다른 운영진이 먼저 변경했어요. 최신 상태를 불러왔습니다."],
  ["42501", "운영진 권한을 다시 확인해주세요."],
  ["23505", "이미 사용 중인 선수 또는 코트가 있어요. 최신 상태를 확인해주세요."],
  ["23514", "참석 상태와 경기 구성을 다시 확인해주세요."],
  ["55000", "현재 경기 상태에서는 요청을 처리할 수 없어요."],
  ["P0002", "경기를 찾지 못했어요. 최신 상태를 불러와주세요."],
  ["22023", "경기 요청 정보를 다시 확인해주세요."],
]);
for (const [code, expected] of messages) {
  assert.equal(serviceModule.namespace.getCourtMatchMutationErrorMessage({ code, message: "SECRET_RAW" }), expected);
}
assert.equal(serviceModule.namespace.getCourtMatchMutationErrorMessage({ code: "22023", message: "COURT_MATCH_RESULT_REQUIRED" }), "경기 결과를 다시 선택해주세요.");
assert.equal(serviceModule.namespace.getCourtMatchMutationErrorMessage({ code: "XX000", message: "SECRET_RAW" }), "경기 변경을 저장하지 못했어요. 잠시 후 다시 시도해주세요.");

console.log(JSON.stringify({ rpcOperations: 5, directWrites: 0, errorMappings: messages.size + 1, status: "PASS" }));
