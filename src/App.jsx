import React from "react";
import { ToastProvider } from "./hooks/useToast";
import { AppShell } from "./components/layout/AppShell";
import { PublicInviteForm } from "./components/screens/PublicInviteForm";

export default function FunCockDashboard() {
  if (window.location.pathname === "/invite/fc2026") {
    return <PublicInviteForm />;
  }
  return <ToastProvider><AppShell /></ToastProvider>;
}
