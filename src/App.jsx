import React from "react";
import { ToastProvider } from "./hooks/useToast";
import { PublicInviteForm } from "./components/screens/PublicInviteForm";
import { PublicTournamentEntry } from "./components/screens/PublicTournamentEntry";
import { AuthGate } from "./components/auth/AuthGate";
import { useSupabaseAuth } from "./hooks/useSupabaseAuth";
import { isSupabaseConfigured } from "./lib/supabase";
import { ClientCompatibilityNotice } from "./components/ClientCompatibilityNotice";

function AppContent() {
  const auth = useSupabaseAuth();
  const pathname = window.location.pathname.replace(/\/+$/, "") || "/";
  const tournamentApplication = pathname.match(/^\/tournament\/([0-9a-f-]{36})\/apply$/i);
  if (tournamentApplication) {
    return <ToastProvider><PublicTournamentEntry tournamentId={tournamentApplication[1]} auth={auth} /></ToastProvider>;
  }
  if (["/join", "/invite/fc2026"].includes(pathname) && !isSupabaseConfigured) {
    return <PublicInviteForm />;
  }
  return <ToastProvider><AuthGate auth={auth} /></ToastProvider>;
}

export default function BaeruriApp() {
  return <><ClientCompatibilityNotice /><AppContent /></>;
}
