import React from "react";
import { createRoot } from "react-dom/client";
import { CourtBoard } from "../../src/components/screens/LiveCourt/CourtBoard";
import { GameHistory } from "../../src/components/screens/LiveCourt/GameHistory";
import { ParticipationSummary } from "../../src/components/ui/ParticipationPanel";
import "../../src/index.css";

const players = {
  p1: { id: "p1", name: "박숙현", level: "B" }, p2: { id: "p2", name: "추현지", level: "C" },
  p3: { id: "p3", name: "주현희", level: "C" }, p4: { id: "p4", name: "박은미", level: "D" },
  p5: { id: "p5", name: "김가나다라마바사", level: "A" }, p6: { id: "p6", name: "정연희", level: "C" },
  p7: { id: "p7", name: "하미함", level: "B" }, p8: { id: "p8", name: "김유미", level: "C" },
};
const courts = [
  { name: "1코트", status: "경기중", startedAt: Date.now() - 542000, gameId: "m1", a: [players.p1, players.p2], b: [players.p3, players.p4] },
  { name: "2코트", status: "경기중", startedAt: Date.now() - 188000, gameId: "m2", a: [players.p5, players.p6], b: [players.p7, players.p8] },
  { name: "3코트", status: "대기", startedAt: null, gameId: null, a: [], b: [] },
];
const history = [
  { id: "h1", matchNumber: 7, court: "2코트", resultCode: "no_record", resultLabel: "무기록", endedAt: "2026-11-06T13:20:00+09:00", endedAtLabel: "2026. 11. 6. 오후 1:20", a: [players.p1, players.p3], b: [players.p2, players.p4] },
  { id: "h2", matchNumber: 6, court: "1코트", resultCode: null, resultLabel: "결과 미기록", endedAt: "2026-11-06T13:10:00+09:00", endedAtLabel: "2026. 11. 6. 오후 1:10", a: [players.p5, players.p6], b: [players.p7, players.p8] },
  { id: "h3", matchNumber: 5, court: "1코트", resultCode: "team_a", resultLabel: "A팀 승", endedAt: "2026-11-06T13:00:00+09:00", endedAtLabel: "2026. 11. 6. 오후 1:00", a: [players.p1, players.p2], b: [players.p3, players.p4] },
];
const rows = [
  { member_id: "p1", name: "박숙현", checked_in: true, assigned: true, state: "ACTIVE" },
  { member_id: "p2", name: "추현지", checked_in: true, assigned: true, state: "ACTIVE" },
  { member_id: "p3", name: "주현희", checked_in: true, assigned: false, state: "ACTIVE" },
  { member_id: "p4", name: "박은미", checked_in: true, assigned: false, state: "RESTING" },
  { member_id: "p5", name: "김가나다라마바사", checked_in: true, assigned: false, state: "FINISHED_TODAY" },
  { member_id: "p6", name: "정연희", checked_in: false, assigned: false, state: "ACTIVE" },
];
const directory = { rows, ready: true, saving: false, error: "", approve: async () => ({ message: "" }) };
const noop = () => {};

function Harness() {
  return <main className="mx-auto max-w-7xl space-y-6 bg-baeruri-background p-4 text-baeruri-text sm:p-6">
    <header><p className="text-sm font-semibold text-baeruri-pink">정모 게임</p><h1 className="font-baeruri-display mt-1 text-[24px]">현장운영 카드 검증</h1><p className="mt-2 text-sm text-baeruri-secondary">합성 데이터만 사용하며 네트워크 요청은 없습니다.</p></header>
    <ParticipationSummary directory={directory} eligibleCount={1} />
    <section><div className="mb-3 flex items-end justify-between"><div><p className="text-xs font-semibold text-baeruri-pink">경기 운영</p><h2 className="font-baeruri-display mt-1 text-[22px]">현재 경기</h2></div><span className="text-xs text-baeruri-muted">3개 코트</span></div><CourtBoard activeCourts={courts} activeQueue={["p3", "p4"]} formatElapsed={() => "09:02 진행중"} displayName={(value) => players[value]?.name || value?.name || String(value)} displayTeam={(team) => team.map((player) => player.name).join(" + ")} endGame={noop} cancelGame={noop} replaceCourtPlayer={noop} canManage /></section>
    <GameHistory gameResults={history} displayTeam={(team) => team.map((player) => player.name).join(" + ")} source="server" />
  </main>;
}

createRoot(document.getElementById("root")).render(<Harness />);
