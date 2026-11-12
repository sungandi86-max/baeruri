import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const courtBoard = fs.readFileSync("src/components/screens/LiveCourt/CourtBoard.jsx", "utf8");
const gameHistory = fs.readFileSync("src/components/screens/LiveCourt/GameHistory.jsx", "utf8");
const participation = fs.readFileSync("src/components/ui/ParticipationPanel.jsx", "utf8");

test("mobile court board keeps all courts visible while focusing one court", () => {
  assert.match(courtBoard, /role="tablist"/);
  assert.match(courtBoard, /aria-label="운영 코트 선택"/);
  assert.match(courtBoard, /aria-selected=\{selected\}/);
  assert.match(courtBoard, /setSelectedCourtName\(court\.name\)/);
  assert.match(courtBoard, /md:hidden/);
});

test("desktop court board restores three courts in one row without weakening actions", () => {
  assert.match(courtBoard, /md:grid-cols-2 min-\[1400px\]:grid-cols-3/);
  assert.match(courtBoard, /min-h-\[52px\]/);
  assert.match(courtBoard, /disabled=\{saving\}/);
  assert.match(courtBoard, /cancelGame/);
  assert.match(courtBoard, /window\.confirm/);
});

test("court detail uses a readable two-versus-two team hierarchy", () => {
  assert.match(courtBoard, /A팀/);
  assert.match(courtBoard, /B팀/);
  assert.match(courtBoard, />VS</);
  assert.match(courtBoard, /overflow-wrap:anywhere/);
});

test("game history is recent-first and never invents a zero score", () => {
  assert.match(gameHistory, /sortRecentGames/);
  assert.match(gameHistory, /resultLabel\s*\|\|\s*game\.winner/);
  assert.match(gameHistory, /결과 미기록/);
  assert.match(gameHistory, /무기록/);
  assert.doesNotMatch(gameHistory, /0\s*:\s*0/);
});

test("game history exposes date, match number, court and separate teams", () => {
  assert.match(gameHistory, /matchNumber/);
  assert.match(gameHistory, /endedAtLabel/);
  assert.match(gameHistory, /A팀/);
  assert.match(gameHistory, /B팀/);
  assert.match(gameHistory, /PlayerName/);
});

test("participation summary gives assigned players their own non-overlapping state", () => {
  assert.match(participation, /assigned/);
  assert.match(participation, /경기 배정 중/);
  assert.match(participation, /경기 참여 가능/);
  assert.match(participation, /현장 미출석/);
  assert.match(participation, /eligibleCount/);
});
