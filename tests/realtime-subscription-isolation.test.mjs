import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

async function importService(path, mockName) {
  const source = (await readFile(new URL(path, import.meta.url), "utf8"))
    .replace(/import \{ supabase \} from ["']\.\.\/lib\/supabase["'];?/, `const supabase = globalThis.${mockName};`)
    .replace(/import \{ mergeNotificationInsert, sortNotificationsLatestFirst \} from "\.\.\/constants\/notifications";/, "const mergeNotificationInsert = () => {}; const sortNotificationsLatestFirst = (rows) => rows;")
    .replace(/import \{ MEETING_SELECT, adaptSaturdayMeeting, toSaturdayMeetingPayload \} from "\.\.\/lib\/meetingAdapter";/, "const MEETING_SELECT = ''; const adaptSaturdayMeeting = (row) => row; const toSaturdayMeetingPayload = (row) => row;");
  return import(`data:text/javascript;base64,${Buffer.from(source).toString("base64")}`);
}

function createRealtimeClientMock() {
  const channels = new Map();
  const removed = [];
  return {
    channels,
    removed,
    client: {
      channel(topic) {
        if (channels.has(topic)) return channels.get(topic);
        const operations = [];
        const channel = {
          topic,
          operations,
          on() {
            if (operations.includes("subscribe")) throw new Error(`handler registered after subscribe: ${topic}`);
            operations.push("on");
            return channel;
          },
          subscribe() {
            operations.push("subscribe");
            return channel;
          },
        };
        channels.set(topic, channel);
        return channel;
      },
      async removeChannel(channel) {
        removed.push(channel);
      },
    },
  };
}

test("parallel postgres_changes consumers own independent channels and cleanup", async () => {
  const cases = [
    {
      path: "../src/services/courtMatches.js",
      subscribe: (api) => api.subscribeToCourtMatches({ meetingId: "meeting", onChange() {}, onStatus() {} }),
      cleanup: (api, channel) => api.removeCourtMatchesChannel(channel),
    },
    {
      path: "../src/services/courtWaitQueue.js",
      subscribe: (api) => api.subscribeToCourtWaitQueue({ meetingId: "meeting", onChange() {}, onStatus() {} }),
      cleanup: (api, channel) => api.removeCourtWaitQueueChannel(channel),
    },
    {
      path: "../src/services/participation.js",
      subscribe: (api) => api.subscribeParticipation("meeting", () => {}, () => {}),
      cleanup: (_api, stop) => stop(),
    },
    {
      path: "../src/services/meetingPartners.js",
      subscribe: (api) => api.subscribeMeetingPartners("meeting", () => {}),
      cleanup: (_api, stop) => stop(),
    },
    {
      path: "../src/services/notifications.js",
      subscribe: (api) => api.subscribeToNotificationInserts({ recipientMemberId: "member", onInsert() {}, onStatus() {} }),
      cleanup: (api, channel) => api.removeNotificationsChannel(channel),
    },
    {
      path: "../src/services/meetings.js",
      subscribe: (api) => api.subscribeToSaturdayMeetings({ onChange() {}, onStatus() {} }),
      cleanup: (api, channel) => api.removeSaturdayMeetingsChannel(channel),
    },
  ];

  for (const [index, scenario] of cases.entries()) {
    const mockName = `__realtimeMock${index}`;
    const mock = createRealtimeClientMock();
    globalThis[mockName] = mock.client;
    const api = await importService(scenario.path, mockName);

    const first = scenario.subscribe(api);
    const second = scenario.subscribe(api);

    assert.equal(mock.channels.size, 2, `${scenario.path} must create one channel per consumer`);
    for (const channel of mock.channels.values()) {
      assert.equal(channel.operations.at(-1), "subscribe", `${scenario.path} must subscribe after all handlers`);
      assert.ok(channel.operations.slice(0, -1).every((operation) => operation === "on"));
    }

    await scenario.cleanup(api, first);
    await scenario.cleanup(api, second);
    assert.equal(mock.removed.length, 2, `${scenario.path} must remove only owned channels`);
    assert.notEqual(mock.removed[0], mock.removed[1]);
    delete globalThis[mockName];
  }
});
