import React from "react";
import { Icon } from "../ui/Icon";
import { MeetingChatRoom } from "./MeetingChatRoom";

export function MeetingChatScreen({ event, authUserId, canManage = false, onBack }) {
  if (!event || !authUserId) return null;
  return (
    <section className="mx-auto flex min-h-0 max-w-3xl flex-col">
      <header className="mb-3 flex min-h-14 items-center gap-2 border-b border-baeruri-border pb-3">
        <button type="button" onClick={onBack} aria-label="채팅방 나가기" className="flex min-h-12 min-w-12 shrink-0 items-center justify-center rounded-2xl text-baeruri-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink"><Icon name="chevronLeft" size={21} /></button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base font-bold text-baeruri-text">{event.title || "정모 채팅방"}</h1>
          <p className="mt-0.5 truncate text-xs text-baeruri-secondary">{formatMeetingMeta(event)} · 참석 확정자 전용</p>
        </div>
      </header>
      <MeetingChatRoom meetingId={String(event.id)} authUserId={authUserId} canManage={canManage} title="채팅" standalone />
    </section>
  );
}

function formatMeetingMeta(event) {
  const time = event.start && event.end ? `${event.start}–${event.end}` : "";
  return [event.date, time].filter(Boolean).join(" · ");
}
