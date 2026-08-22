import { useCallback, useEffect, useRef, useState } from "react";
import { fetchMeetingGuestPayments } from "../services/fees";

export function useMeetingGuestPayments({ meetingId, enabled = true }) {
  const [payments, setPayments] = useState([]);
  const [errorMessage, setErrorMessage] = useState("");
  const loadId = useRef(0);

  const refresh = useCallback(async () => {
    const requestId = ++loadId.current;
    if (!enabled || !meetingId) {
      setPayments([]);
      setErrorMessage("");
      return;
    }
    try {
      const rows = await fetchMeetingGuestPayments(meetingId);
      if (requestId === loadId.current) {
        setPayments(rows);
        setErrorMessage("");
      }
    } catch {
      if (requestId === loadId.current) setErrorMessage("게스트비 현황을 불러오지 못했어요.");
    }
  }, [enabled, meetingId]);

  useEffect(() => {
    refresh();
    return () => { loadId.current += 1; };
  }, [refresh]);

  return { payments, errorMessage, refresh };
}
