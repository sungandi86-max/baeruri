import React from "react";

export function Badge({ children, tone = "slate" }) {
  const tones = {
    slate: "bg-slate-100 text-slate-700 border-slate-200",
    navy: "bg-slate-950 text-white border-slate-950",
    blue: "bg-sky-50 text-sky-700 border-sky-200",
    pink: "bg-baeruri-pink-soft text-baeruri-pink border-baeruri-pink-soft",
    green: "bg-emerald-50 text-emerald-700 border-emerald-200",
    amber: "bg-amber-50 text-amber-700 border-amber-200",
    red: "bg-rose-50 text-rose-700 border-rose-200",
  };
  Object.assign(tones, {
    sky: tones.blue,
    gray: tones.slate,
    plain: tones.slate,
  });
  return <span className={`inline-flex shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-bold ${tones[tone] || tones.slate}`}>{children}</span>;
}
