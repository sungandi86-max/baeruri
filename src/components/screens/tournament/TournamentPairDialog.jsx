import React, { useEffect, useState } from "react";
import { Button } from "../../ui/Button";
import { BAERURI_LEVELS } from "../../../constants/levels";

export function TournamentPairDialog({ entries, saving, onClose, onConfirm }) {
  const [form, setForm] = useState({ teamName: "", level: "D", note: "" });
  const [message, setMessage] = useState("");
  useEffect(() => {
    setForm({ teamName: entries.map((entry) => entry.name).join(" · "), level: suggestedLevel(entries), note: "" });
    setMessage("");
  }, [entries]);

  const submit = async (event) => {
    event.preventDefault();
    if (!form.teamName.trim()) return setMessage("팀명을 입력해주세요.");
    const result = await onConfirm({ ...form, teamName: form.teamName.trim(), note: form.note.trim() });
    if (result.ok) onClose();
    else setMessage(result.message);
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/30 p-0 sm:items-center sm:p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="w-full max-w-lg rounded-t-[24px] bg-white p-5 shadow-lg sm:rounded-[24px] sm:p-6" role="dialog" aria-modal="true" aria-labelledby="pair-dialog-title">
        <div className="flex items-start justify-between gap-4">
          <div><p className="text-xs font-semibold text-baeruri-pink">파트너 매칭</p><h2 id="pair-dialog-title" className="font-baeruri-display mt-1 text-[21px]">이 두 명으로 팀 만들기</h2></div>
          <button type="button" className="min-h-11 min-w-11 rounded-xl text-xl text-baeruri-secondary" aria-label="닫기" onClick={onClose}>×</button>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">{entries.map((entry, index) => <div key={entry.id} className="rounded-2xl bg-baeruri-background p-4"><p className="text-xs text-baeruri-muted">선수 {index + 1}</p><strong className="mt-1 block break-keep">{entry.name}</strong><span className="mt-1 block text-sm text-baeruri-secondary">{entry.level || "급수 미입력"}</span></div>)}</div>
        <form className="mt-5 space-y-4" onSubmit={submit}>
          <Field label="팀명" value={form.teamName} onChange={(value) => setForm({ ...form, teamName: value })} />
          <label className="block text-sm font-semibold text-baeruri-secondary">팀 급수<select className="baeruri-input mt-2" value={form.level} onChange={(event) => setForm({ ...form, level: event.target.value })}>{BAERURI_LEVELS.map((level) => <option key={level}>{level}</option>)}</select></label>
          <Field label="비고" value={form.note} onChange={(value) => setForm({ ...form, note: value })} placeholder="선택 입력" />
          {message ? <p className="text-sm text-baeruri-pink-strong" role="alert">{message}</p> : null}
          <div className="flex gap-2"><Button type="button" variant="outline" className="flex-1" onClick={onClose}>취소</Button><Button type="submit" className="flex-1" disabled={saving}>{saving ? "팀 생성 중..." : "팀 만들기"}</Button></div>
        </form>
      </section>
    </div>
  );
}

function Field({ label, value, onChange, ...props }) {
  return <label className="block text-sm font-semibold text-baeruri-secondary">{label}<input className="baeruri-input mt-2" value={value} onChange={(event) => onChange(event.target.value)} {...props} /></label>;
}

function suggestedLevel(entries) {
  const levels = entries.map((entry) => entry.level).filter(Boolean);
  return levels[0] || "D";
}
