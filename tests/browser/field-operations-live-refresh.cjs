const assert = require("node:assert/strict");
const http = require("node:http");
const { spawn } = require("node:child_process");
const path = require("node:path");

const { chromium } = require(process.env.PLAYWRIGHT_CORE_PATH || "playwright-core");
const root = path.resolve(__dirname, "../..");
const appPort = 55400;
const apiPort = 55401;
const state = new Map([
  ["meeting-a", { court: "경기 중", queue: 8, plans: 1, attendance: 12 }],
  ["meeting-b", { court: "대기", queue: 4, plans: 0, attendance: 8 }],
]);
const streams = new Set();

function json(response, status, body) {
  response.writeHead(status, { "content-type": "application/json", "access-control-allow-origin": "*" });
  response.end(JSON.stringify(body));
}

const server = http.createServer((request, response) => {
  const url = new URL(request.url, `http://127.0.0.1:${apiPort}`);
  if (request.method === "OPTIONS") { response.writeHead(204, { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "GET,POST,OPTIONS" }); return response.end(); }
  if (url.pathname === "/state") return json(response, 200, state.get(url.searchParams.get("meetingId")));
  if (url.pathname === "/events") {
    response.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive", "access-control-allow-origin": "*" });
    response.write(": connected\n\n"); streams.add(response); request.on("close", () => streams.delete(response)); return;
  }
  if (url.pathname === "/mutate" && request.method === "POST") {
    let body = ""; request.on("data", (chunk) => { body += chunk; }); request.on("end", () => {
      const { meetingId, operation } = JSON.parse(body); const current = state.get(meetingId); let source = "matches";
      if (operation === "finish") { current.court = "종료"; current.queue += 4; }
      if (operation === "start-plan") { current.court = "경기 중"; current.plans = 0; current.queue -= 4; }
      if (operation === "attendance") { current.attendance -= 1; current.queue -= 1; source = "participation"; }
      for (const stream of streams) stream.write(`data: ${JSON.stringify({ meetingId, source })}\n\n`);
      json(response, 200, current);
    }); return;
  }
  json(response, 404, { error: "not found" });
});

(async () => {
  await new Promise((resolve) => server.listen(apiPort, "127.0.0.1", resolve));
  const vite = spawn(process.execPath, [path.join(root, "node_modules/vite/bin/vite.js"), "--host", "127.0.0.1", "--port", String(appPort)], { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
  const a = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const b = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const pageA = await a.newPage(); const pageB = await b.newPage();
  const browserErrors = [];
  for (const page of [pageA, pageB]) {
    page.on("pageerror", (error) => browserErrors.push(error.message));
    page.on("console", (message) => { if (message.type() === "error") browserErrors.push(message.text()); });
  }
  const base = `http://127.0.0.1:${appPort}/tests/ui/field-operations-live-refresh.html?backend=http://127.0.0.1:${apiPort}`;
  await pageA.goto(`${base}&operator=A`); await pageB.goto(`${base}&operator=B`);
  await pageB.getByTestId("court-status").waitFor();
  await pageA.getByRole("button", { name: "1코트 경기 종료" }).click();
  await pageB.getByTestId("court-status").getByText("종료", { exact: true }).waitFor();
  assert.equal(await pageB.getByTestId("queue-count").textContent(), "12명");
  await pageA.getByRole("button", { name: "자유대진 시작" }).click();
  await pageB.getByTestId("plan-count").getByText("0경기", { exact: true }).waitFor();
  await pageA.getByRole("button", { name: "출석 변경" }).click();
  await pageB.getByTestId("attendance-count").getByText("11명", { exact: true }).waitFor();
  await pageB.getByLabel("정모").selectOption("meeting-b");
  await pageB.getByTestId("attendance-count").getByText("8명", { exact: true }).waitFor();
  await pageB.getByLabel("정모").selectOption("meeting-a");
  await pageB.getByTestId("attendance-count").getByText("11명", { exact: true }).waitFor();
  await b.setOffline(true);
  await pageA.getByRole("button", { name: "출석 변경" }).click();
  await b.setOffline(false);
  await pageB.getByTestId("attendance-count").getByText("10명", { exact: true }).waitFor();
  assert.deepEqual(browserErrors, []);
  console.log("Two isolated operator contexts: court, queue, manual plan, attendance, meeting re-entry and reconnect refresh PASS");
  for (const stream of streams) stream.destroy();
  streams.clear();
  await browser.close();
  const viteExit = new Promise((resolve) => vite.once("exit", resolve));
  const serverClosed = new Promise((resolve) => server.close(resolve));
  vite.kill();
  await Promise.all([viteExit, serverClosed]);
})().catch((error) => { console.error(error); server.close(); process.exitCode = 1; });
