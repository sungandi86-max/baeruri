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
const profileAccess = read("src/components/screens/myProfile/ProfileAccessSections.jsx");
const joinRequests = read("src/components/screens/JoinRequests.jsx");
const memberProfile = read("src/components/auth/MemberProfileForm.jsx");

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
  assert.doesNotMatch(legacy, /selectedMemberId|submitApplication|GuestApplicationActions/);
  assert.match(legacy, /정모별 공유 초대 링크/);
  assert.match(navigation, /return \["home", "board", "exercise", "profile"\]/);
  assert.doesNotMatch(home, /게스트 신청<\/button>/);
  assert.match(navigation, /label: "게스트 초대"/);
  assert.doesNotMatch(profileAccess, /게스트 모집 보기|onNavigate\("게스트모집"\)/);
});

test("legacy rows and operator history controls remain available", () => {
  assert.match(list, /!sharedInvite && canSetWaiting/);
  assert.match(list, /!sharedInvite && canReject/);
  assert.match(list, /paymentManaged && canManagePayment/);
  assert.match(legacy, /기존 신청 기록/);
  assert.match(legacy, /updateGuestStatus/);
});

test("guest management is staff-only and general membership cannot create new guest members", () => {
  const guestHub = navigation.match(/id: "guest"[\s\S]*?description: "정모별 공유 초대와 참가 확인"/)?.[0] || "";
  assert.match(guestHub, /roles: STAFF_ROLES/);
  assert.match(joinRequests, /const APPROVABLE_MEMBER_TYPES = \["스폰", "미스폰"\]/);
  assert.match(joinRequests, /request\.status === "승인" && request\.memberType === "게스트"/);
  assert.doesNotMatch(joinRequests, /memberType : "게스트"/);
  assert.match(memberProfile, /member_type: "sponsor"/);
});

test("pre-approval shared rows are requests, not already-confirmed guests", () => {
  assert.match(list, /소모임 초대 대상 확인 요청/);
  assert.match(list, /소모임 초대 대상 확인 완료/);
  assert.doesNotMatch(list, /소모임에서 사전 확인된 초대 대상/);
  assert.doesNotMatch(screen, /guestData\.apply\(/);
  assert.doesNotMatch(screen, /GuestConditions|guest_fee|feePolicy/);
});
