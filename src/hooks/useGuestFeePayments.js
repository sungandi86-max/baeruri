import { useCallback, useEffect, useRef, useState } from "react";
import { fetchMeetingGuestPayments, setGuestFeePaid } from "../services/fees";

export function useGuestFeePayments({ meetingId, enabled }) {
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [savingApplicationId, setSavingApplicationId] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const requestId = useRef(0);
  const savingRef = useRef(false);

  const refresh = useCallback(async () => {
    const currentRequest = ++requestId.current;
    if (!enabled || !meetingId) {
      setPayments([]);
      setLoading(false);
      setErrorMessage("");
      return;
    }
    setLoading(true);
    setErrorMessage("");
    try {
      const rows = await fetchMeetingGuestPayments(meetingId);
      if (currentRequest === requestId.current) setPayments(rows);
    } catch {
      if (currentRequest === requestId.current) setErrorMessage("게스트비 상태를 불러오지 못했어요.");
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  }, [enabled, meetingId]);

  useEffect(() => {
    refresh();
    return () => { requestId.current += 1; };
  }, [refresh]);

  const updatePaid = async ({ applicationId, paid }) => {
    if (!applicationId || savingRef.current) return { ok: false, message: "처리 중인 입금 확인이 있어요." };
    savingRef.current = true;
    setSavingApplicationId(applicationId);
    try {
      const payment = await setGuestFeePaid({ guestApplicationId: applicationId, paid });
      if (!payment || String(payment.guest_application_id) !== String(applicationId)) {
        await refresh();
        return { ok: false, message: "신청과 일치하는 게스트비 내역을 확인하지 못했어요." };
      }
      setPayments((current) => [payment, ...current.filter((row) => String(row.id) !== String(payment.id))]);
      return { ok: true, message: paid ? "게스트비 입금 확인을 완료했어요." : "게스트비를 미입금으로 변경했어요." };
    } catch {
      return { ok: false, message: "게스트비 상태를 저장하지 못했어요. 운영진 권한을 확인해주세요." };
    } finally {
      savingRef.current = false;
      setSavingApplicationId("");
    }
  };

  const paymentFor = (applicationId) => payments.find(
    (payment) => String(payment.guest_application_id) === String(applicationId),
  ) || null;

  return { payments, loading, savingApplicationId, errorMessage, refresh, updatePaid, paymentFor };
}
