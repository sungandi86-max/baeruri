import React, { useEffect, useRef, useState } from "react";
import { CLIENT_UPGRADE_EVENT } from "../lib/clientCompatibility";
import { Button } from "./ui/Button";

export function ClientCompatibilityNotice() {
  const [required, setRequired] = useState(false);
  const dialog = useRef(null);
  useEffect(() => {
    const show = () => setRequired(true);
    window.addEventListener(CLIENT_UPGRADE_EVENT, show);
    return () => window.removeEventListener(CLIENT_UPGRADE_EVENT, show);
  }, []);
  useEffect(() => {
    if (required && !dialog.current.open) dialog.current.showModal();
  }, [required]);
  if (!required) return null;
  return (
      <dialog ref={dialog} onCancel={(event) => event.preventDefault()} role="alertdialog" aria-modal="true" aria-labelledby="client-upgrade-title" aria-describedby="client-upgrade-description" className="fixed inset-0 m-auto h-fit max-h-[calc(100%-2rem)] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-3xl border border-baeruri-border bg-baeruri-surface p-6 shadow-xl backdrop:bg-black/40">
        <h2 id="client-upgrade-title" className="text-lg font-bold text-baeruri-text">새 버전으로 다시 열어주세요</h2>
        <p id="client-upgrade-description" className="mt-3 text-sm leading-6 text-baeruri-secondary">앱이 업데이트되어 저장 요청이 차단됐어요. 새로고침한 뒤 최신 상태를 확인하고 다시 시도해주세요.</p>
        <Button autoFocus className="mt-5 w-full" style={{ backgroundColor: "var(--color-baeruri-pink-strong)" }} onClick={() => window.location.reload()}>새로고침</Button>
      </dialog>
  );
}
