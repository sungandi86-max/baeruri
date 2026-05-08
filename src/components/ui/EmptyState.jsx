import React from "react";

export function EmptyState({ title, desc }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center">
      <p className="font-bold text-slate-700">{title}</p>
      {desc ? <p className="mt-2 text-sm text-slate-400">{desc}</p> : null}
    </div>
  );
}
