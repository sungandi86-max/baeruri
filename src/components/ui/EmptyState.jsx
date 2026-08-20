import React from "react";

export function EmptyState({ title, desc }) {
  return (
    <div className="rounded-[20px] border border-dashed border-baeruri-border bg-baeruri-background p-8 text-center">
      <p className="font-semibold text-baeruri-text">{title}</p>
      {desc ? <p className="mt-2 text-sm text-baeruri-secondary">{desc}</p> : null}
    </div>
  );
}
