import React from "react";

export function OperatorCourtSummary({ court, votes, attendance }) {
  const { selectedEvent, supabaseMode, participation, courtLoading, courtErrorMessage, activeCourts, activeQueue } = court;
  const error = courtErrorMessage || (supabaseMode ? participation.error : "");
  const ready = !supabaseMode || (!courtLoading && participation.ready && !error);
  const attending = Object.values(votes[selectedEvent.id] || {}).filter((vote) => vote === "참석").length;
  const checkedIn = supabaseMode ? participation.rows.filter((row) => row.checked_in).length : Object.entries(attendance).filter(([key, value]) => key.startsWith(`${selectedEvent.id}-`) && value === "출석").length;
  const playing = activeCourts.filter((item) => item.status === "경기중").reduce((total, item) => total + item.a.length + item.b.length, 0);
  return <section aria-label="현장 운영 현황" className="rounded-2xl border border-baeruri-border bg-white px-3 py-3">
    <dl className="grid grid-cols-4 divide-x divide-baeruri-border text-center">
      {[["참석", attending], ["체크인", checkedIn], ["경기 중", playing], ["대기", activeQueue.length]].map(([label, value]) => <div key={label} className="min-w-0 px-1"><dt className="text-xs leading-5 text-baeruri-secondary">{label}</dt><dd className="mt-1 text-xl font-bold tabular-nums">{ready ? `${value}명` : "—"}</dd></div>)}
    </dl>
    {!ready ? <p role={error ? "alert" : "status"} className="mt-2 break-keep text-sm leading-6 text-baeruri-secondary">{error || "선택한 정모의 참석·경기 현황을 불러오고 있어요."}</p> : null}
  </section>;
}

