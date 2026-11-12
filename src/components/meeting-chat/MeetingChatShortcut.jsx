import React from "react";
import { useMeetingChatDirectory } from "../../hooks/useMeetingChatDirectory";
import { Icon } from "../ui/Icon";

export function MeetingChatShortcut({ authUserId, viewerMemberId = null, attendanceTypes = {}, events = [], onOpenChat }) {
  const directory = useMeetingChatDirectory({ enabled: Boolean(authUserId) });
  if (!authUserId) return null;

  // Operators can manage every meeting chat, but the home shortcut is for their own attendance.
  // Members and scoped guests are already attendance-gated by the server RPC.
  const visibleRooms = directory.rooms.filter((room) => {
    if (room.access?.actor_kind !== "operator") return true;
    if (viewerMemberId == null) return false;
    return attendanceTypes?.[room.meeting_id]?.[viewerMemberId] === "attending";
  });

  return (
    <section aria-labelledby="meeting-chat-shortcut-title" className="mb-5">
      <div className="flex min-h-12 items-center justify-between gap-3 px-1">
        <div>
          <p className="text-xs font-semibold text-baeruri-pink">참석 확정 정모</p>
          <h2 id="meeting-chat-shortcut-title" className="font-baeruri-display mt-0.5 text-[20px]">채팅 바로가기</h2>
        </div>
        <Icon name="messageCircle" size={20} className="text-baeruri-pink" />
      </div>

      {directory.loading ? <p role="status" className="mt-2 rounded-2xl border border-baeruri-border bg-white px-4 py-4 text-sm text-baeruri-secondary">채팅방을 확인하고 있어요.</p> : null}
      {!directory.loading && directory.error ? <p role="alert" className="mt-2 rounded-2xl bg-baeruri-yellow px-4 py-3 text-sm text-amber-900">{directory.error}</p> : null}
      {!directory.loading && !visibleRooms.length ? <p className="mt-2 rounded-2xl border border-dashed border-baeruri-border bg-white px-4 py-4 text-sm leading-6 text-baeruri-secondary">참석이 확정되면 이용할 수 있는 채팅방이 여기에 표시됩니다.</p> : null}

      {visibleRooms.length ? (
        <div className="mt-2 divide-y divide-baeruri-border overflow-hidden rounded-[20px] border border-baeruri-border bg-white">
          {visibleRooms.slice(0, 3).map((room) => {
            const event = events.find((item) => String(item.id) === String(room.meeting_id));
            const preview = room.latestMessage?.is_deleted ? "삭제된 메시지입니다." : room.latestMessage?.body || "아직 메시지가 없어요.";
            return (
              <button key={room.meeting_id} type="button" disabled={!onOpenChat} onClick={() => onOpenChat?.(room)} className="flex min-h-20 w-full items-center gap-3 px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-baeruri-pink disabled:cursor-not-allowed disabled:opacity-50">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-baeruri-pink-soft text-baeruri-pink-strong"><Icon name="messageCircle" size={19} /></span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <strong className="min-w-0 flex-1 truncate text-sm">{room.title || event?.title || "정모 채팅방"}</strong>
                    {room.unread > 0 ? <span className="shrink-0 rounded-full bg-baeruri-pink-strong px-2 py-0.5 text-[11px] font-bold tabular-nums text-white">{room.unread > 99 ? "99+" : room.unread}</span> : null}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-baeruri-secondary">{formatSchedule(room, event)}</span>
                  <span className="mt-1 block truncate text-xs text-baeruri-muted">{preview}</span>
                </span>
                <Icon name="chevronRight" size={18} className="shrink-0 text-baeruri-muted" />
              </button>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}

function formatSchedule(room, event) {
  const date = room.meeting_date || event?.date || "일정 확인 중";
  const time = event?.start && event?.end ? `${event.start}–${event.end}` : "";
  return [date, time].filter(Boolean).join(" · ");
}
