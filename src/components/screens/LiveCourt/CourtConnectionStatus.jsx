import React from "react";

export function CourtConnectionStatus({ supabaseMode, loading, errorMessage, realtimeStatus, onRetry }) {
  if (!supabaseMode) return null;
  if (loading) return <p className="rounded-2xl bg-baeruri-background px-4 py-3 text-sm text-baeruri-secondary" role="status">코트 현황을 불러오고 있어요.</p>;
  if (errorMessage) return <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert"><span>{errorMessage}</span><button type="button" onClick={onRetry} className="min-h-12 rounded-2xl border border-rose-200 bg-white px-4 font-semibold">다시 시도</button></div>;
  if (realtimeStatus === "error") return <p className="rounded-2xl bg-baeruri-yellow px-4 py-3 text-sm text-amber-800" role="status">실시간 연결이 잠시 끊겼어요. 화면을 새로고침하면 최신 상태를 확인할 수 있어요.</p>;
  if (realtimeStatus === "unavailable") return <p className="rounded-2xl bg-baeruri-background px-4 py-3 text-sm text-baeruri-secondary" role="status">이 정모의 Supabase 연결을 준비하고 있어요.</p>;
  if (realtimeStatus === "connected") return <p className="text-right text-xs text-baeruri-muted" role="status">실시간 업데이트 중</p>;
  return <p className="text-right text-xs text-baeruri-muted" role="status">실시간 연결 중</p>;
}
