import React from "react";
import { ToastProvider } from "./hooks/useToast";
import { PublicInviteForm } from "./components/screens/PublicInviteForm";
import { AuthGate } from "./components/auth/AuthGate";
import { isSupabaseConfigured } from "./lib/supabase";

export default function BaeruriApp() {
  const pathname = window.location.pathname.replace(/\/+$/, "") || "/";
  if (["/join", "/invite/fc2026"].includes(pathname) && !isSupabaseConfigured) {
    return <PublicInviteForm />;
  }
  return <ToastProvider><AuthGate /></ToastProvider>;
}
