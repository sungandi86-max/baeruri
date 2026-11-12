import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const navigation = readFileSync(new URL("../src/constants/navigation.js", import.meta.url), "utf8");
const appShell = readFileSync(new URL("../src/components/layout/AppShell.jsx", import.meta.url), "utf8");
const shellNavigation = readFileSync(new URL("../src/components/layout/AppShellNavigation.jsx", import.meta.url), "utf8");
const liveCourt = readFileSync(new URL("../src/components/screens/LiveCourt/index.jsx", import.meta.url), "utf8");

test("operator bottom navigation exposes exactly five field-focused hubs", () => {
  assert.match(navigation, /\? \["home", "guest", "board", "exercise", "game"\]/);
  assert.match(navigation, /id: "game",[\s\S]*?mobileLabel: "현장운영"/);
  assert.match(shellNavigation, /aria-label="전체 메뉴 열기"/);
});

test("ordinary member and guest bottom navigation remains unchanged", () => {
  assert.match(navigation, /\? \["home", "guest", "board", "exercise", "profile"\]\s*:\s*\["home", "board", "exercise", "profile"\]/);
});

test("field operation entry preserves a selected meeting or chooses the primary visible meeting", () => {
  assert.match(appShell, /selectedEventId\s*\|\|\s*getPrimaryEvent\(visibleEvents\)\?\.id/);
  assert.match(appShell, /notificationNavigation\.selectEvent\(fieldEventId\)/);
});

test("bottom navigation participates in browser back and forward without duplicate entries", () => {
  assert.match(appShell, /window\.history\.pushState/);
  assert.match(appShell, /window\.addEventListener\("popstate"/);
  assert.match(appShell, /if \(activeTab === tabName\) return/);
});

test("field operation screen links attendance and partner management with a 48px target", () => {
  assert.match(liveCourt, /onNavigate\("참석관리"\)/);
  assert.match(liveCourt, /참석·파트너 관리/);
  assert.match(liveCourt, /min-h-12/);
  assert.match(liveCourt, /\[&_button\]:min-h-12/);
});
