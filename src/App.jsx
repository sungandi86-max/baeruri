import React from "react";
import { ToastProvider } from "./hooks/useToast";
import { PublicInviteForm } from "./components/screens/PublicInviteForm";
import { PublicTournamentEntry } from "./components/screens/PublicTournamentEntry";
import { guestInviteToken, scopedGuestRoute } from "./utils/guestInviteRoute";
import { GuestMeetingInvite } from "./components/screens/GuestMeetingInvite";
import { ScopedGuestMeetings } from "./components/screens/ScopedGuestMeetings";
import { AuthGate } from "./components/auth/AuthGate";
import { useSupabaseAuth } from "./hooks/useSupabaseAuth";
import { isSupabaseConfigured } from "./lib/supabase";
import { ClientCompatibilityNotice } from "./components/ClientCompatibilityNotice";

function AppContent() {
  const auth = useSupabaseAuth();
  const pathname = window.location.pathname.replace(/\/+$/, "") || "/";
  const inviteToken = guestInviteToken(pathname);
  if (inviteToken || /^\/guest\/invite(?:\/|$)/.test(pathname)) return <ToastProvider><GuestMeetingInvite key={`${inviteToken}-${auth.authUser?.id || "signed-out"}`} token={inviteToken} auth={auth} /></ToastProvider>;
  const guestRoute = scopedGuestRoute(pathname);
  if (guestRoute) return <ToastProvider><ScopedGuestMeetings key={`${auth.authUser?.id || "signed-out"}-${pathname}`} route={guestRoute} auth={auth}/></ToastProvider>;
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
