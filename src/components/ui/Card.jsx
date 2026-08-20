import React from "react";

export function Card({ children, className = "" }) {
  return <div className={`border border-baeruri-border bg-white ${className}`}>{children}</div>;
}

export function CardContent({ children, className = "" }) {
  return <div className={className}>{children}</div>;
}
