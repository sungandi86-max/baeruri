import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { applySuccessfulMeetingChatRetry, getMeetingChatUnavailableMessage, reconcileMeetingDetailTab } from "../src/components/meeting-chat/meetingChatUiState.js";

const room = await readFile(new URL("../src/components/meeting-chat/MeetingChatRoom.jsx", import.meta.url), "utf8").catch(() => "");
const uiState = await readFile(new URL("../src/components/meeting-chat/meetingChatUiState.js", import.meta.url), "utf8").catch(() => "");
const detail = await readFile(new URL("../src/components/screens/EventDetail.jsx", import.meta.url), "utf8");

test("EventDetail exposes a compact scrollable chat tab only for authenticated server meetings", () => {
  assert.match(detail, /채팅/);
  assert.match(detail, /overflow-x-auto/);
  assert.match(detail, /MeetingChatRoom/);
  assert.match(detail, /currentMember\?\.authUserId/);
  assert.match(detail, /reconcileMeetingDetailTab/);
});

test("EventDetail reconciles a removed chat tab after auth or account changes", () => {
  assert.equal(reconcileMeetingDetailTab("채팅", ["참가자", "게임", "기록", "결과"]), "참가자");
  assert.equal(reconcileMeetingDetailTab("게임", ["참가자", "게임", "기록", "결과"]), "게임");
});

test("chat room is RPC-hook driven and renders no HTML injection surface", () => {
  assert.match(room, /useMeetingChat/);
  assert.doesNotMatch(room, /supabase|\.from\s*\(|dangerouslySetInnerHTML/);
  assert.match(room, /message\.body/);
});

test("chat room covers loading, denied, reconnecting, read-only, expired and error states", () => {
  for (const contract of ["loading", "can_read", "realtime", "meeting_ended", "chat_expired", "error"]) {
    assert.match(`${room}\n${uiState}`, new RegExp(contract));
  }
  assert.match(room, /종료된 정모입니다/);
  assert.match(room, /기록은 종료 후 24시간/);
  assert.match(room, /다시 시도/);
});

test("chat room provides accessible mobile-safe interaction targets", () => {
  assert.match(room, /min-h-12/);
  assert.match(room, /safe-area-inset-bottom/);
  assert.match(room, /aria-live="polite"/);
  assert.match(room, /aria-label=/);
  assert.match(room, /focus-visible:ring-2/);
  assert.match(room, /maxLength=\{1000\}/);
});

test("operator controls and message lifecycle actions remain explicit", () => {
  assert.match(room, /announcement/);
  assert.match(room, /공지로 보내기/);
  assert.match(room, /removeMessage/);
  assert.match(room, /삭제된 메시지입니다/);
  assert.match(room, /loadOlder/);
  assert.match(room, /retrySend/);
  assert.match(room, /chat\.hasMore/);
});

test("composer prevents duplicate submits and supports Korean IME safely", () => {
  assert.match(room, /nativeEvent\.isComposing/);
  assert.match(room, /chat\.sending/);
  assert.match(room, /disabled=/);
  assert.match(room, /trim\(\)/);
});

test("denied access renders the server reason without inventing participant data", () => {
  assert.equal(getMeetingChatUnavailableMessage("attendance_required"), "참석이 확정된 참가자만 채팅을 확인할 수 있어요.");
  assert.equal(getMeetingChatUnavailableMessage("guest_window_not_open"), "정모 시작 6시간 전부터 채팅방에 입장할 수 있어요.");
  assert.equal(getMeetingChatUnavailableMessage("attendance_required", "채팅방에 접근할 수 없습니다."), "참석이 확정된 참가자만 채팅을 확인할 수 있어요.");
  assert.equal(getMeetingChatUnavailableMessage("unknown_reason", "서버에서 확인한 접근 거부 사유"), "서버에서 확인한 접근 거부 사유");
});

test("successful retry clears the composer and restores focus while a failed retry preserves it", () => {
  const calls = [];
  const actions = {
    clearBody: () => calls.push("body"),
    clearAnnouncement: () => calls.push("announcement"),
    focusInput: () => calls.push("focus"),
  };

  assert.equal(applySuccessfulMeetingChatRetry({ ok: false }, actions), false);
  assert.deepEqual(calls, []);
  assert.equal(applySuccessfulMeetingChatRetry({ ok: true }, actions), true);
  assert.deepEqual(calls, ["body", "announcement", "focus"]);
});
