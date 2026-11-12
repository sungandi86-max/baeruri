import assert from "node:assert/strict";
import { planPreferredPartners } from "../../src/utils/preferredPartners.js";
import { loadPure } from "../helpers/loadPure.mjs";

const { makeNext } = await loadPure("src/utils/drawEngine.js");

const ids = Array.from({ length: 12 }, (_, index) =>
  `20000000-0000-0000-0000-${String(index + 1).padStart(12, "0")}`,
);
const members = ids.map((id, index) => ({ id, name: `합성 ${index + 1}`, level: ["B", "C", "D"][index % 3], gender: "여" }));
const base = {
  activeQueue: ids,
  activeCourts: [{ name: "1코트", status: "대기" }],
  recentPairs: [], gameResults: [], partnerRequests: [], selectedEventId: "10000000-0000-0000-0000-000000000001",
  members, guestDetails: {}, queueJoinedAt: {}, nowTick: 0, matchType: "여복", supportBeginner: false,
  levelScores: { B: 4, C: 3, D: 2 },
};
const recommendation = makeNext(base);
assert.ok(recommendation);
assert.equal(new Set([...recommendation.a, ...recommendation.b]).size, 4);

const request = { requester_id: ids[0], partner_id: ids[1], meeting_id: base.selectedEventId };
const matches = Array.from({ length: 3 }, (_, index) => ({
  id: `quota-${index}`, meeting_id: base.selectedEventId, status: "finished",
  player1_member_id: ids[0], player2_member_id: ids[1], player3_member_id: ids[2], player4_member_id: ids[3],
}));
const preferred = planPreferredPartners({ requests: [request], matches, meetingId: base.selectedEventId, eligibleIds: ids, activeQueue: ids });
assert.deepEqual(preferred.forbiddenPairs, [[ids[0], ids[1]]]);
assert.equal(preferred.statuses[0].reason, "max_reached");

process.stdout.write(`${JSON.stringify({
  a: recommendation.a,
  b: recommendation.b,
  courtNumber: Number.parseInt(recommendation.court, 10),
  preferredQuota: { maximum: 3, enforced: true, pair: [ids[0], ids[1]] },
})}\n`);
