import React from "react";
import { ToastProvider } from "./hooks/useToast";
import { PublicInviteForm } from "./components/screens/PublicInviteForm";
import { PublicTournamentEntry } from "./components/screens/PublicTournamentEntry";
import { AuthGate } from "./components/auth/AuthGate";
import { AuthStatusScreen } from "./components/auth/AuthStatusScreen";
import { useSupabaseAuth } from "./hooks/useSupabaseAuth";
import { isSupabaseConfigured } from "./lib/supabase";
import { AppShell } from "./components/layout/AppShell";
import { getPreviewAuthMember, installSupabasePreviewGuard, seedUiPreview } from "./previewData";

const uiPreviewEnabled = import.meta.env.DEV && import.meta.env.VITE_UI_PREVIEW === "1";

export default function BaeruriApp() {
  if (uiPreviewEnabled) return <UiPreview />;
  return <ProductionApp />;
}

function ProductionApp() {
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

function UiPreview() {
  const params = new URLSearchParams(window.location.search);
  const screen = params.get("screen") || "홈";
  const detail = params.get("detail") || "참가자";
  const role = params.get("role") === "operator" ? "운영진" : "회원";
  const persona = params.get("persona") || params.get("role") || "member";
  const previewAuthMember = role === "운영진" ? null : getPreviewAuthMember(persona);
  seedUiPreview();
  installSupabasePreviewGuard();

  if (screen === "로그인") {
    return <AuthStatusScreen mode="signedOut" configured onPrimary={() => {}} />;
  }

  return <ToastProvider><AppShell authMember={previewAuthMember} remoteDataEnabled={false} initialTab={screen} initialEventDetailTab={detail} initialRoles={[role]} /></ToastProvider>;
}
