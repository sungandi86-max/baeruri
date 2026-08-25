import { useEffect, useMemo, useRef, useState } from "react";
import { getDefaultBillingMonth } from "../utils/baeruriFees";
import { buildMemberMonthlySummary, loadMyProfileMonthlySummary, normalizeBillingMonth } from "../services/myProfileSummary";

const EMPTY_MEETINGS = [];
const EMPTY_ATTENDANCE_ROWS = [];

export function useMyProfileMonthlySummary({ member, initialBillingMonth = "", meetings = EMPTY_MEETINGS, attendanceRows = EMPTY_ATTENDANCE_ROWS, feeWorkspace = null }) {
  const [billingMonth, setBillingMonth] = useState(() => normalizeBillingMonth(initialBillingMonth) || getDefaultBillingMonth());
  const [summary, setSummary] = useState(() => buildMemberMonthlySummary({ member, billingMonth, meetings, attendanceRows, feeWorkspace: feeWorkspace || undefined }));
  const [loading, setLoading] = useState(Boolean(member?.supabaseMember));
  const [errorMessage, setErrorMessage] = useState("");
  const loadId = useRef(0);

  useEffect(() => {
    const normalized = normalizeBillingMonth(initialBillingMonth);
    if (normalized) setBillingMonth(normalized);
  }, [initialBillingMonth]);

  const localSummary = useMemo(() => (
    buildMemberMonthlySummary({ member, billingMonth, meetings, attendanceRows, feeWorkspace: feeWorkspace || undefined })
  ), [attendanceRows, billingMonth, feeWorkspace, meetings, member]);

  useEffect(() => {
    const requestId = ++loadId.current;
    if (!member?.supabaseMember) {
      setSummary(localSummary);
      setLoading(false);
      setErrorMessage("");
      return undefined;
    }

    setLoading(true);
    setErrorMessage("");
    loadMyProfileMonthlySummary({ member, billingMonth })
      .then((nextSummary) => {
        if (requestId === loadId.current) setSummary(nextSummary);
      })
      .catch(() => {
        if (requestId === loadId.current) {
          setSummary(localSummary);
          setErrorMessage("월별 요약을 불러오지 못했어요. 연결 상태를 확인해주세요.");
        }
      })
      .finally(() => {
        if (requestId === loadId.current) setLoading(false);
      });

    return () => { loadId.current += 1; };
  }, [billingMonth, localSummary, member]);

  return { billingMonth, setBillingMonth, summary, loading, errorMessage };
}
