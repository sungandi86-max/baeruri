import React from "react";
import { CourtCountSelector } from "../../ui/CourtCountSelector";

export function CourtCountControl({ courtCount, saving, disabled, errorMessage, onChange }) {
  return (
    <section className="mb-4 rounded-[20px] border border-baeruri-border bg-white p-4" aria-labelledby="live-court-count-title">
      <div className="flex items-center justify-between gap-3">
        <div><p className="text-xs font-semibold text-baeruri-pink">현재 코트</p><h3 id="live-court-count-title" className="font-baeruri-display mt-1 text-[20px]">{Number(courtCount) || 2}코트 운영</h3></div>
        <span className="text-xs font-medium text-baeruri-muted">{saving ? "변경 중" : "즉시 반영"}</span>
      </div>
      <div className="mt-3 max-w-sm"><CourtCountSelector value={courtCount} onChange={onChange} disabled={disabled || saving} label="현장 코트 수 변경" /></div>
      {errorMessage ? <p className="mt-3 break-keep text-xs leading-5 text-rose-700" role="alert">{errorMessage}</p> : null}
    </section>
  );
}
