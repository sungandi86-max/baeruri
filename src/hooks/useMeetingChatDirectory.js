import { useCallback, useEffect, useState } from "react";
import { fetchMeetingChatMessages, fetchMeetingChatRooms, fetchMeetingChatUnreadCount } from "../services/meetingChat";

function sortRooms(rooms) {
  return [...rooms].sort((left, right) => {
    const leftWritable = Boolean(left.access?.can_write);
    const rightWritable = Boolean(right.access?.can_write);
    if (leftWritable !== rightWritable) return leftWritable ? -1 : 1;
    const direction = leftWritable ? 1 : -1;
    return direction * String(left.meeting_date || "").localeCompare(String(right.meeting_date || ""));
  });
}

async function enrichRoom(room) {
  const [messages, unread] = await Promise.allSettled([
    fetchMeetingChatMessages({ meetingId: room.meeting_id, limit: 1 }),
    fetchMeetingChatUnreadCount(room.meeting_id),
  ]);
  return {
    ...room,
    latestMessage: messages.status === "fulfilled" ? messages.value.at(-1) || null : null,
    unread: unread.status === "fulfilled" ? unread.value : 0,
    enrichmentError: messages.status === "rejected" || unread.status === "rejected",
  };
}

export function useMeetingChatDirectory({ enabled = true } = {}) {
  const [state, setState] = useState({ loading: Boolean(enabled), rooms: [], error: "" });

  const refresh = useCallback(async () => {
    if (!enabled) {
      setState({ loading: false, rooms: [], error: "" });
      return;
    }
    setState((current) => ({ ...current, loading: true, error: "" }));
    try {
      const rooms = sortRooms(await fetchMeetingChatRooms());
      const enriched = await Promise.all(rooms.map(enrichRoom));
      setState({
        loading: false,
        rooms: enriched,
        error: enriched.some((room) => room.enrichmentError) ? "일부 채팅방의 새 메시지를 다시 확인하지 못했어요." : "",
      });
    } catch {
      setState({ loading: false, rooms: [], error: "채팅방을 불러오지 못했어요." });
    }
  }, [enabled]);

  useEffect(() => {
    let active = true;
    if (!enabled) {
      setState({ loading: false, rooms: [], error: "" });
      return () => { active = false; };
    }
    setState((current) => ({ ...current, loading: true, error: "" }));
    fetchMeetingChatRooms()
      .then(sortRooms)
      .then((rooms) => Promise.all(rooms.map(enrichRoom)))
      .then((results) => {
        if (!active) return;
        setState({
          loading: false,
          rooms: results,
          error: results.some((room) => room.enrichmentError) ? "일부 채팅방의 새 메시지를 다시 확인하지 못했어요." : "",
        });
      })
      .catch(() => {
        if (active) setState({ loading: false, rooms: [], error: "채팅방을 불러오지 못했어요." });
      });
    return () => { active = false; };
  }, [enabled]);

  return { ...state, refresh };
}
