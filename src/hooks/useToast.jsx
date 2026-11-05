import React, { createContext, useContext, useState } from "react";
import { Badge } from "../components/ui/Badge";

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);

  const showToast = (message, tone = "blue") => {
    setToast({ message, tone, id: Date.now() });
    window.setTimeout(() => setToast(null), 1800);
  };

  return (
    <ToastContext.Provider value={showToast}>
      {children}
      {toast ? (
        <div className="fixed left-1/2 top-5 z-[80] w-[calc(100%-32px)] max-w-sm -translate-x-1/2 rounded-2xl border border-slate-200 bg-white/95 px-5 py-4 text-sm font-bold text-slate-800 shadow-2xl backdrop-blur">
          <div className="flex items-start gap-3">
            <Badge tone={toast.tone}>{toast.tone === "red" ? "오류" : "알림"}</Badge>
            <span className="min-w-0 flex-1 break-keep [overflow-wrap:anywhere]">{toast.message}</span>
          </div>
        </div>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext) || (() => {});
}
