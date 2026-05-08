import React from "react";
import { ToastProvider } from "./hooks/useToast";
import { AppShell } from "./components/layout/AppShell";

export default function FunCockDashboard() {
  return <ToastProvider><AppShell /></ToastProvider>;
}
