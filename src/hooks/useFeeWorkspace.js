import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BAERURI_FEE_POLICY } from "../utils/baeruriFees";
import { fetchFeeWorkspace, saveFeePayment, saveFeeSettings } from "../services/fees";

export function useFeeWorkspace({ billingMonth, currentMember, canManage }) {
  const [data, setData] = useState({ settings: null, members: [], payments: [] });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const loadId = useRef(0);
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
    setSaving(true);
    try {
      await saveFeeSettings({ id: policy.id, year, month, ...nextPolicy });
      await refresh();
      return { ok: true, message: "회비 기준을 저장했어요." };
    } catch {
      return { ok: false, message: "회비 기준을 저장하지 못했어요. 운영진 권한을 확인해주세요." };
    } finally {
      setSaving(false);
    }
  };

  const updatePayment = async ({ member, payment, amount, paid, note }) => {
    setSaving(true);
    try {
      await saveFeePayment({ member, payment, year, month, amount, paid, note });
      await refresh();
      return { ok: true, message: paid ? "입금 완료로 저장했어요." : "미입금으로 변경했어요." };
    } catch {
      return { ok: false, message: "납부 상태를 저장하지 못했어요. 운영진 권한을 확인해주세요." };
    } finally {
      setSaving(false);
    }
  };

  return { ...data, policy, loading, saving, errorMessage, refresh, updateSettings, updatePayment };
}
