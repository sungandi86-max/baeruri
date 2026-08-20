import React from "react";

export function Button({ children, className = "", variant, disabled, ...props }) {
  const base = "inline-flex min-h-12 items-center justify-center rounded-2xl px-4 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink focus-visible:ring-offset-2 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40";
  const style = variant === "outline" ? "border border-baeruri-border bg-white text-baeruri-secondary hover:bg-baeruri-background" : "bg-baeruri-pink text-white hover:opacity-90";
  return <button className={`${base} ${style} ${className}`} disabled={disabled} {...props}>{children}</button>;
}
