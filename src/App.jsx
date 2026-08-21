import React from "react";
import { ToastProvider } from "./hooks/useToast";
import { AppShell } from "./components/layout/AppShell";
import { PublicInviteForm } from "./components/screens/PublicInviteForm";

export default function BaeruriApp() {
  const pathname = window.location.pathname.replace(/\/+$/, "") || "/";
  if (["/join", "/invite/fc2026"].includes(pathname)) {
    return <PublicInviteForm />;
  }
  return <ToastProvider><AppShell /></ToastProvider>;
}
