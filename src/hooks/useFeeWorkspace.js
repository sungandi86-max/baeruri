import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BAERURI_FEE_POLICY } from "../utils/baeruriFees";
import {
  ensureMonthlyFeePayment,
  fetchFeeWorkspace,
  saveFeeSettings,
  sendMonthlyFeeNotification,
  setMonthlyFeePaid,
} from "../services/fees";

export function useFeeWorkspace({ billingMonth, currentMember, canManage, canMutate = canManage }) {
  const [data, setData] = useState({ settings: null, members: [], payments: [] });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const loadId = useRef(0);
  const mutationInFlight = useRef(false);
  const [year, month] = String(billingMonth).split("-").map(Number);

  const refresh = useCallback(async () => {
    const requestId = ++loadId.current;
    setLoading(true);
    setErrorMessage("");
    try {
      const next = await fetchFeeWorkspace({ year, month, currentMember, canManage });
      if (requestId === loadId.current) setData(next);
    } catch {
      if (requestId === loadId.current) setErrorMessage("회비 정보를 불러오지 못했어요. 잠시 후 다시 시도해주세요.");
    } finally {
      if (requestId === loadId.current) setLoading(false);
    }
  }, [canManage, currentMember, month, year]);

  useEffect(() => {
    refresh();
    return () => { loadId.current += 1; };
  }, [refresh]);

  const policy = useMemo(() => ({
    id: data.settings?.id || null,
    sponsor: Number(data.settings?.sponsor_monthly_fee ?? BAERURI_FEE_POLICY.sponsor),
    nonSponsor: Number(data.settings?.non_sponsor_monthly_fee ?? BAERURI_FEE_POLICY.nonSponsor),
    guest: Number(data.settings?.guest_fee ?? BAERURI_FEE_POLICY.guest),
    dueDay: BAERURI_FEE_POLICY.dueDay,
  }), [data.settings]);

  const updateSettings = async (nextPolicy) => {
    if (!canMutate) return { ok: false, message: "실제 회비관리 권한이 필요한 작업이에요." };
    if (mutationInFlight.current) return { ok: false, message: "다른 회비 작업을 처리하고 있어요." };
    mutationInFlight.current = true;
    setSaving(true);
    try {
      await saveFeeSettings({ id: policy.id, year, month, ...nextPolicy });
      await refresh();
      return { ok: true, message: "회비 기준을 저장했어요." };
    } catch {
      return { ok: false, message: "회비 기준을 저장하지 못했어요. 운영진 권한을 확인해주세요." };
    } finally {
      mutationInFlight.current = false;
      setSaving(false);
    }
  };

  const replacePayment = (payment) => {
    if (!payment) return;
    setData((current) => ({
      ...current,
      payments: [payment, ...current.payments.filter((row) => String(row.id) !== String(payment.id))],
    }));
  };

  const ensurePayment = async (memberId) => {
    if (!canMutate) return { ok: false, payment: null, message: "실제 회비관리 권한이 필요한 작업이에요." };
    if (mutationInFlight.current) return { ok: false, payment: null, message: "다른 회비 작업을 처리하고 있어요." };
    mutationInFlight.current = true;
    setSaving(true);
    try {
      const payment = await ensureMonthlyFeePayment({ memberId, year, month });
      replacePayment(payment);
      return { ok: true, payment, message: "월회비 내역을 준비했어요." };
    } catch {
      return { ok: false, payment: null, message: "월회비 내역을 준비하지 못했어요. 운영진 권한을 확인해주세요." };
    } finally {
      mutationInFlight.current = false;
      setSaving(false);
    }
  };

  const updatePayment = async ({ memberId, paid }) => {
    if (!canMutate) return { ok: false, payment: null, message: "실제 회비관리 권한이 필요한 작업이에요." };
    if (mutationInFlight.current) return { ok: false, payment: null, message: "다른 회비 작업을 처리하고 있어요." };
    mutationInFlight.current = true;
    setSaving(true);
    try {
      const payment = await setMonthlyFeePaid({ memberId, year, month, paid });
      replacePayment(payment);
      return { ok: true, payment, message: paid ? "입금 확인을 완료했어요." : "미입금으로 변경했어요." };
    } catch {
      return { ok: false, payment: null, message: "납부 상태를 저장하지 못했어요. 운영진 권한을 확인해주세요." };
    } finally {
      mutationInFlight.current = false;
      setSaving(false);
    }
  };

  const sendPaymentNotice = async ({ memberId, kind }) => {
    if (!canMutate) return { ok: false, notificationId: null, message: "실제 회비관리 권한이 필요한 작업이에요." };
    if (mutationInFlight.current) return { ok: false, notificationId: null, message: "다른 회비 작업을 처리하고 있어요." };
    mutationInFlight.current = true;
    setSaving(true);
    try {
      const notificationId = await sendMonthlyFeeNotification({ memberId, year, month, kind });
      return {
        ok: true,
        notificationId,
        message: notificationId
          ? kind === "overdue" ? "미입금 안내를 보냈어요." : "납부 안내를 보냈어요."
          : "같은 안내가 이미 발송되어 중복 전송하지 않았어요.",
      };
    } catch {
      return { ok: false, notificationId: null, message: "회비 안내를 보내지 못했어요. 운영진 권한을 확인해주세요." };
    } finally {
      mutationInFlight.current = false;
      setSaving(false);
    }
  };

  return { ...data, policy, loading, saving, errorMessage, refresh, updateSettings, ensurePayment, updatePayment, sendPaymentNotice };
}
