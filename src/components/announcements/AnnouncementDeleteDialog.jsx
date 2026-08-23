import React from "react";
import { Icon } from "../ui/Icon";

export function AnnouncementDeleteDialog({ announcement, saving = false, errorMessage = "", onCancel, onConfirm }) {
  if (!announcement) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/35 p-4 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="announcement-delete-title" aria-describedby="announcement-delete-description">
      <section className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-[24px] bg-white p-5 shadow-lg sm:p-6">
        <div className="flex items-start gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-rose-50 text-rose-700"><Icon name="trash" /></span>
          <div className="min-w-0">
            <h2 id="announcement-delete-title" className="font-baeruri-display text-[22px]">공지사항을 삭제할까요?</h2>
            <p id="announcement-delete-description" className="mt-2 break-keep text-sm leading-6 text-baeruri-secondary">삭제한 공지는 복구할 수 없습니다. 테스트 공지나 잘못 등록한 공지만 삭제해주세요.</p>
          </div>
        </div>

        <p className="mt-5 break-words rounded-2xl bg-baeruri-background px-4 py-3 text-sm font-semibold leading-6 text-baeruri-text">{announcement.title}</p>
        {errorMessage ? <p role="alert" className="mt-3 rounded-2xl bg-rose-50 px-4 py-3 text-sm font-semibold leading-6 text-rose-700">{errorMessage}</p> : null}

        <div className="mt-6 grid grid-cols-2 gap-3">
          <button type="button" onClick={onCancel} disabled={saving} className="min-h-12 rounded-2xl border border-baeruri-border bg-white px-4 text-sm font-semibold text-baeruri-secondary disabled:opacity-50">취소</button>
          <button type="button" onClick={onConfirm} disabled={saving} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-rose-700 px-4 text-sm font-semibold text-white disabled:opacity-50"><Icon name="trash" size={18} />{saving ? "삭제 중" : "완전 삭제"}</button>
        </div>
      </section>
    </div>
  );
}
