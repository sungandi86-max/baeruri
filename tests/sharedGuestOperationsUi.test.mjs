import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const service = read("src/services/guestApplications.js");
const hook = read("src/hooks/useGuestApplications.js");
const list = read("src/components/screens/guest/SupabaseGuestApplicationList.jsx");
const screen = read("src/components/screens/guest/SupabaseGuestRecruitment.jsx");
const legacy = read("src/components/screens/GuestRecruitment.jsx");
const navigation = read("src/constants/navigation.js");
const home = read("src/components/screens/home/HomeSections.jsx");

test("shared invite decisions use the CAS operator RPC and preserve its read model", () => {
  assert.match(service, /decide_meeting_guest_invite_application/);
  assert.match(service, /p_expected_version: expectedVersion/);
  assert.match(service, /application_source: row\.application_source \|\| "legacy"/);
  assert.match(service, /request_version: Number\(row\.request_version \|\| 1\)/);
  assert.match(hook, /application\.request_version/);
  assert.match(hook, /error\?\.code === "PT409"/);
  assert.match(hook, /await refresh\(\)/);
});

test("shared requests have one-step approve, reject, and revoke without fee controls", () => {
  assert.match(list, /초대 대상 확인·승인/);
  assert.match(list, /onSharedDecision\("reject"\)/);
  assert.match(list, /onSharedDecision\("revoke"\)/);
  assert.match(list, /const paymentManaged = !sharedInvite/);
  assert.match(list, /BAERURI 결제 기록 없음/);
  assert.match(screen, /application_source !== "shared_invite"/);
  assert.match(screen, /guestData\.decideShared/);
});

test("ordinary users no longer get a legacy recruitment or signup entry", () => {
  assert.doesNotMatch(legacy, /href="\/join"/);
  assert.match(legacy, /정모별 공유 초대 링크/);
  assert.match(navigation, /return \["home", "board", "exercise", "profile"\]/);
  assert.doesNotMatch(home, /게스트 신청<\/button>/);
  assert.match(navigation, /label: "게스트 초대"/);
});

test("legacy rows and operator history controls remain available", () => {
  assert.match(list, /!sharedInvite && canSetWaiting/);
  assert.match(list, /!sharedInvite && canReject/);
  assert.match(list, /paymentManaged && canManagePayment/);
  assert.match(legacy, /if \(adminMode\).*eligibleGuestMembers/);
});
