import React from "react";

export function Button({ children, className = "", variant, disabled, ...props }) {
  const base = "inline-flex items-center justify-center px-4 py-2 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-40";
  const style = variant === "outline" ? "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50" : "bg-slate-950 text-white hover:bg-slate-800";
  return <button className={`${base} ${style} ${className}`} disabled={disabled} {...props}>{children}</button>;
}
