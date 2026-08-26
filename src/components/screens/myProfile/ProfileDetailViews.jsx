import React from "react";
import { Badge } from "../../ui/Badge";
import { formatWon, getMonthLabel } from "../../../utils/baeruriFees";

export function AttendanceDetails({ monthly }) {
  const { billingMonth, setBillingMonth, summary, loading, errorMessage } =
    monthly;
  return (
    <MonthlyDetailShell
      title="출석·불참 내역"
      eyebrow={getActivityMonthLabel(billingMonth)}
      billingMonth={billingMonth}
      setBillingMonth={setBillingMonth}
      loading={loading}
      errorMessage={errorMessage}
    >
      <dl className="grid grid-cols-3 gap-2">
        <DetailStat label="참석 신청" value={`${summary.attendanceCount}회`} />
        <DetailStat label="현장 출석" value={`${summary.checkedInCount}회`} />
        <DetailStat label="불참" value={`${summary.absenceCount}회`} />
      </dl>
      <div className="mt-5">
        <h3 className="text-sm font-bold text-baeruri-text">
          불참 날짜와 사유
        </h3>
        {summary.absences.length ? (
          <div className="mt-3 divide-y divide-baeruri-border rounded-[18px] border border-baeruri-border px-4">
            {summary.absences.map((absence) => (
              <div key={absence.id} className="py-3 text-sm">
                <strong>{formatAbsenceTitle(absence)}</strong>
                <p className="mt-1 break-keep text-baeruri-secondary">
                  {absence.reason}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-3 rounded-2xl bg-baeruri-mint px-4 py-3 text-sm text-emerald-800">
            기록된 불참 사유가 없어요.
          </p>
        )}
      </div>
    </MonthlyDetailShell>
  );
}

export function FeeDetails({ monthly }) {
  const { billingMonth, setBillingMonth, summary, loading, errorMessage } =
    monthly;
  const fee = summary.fee;
  return (
    <MonthlyDetailShell
      title="내 회비 내역"
      eyebrow={getMonthLabel(billingMonth)}
      billingMonth={billingMonth}
      setBillingMonth={setBillingMonth}
      loading={loading}
      errorMessage={errorMessage}
    >
      <div className="rounded-[18px] bg-baeruri-background p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs text-baeruri-secondary">해당 월 회비</p>
            <strong className="mt-2 block text-lg tabular-nums">
              {fee.amount ? formatWon(fee.amount) : "납부 내역 준비 전"}
            </strong>
          </div>
          <Badge tone={fee.paid ? "green" : "red"}>
            {fee.paid ? "납부 완료" : "미입금"}
          </Badge>
        </div>
        {fee.paidAt ? (
          <p className="mt-4 text-sm text-baeruri-secondary">
            납부일 · {new Date(fee.paidAt).toLocaleDateString("ko-KR")}
          </p>
        ) : null}
      </div>
    </MonthlyDetailShell>
  );
}

function MonthlyDetailShell({
  title,
  eyebrow,
  billingMonth,
  setBillingMonth,
  loading,
  errorMessage,
  children,
}) {
  return (
    <section className="baeruri-panel p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-baeruri-pink">{eyebrow}</p>
          <h2 className="font-baeruri-display mt-1 text-[21px]">{title}</h2>
        </div>
        <label className="text-xs font-semibold text-baeruri-secondary">
          조회 월
          <input
            type="month"
            value={billingMonth}
            onChange={(event) => setBillingMonth(event.target.value)}
            className="baeruri-input mt-2 block bg-white"
          />
        </label>
      </div>
      {loading ? (
        <p
          className="mt-5 rounded-2xl bg-baeruri-background p-4 text-sm text-baeruri-secondary"
          role="status"
        >
          월별 내역을 불러오고 있어요.
        </p>
      ) : errorMessage ? (
        <p
          className="mt-5 rounded-2xl bg-baeruri-yellow p-4 text-sm text-amber-900"
          role="alert"
        >
          {errorMessage}
        </p>
      ) : (
        <div className="mt-5">{children}</div>
      )}
    </section>
  );
}

function DetailStat({ label, value }) {
  return (
    <div className="rounded-[18px] bg-baeruri-background px-2 py-4 text-center">
      <dt className="text-[11px] text-baeruri-secondary">{label}</dt>
      <dd className="mt-1 font-bold tabular-nums">{value}</dd>
    </div>
  );
}

function getActivityMonthLabel(billingMonth) {
  const month = Number(String(billingMonth).slice(5, 7));
  return Number.isFinite(month) && month > 0 ? `${month}월 활동` : "월별 활동";
}
function formatAbsenceTitle(absence) {
  return [absence.date, absence.title].filter(Boolean).join(" · ") || "정모";
}
