import React from "react";

export const COURT_COUNT_OPTIONS = [1, 2, 3];

export function CourtCountSelector({ value, onChange, disabled = false, label = "코트 수" }) {
  const selected = Number(value);

  return (
    <div className="grid grid-cols-3 gap-2" role="group" aria-label={label}>
      {COURT_COUNT_OPTIONS.map((courtCount) => {
        const active = selected === courtCount;
        return (
          <button
            key={courtCount}
            type="button"
            aria-pressed={active}
            disabled={disabled}
            onClick={() => onChange(courtCount)}
            className={`min-h-12 rounded-2xl border px-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink disabled:cursor-not-allowed disabled:opacity-50 ${active ? "border-baeruri-pink bg-baeruri-pink-soft text-baeruri-pink" : "border-baeruri-border bg-white text-baeruri-secondary hover:bg-baeruri-background"}`}
          >
            {courtCount}코트
          </button>
        );
      })}
    </div>
  );
}
