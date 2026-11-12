import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const root = new URL("../", import.meta.url);

test("field refresh invalidations stay scoped and coalesce duplicate events", async () => {
  const { createFieldOperationsRefreshBus } = await import(new URL("../src/utils/fieldOperationsRefresh.js", import.meta.url));
  const target = new EventTarget();
  const timers = [];
  const bus = createFieldOperationsRefreshBus({
    target,
    setTimer: (callback) => { timers.push(callback); return timers.length; },
    clearTimer: () => {},
  });
  const received = [];
  const stop = bus.subscribe({ meetingId: "meeting-a", sources: ["matches", "queue"], onRefresh: (detail) => received.push(detail) });

  bus.emit({ meetingId: "meeting-b", source: "matches" });
  bus.emit({ meetingId: "meeting-a", source: "attendance" });
  bus.emit({ meetingId: "meeting-a", source: "matches" });
  bus.emit({ meetingId: "meeting-a", source: "queue" });
  assert.equal(received.length, 0, "refresh must be deferred so bursts can coalesce");
  timers.at(-1)();
  assert.deepEqual(received, [{ meetingId: "meeting-a", sources: ["matches", "queue"] }]);

  stop();
  bus.emit({ meetingId: "meeting-a", source: "matches" });
  timers.at(-1)();
  assert.equal(received.length, 1, "cleanup must detach only the owned listener");
});

test("court, queue, participation and manual plans wire targeted refresh recovery", async () => {
  const [matches, queue, participation, plans, court] = await Promise.all([
    readFile(new URL("../src/hooks/useCourtMatches.js", import.meta.url), "utf8"),
    readFile(new URL("../src/hooks/useCourtWaitQueue.js", import.meta.url), "utf8"),
    readFile(new URL("../src/hooks/useParticipation.js", import.meta.url), "utf8"),
    readFile(new URL("../src/hooks/useCourtManualPlans.js", import.meta.url), "utf8"),
    readFile(new URL("../src/hooks/useCourt.js", import.meta.url), "utf8"),
  ]);

  assert.match(matches, /emitFieldOperationsRefresh\(\{ meetingId: resolvedMeeting\.id, source: "matches" \}\)/);
  assert.match(matches, /status === "SUBSCRIBED"[\s\S]*scheduleRefresh\(\)/);
  assert.match(matches, /visibilitychange/);
  assert.match(queue, /emitFieldOperationsRefresh\(\{ meetingId, source: "queue" \}\)/);
  assert.match(queue, /status === "SUBSCRIBED"[\s\S]*scheduleRefresh\(\)/);
  assert.match(participation, /emitFieldOperationsRefresh\(\{ meetingId, source: "participation" \}\)/);
  assert.match(plans, /subscribeFieldOperationsRefresh/);
  assert.match(plans, /sources: \["matches"\]/);
  assert.match(plans, /visibilitychange/);
  assert.match(plans, /addEventListener\("online"/);
  assert.match(court, /supabaseMode\s*\?\s*eligibleIds\.includes\(id\)\s*:\s*isAttendingPlayer/,
    "server participation must be authoritative so a remote check-in is not blocked by stale AppShell attendance");
});
