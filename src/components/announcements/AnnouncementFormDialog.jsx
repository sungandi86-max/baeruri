import React, { useEffect, useState } from "react";
import { ANNOUNCEMENT_AUDIENCE, getAnnouncementAudienceLabel } from "../../utils/announcements";
import { Icon } from "../ui/Icon";

const DEFAULT_FORM = Object.freeze({
  title: "",
  content: "",
  audience: ANNOUNCEMENT_AUDIENCE.all,
  isPinned: false,
  sendNotification: false,
  meetingId: "",
});

export function AnnouncementFormDialog({ announcement = null, events = [], saving = false, errorMessage = "", onClose, onSubmit }) {
  const [form, setForm] = useState(() => getInitialForm(announcement));
  const editing = Boolean(announcement);
  const idPrefix = editing ? `announcement-edit-${announcement.id}` : "announcement-create";

  useEffect(() => {
    setForm(getInitialForm(announcement));
  }, [announcement]);

  const updateField = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
  };
  const submit = (event) => {
    event.preventDefault();
    const payload = {
      id: announcement?.id,
      title: form.title.trim(),
      content: form.content.trim(),
      audience: form.audience,
      isPinned: form.isPinned,
      meetingId: form.meetingId || null,
    };
    if (!editing) payload.sendNotification = form.sendNotification;
    void Promise.resolve(onSubmit(payload)).catch((error) => {
      if (error instanceof Error || (error && typeof error === "object")) return;
      throw error;
    });
  };
  const disabled = saving || !form.title.trim() || !form.content.trim();

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/35 p-4 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="announcement-form-title">
      <form onSubmit={submit} className="max-h-[calc(100dvh-2rem)] w-full max-w-2xl overflow-y-auto rounded-[24px] bg-white p-5 shadow-lg sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-baeruri-pink">공지사항</p>
            <h2 id="announcement-form-title" className="font-baeruri-display mt-1 text-[22px]">{editing ? "공지 수정" : "새 공지 작성"}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="공지 작성 닫기" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-baeruri-border text-baeruri-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">
            <Icon name="close" />
          </button>
        </div>

        <div className="mt-5 grid gap-4">
          {errorMessage ? (
            <p role="alert" className="rounded-2xl bg-rose-50 px-4 py-3 text-sm font-semibold leading-6 text-rose-700">{errorMessage}</p>
          ) : null}
          <Field label="제목" htmlFor={`${idPrefix}-title`}>
            <input id={`${idPrefix}-title`} value={form.title} onChange={(event) => updateField("title", event.target.value)} maxLength={80} className="baeruri-input w-full bg-white" placeholder="공지 제목" />
          </Field>
          <Field label="내용" htmlFor={`${idPrefix}-content`}>
            <textarea id={`${idPrefix}-content`} value={form.content} onChange={(event) => updateField("content", event.target.value)} rows={7} maxLength={2000} className="baeruri-input min-h-40 w-full resize-y bg-white py-3" placeholder="회원들이 확인할 내용을 적어주세요." />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="노출 대상" htmlFor={`${idPrefix}-audience`}>
              <select id={`${idPrefix}-audience`} value={form.audience} onChange={(event) => updateField("audience", event.target.value)} className="baeruri-input w-full bg-white">
                {Object.values(ANNOUNCEMENT_AUDIENCE).map((audience) => <option key={audience} value={audience}>{getAnnouncementAudienceLabel(audience)}</option>)}
              </select>
            </Field>
            <Field label="연결 정모" htmlFor={`${idPrefix}-meeting`}>
              <select id={`${idPrefix}-meeting`} value={form.meetingId} onChange={(event) => updateField("meetingId", event.target.value)} className="baeruri-input w-full bg-white">
                <option value="">연결 안 함</option>
                {events.map((event) => <option key={event.id} value={event.id}>{event.date} · {event.title || "정모"}</option>)}
              </select>
            </Field>
          </div>
          <label className="flex min-h-12 items-start gap-3 rounded-2xl bg-baeruri-background px-4 py-3 text-sm">
            <input type="checkbox" checked={form.isPinned} onChange={(event) => updateField("isPinned", event.target.checked)} className="mt-1 h-4 w-4 accent-baeruri-pink" />
            <span><strong className="block text-baeruri-text">중요공지로 표시</strong><span className="mt-1 block break-keep text-xs leading-5 text-baeruri-secondary">{editing ? "수정 시 새 알림은 발송되지 않습니다." : "중요공지는 Home에 표시되고 자동으로 알림이 발송됩니다."}</span></span>
          </label>
          {!editing ? (
            <label className="flex min-h-12 items-start gap-3 rounded-2xl bg-baeruri-background px-4 py-3 text-sm">
              <input type="checkbox" checked={form.sendNotification} onChange={(event) => updateField("sendNotification", event.target.checked)} className="mt-1 h-4 w-4 accent-baeruri-pink" />
              <span><strong className="block text-baeruri-text">알림 보내기</strong><span className="mt-1 block break-keep text-xs leading-5 text-baeruri-secondary">일반 공지도 선택한 대상에게 알림센터 알림을 보냅니다.</span></span>
            </label>
          ) : null}
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3">
          <button type="button" onClick={onClose} className="min-h-12 rounded-2xl border border-baeruri-border bg-white text-sm font-semibold text-baeruri-secondary">취소</button>
          <button type="submit" disabled={disabled} className="min-h-12 rounded-2xl bg-baeruri-pink px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40">{saving ? "저장 중" : editing ? "수정 저장" : "공지 등록"}</button>
        </div>
      </form>
    </div>
  );
}

function Field({ label, htmlFor, children }) {
  return (
    <div className="block text-sm font-semibold text-baeruri-text">
      <label htmlFor={htmlFor}>{label}</label>
      <span className="mt-2 block">{children}</span>
    </div>
  );
}

function getInitialForm(announcement) {
  if (!announcement) return { ...DEFAULT_FORM };
  return {
    title: announcement.title || "",
    content: announcement.content || "",
    audience: announcement.audience || ANNOUNCEMENT_AUDIENCE.all,
    isPinned: Boolean(announcement.is_pinned),
    sendNotification: false,
    meetingId: announcement.meeting_id || "",
  };
}
