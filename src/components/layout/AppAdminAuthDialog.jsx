import React from "react";
import { Icon } from "../ui/Icon";

export function AppAdminAuthDialog({
  pendingRole,
  password,
  hasError,
  onPasswordChange,
  onCancel,
  onConfirm,
}) {
  if (!pendingRole) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/35 p-4 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="admin-auth-title">
      <div className="w-full max-w-sm rounded-[24px] bg-white p-6 shadow-lg">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-baeruri-pink-soft text-baeruri-pink"><Icon name="shield" /></div>
        <p className="mt-5 text-sm font-semibold text-baeruri-pink">운영진 모드</p>
        <h2 id="admin-auth-title" className="mt-1 text-xl font-bold">운영진 인증</h2>
        <p className="mt-2 text-sm leading-6 text-baeruri-secondary">관리 기능에 접근하려면 비밀번호를 입력해주세요.</p>
        <label className="mt-5 block text-sm font-semibold text-baeruri-text" htmlFor="admin-password">비밀번호</label>
        <input id="admin-password" type="password" value={password} onChange={(event) => onPasswordChange(event.target.value)} onKeyDown={(event) => event.key === "Enter" && onConfirm()} autoFocus className="mt-2 min-h-12 w-full rounded-2xl border border-baeruri-border px-4 text-sm outline-none transition focus:border-baeruri-pink focus:ring-2 focus:ring-baeruri-pink-soft" placeholder="비밀번호 입력" aria-invalid={hasError} />
        {hasError && <p className="mt-2 text-sm font-semibold text-rose-600">비밀번호가 맞지 않습니다.</p>}
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button type="button" onClick={onCancel} className="min-h-12 rounded-2xl border border-baeruri-border bg-white text-sm font-semibold text-baeruri-secondary">취소</button>
          <button type="button" onClick={onConfirm} className="min-h-12 rounded-2xl bg-baeruri-pink text-sm font-semibold text-white">확인</button>
        </div>
      </div>
    </div>
  );
}
