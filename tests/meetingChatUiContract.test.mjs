import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const room = await readFile(new URL("../src/components/meeting-chat/MeetingChatRoom.jsx", import.meta.url), "utf8").catch(() => "");
const detail = await readFile(new URL("../src/components/screens/EventDetail.jsx", import.meta.url), "utf8");

test("EventDetail exposes a compact scrollable chat tab only for authenticated server meetings", () => {
  assert.match(detail, /채팅/);
  assert.match(detail, /overflow-x-auto/);
  assert.match(detail, /MeetingChatRoom/);
  assert.match(detail, /currentMember\?\.authUserId/);
});

test("chat room is RPC-hook driven and renders no HTML injection surface", () => {
  assert.match(room, /useMeetingChat/);
  assert.doesNotMatch(room, /supabase|\.from\s*\(|dangerouslySetInnerHTML/);
  assert.match(room, /message\.body/);
});

test("chat room covers loading, denied, reconnecting, read-only, expired and error states", () => {
  for (const contract of ["loading", "can_read", "realtime", "meeting_ended", "chat_expired", "error"]) {
    assert.match(room, new RegExp(contract));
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
});

test("composer prevents duplicate submits and supports Korean IME safely", () => {
  assert.match(room, /nativeEvent\.isComposing/);
  assert.match(room, /chat\.sending/);
  assert.match(room, /disabled=/);
  assert.match(room, /trim\(\)/);
});
