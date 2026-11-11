import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const shell=readFileSync(new URL("../src/components/layout/AppShell.jsx",import.meta.url),"utf8");
const nav=readFileSync(new URL("../src/components/layout/AppShellNavigation.jsx",import.meta.url),"utf8");
const globalCss=readFileSync(new URL("../src/index.css",import.meta.url),"utf8");
const document=readFileSync(new URL("../index.html",import.meta.url),"utf8");

test("mobile shell uses fixed inset to size viewport without conflicting 100dvh",()=>{
  assert.match(shell,/className="fixed inset-0 flex min-h-0 w-full flex-col overflow-hidden/);
  assert.doesNotMatch(shell,/fixed inset-0 flex h-\\[100dvh\\]/);
  assert.match(shell,/min-\\[1200px\\]:static/);
});
test("mobile content scrolls independently of navigation and header",()=>{
  assert.match(shell,/ref=\\{mainScrollRef\\}[\\s\\S]*?flex-1 overflow-y-auto/);
  assert.match(nav,/baeruri-mobile-header z-30 shrink-0/);
  assert.match(nav,/aria-label="주요 메뉴"[\\s\\S]*?shrink-0/);
});
test("iOS safe areas remain supported without duplicate viewport heights",()=>{
  assert.match(document,/viewport-fit=cover/);
  assert.match(nav,/env\\(safe-area-inset-bottom\\)/);
  assert.match(globalCss,/--baeruri-safe-area-top: env\\(safe-area-inset-top/);
});
