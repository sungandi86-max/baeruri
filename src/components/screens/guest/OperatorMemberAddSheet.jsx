import React, { useMemo, useState } from "react";
import { getBaeruriMemberType } from "../../../utils/baeruriFees";
import { getRealName } from "../../../utils/identity";

export function OperatorMemberAddSheet({ meeting, members, attendanceTypes = {}, votes = {}, saving = false, onSave, onClose }) {
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const activeVotes = votes?.[meeting.id] || {};
  const activeAttendance = attendanceTypes?.[meeting.id] || {};
  const eligible = useMemo(() => members
    .filter((member) => getRealName(member) && getBaeruriMemberType(member) !== "게스트")
    .filter((member) => {
      const raw = member.supabaseMember || {};
      return member.status !== "탈퇴" && raw.approval_status !== "pending"
        && raw.approval_status !== "rejected" && raw.status !== "inactive";
    })
    .filter((member) => !["attending","waiting"].includes(activeAttendance[member.id])
      && !["참석","대기신청","신청"].includes(activeVotes[member.id]))
    .sort((a,b) => String(a.name || "").localeCompare(String(b.name || ""), "ko")),
  [members, activeAttendance, activeVotes]);
  const filtered = eligible.filter((member) => String(member.name || "").includes(search.trim())
    || String(member.nick || "").includes(search.trim()));
  const toggle = (id) => setSelectedIds((old) => old.includes(id) ? old.filter((item) => item !== id) : [...old,id]);
  const submit = async () => {
    if (!selectedIds.length || busy || saving) return;
    setBusy(true);
    setError("");
    const result = await onSave(selectedIds);
    if (result?.ok) onClose();
    else {
      setSelectedIds(result?.failedIds || selectedIds);
      setError(result?.message || "일부 회원을 등록하지 못했어요. 확인 후 다시 시도해주세요.");
    }
    setBusy(false);
  };

  return (
    <div className="fixed inset-0 z-[75] flex items-end justify-center bg-black/50"
      onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-label="모임원 추가"
        className="flex max-h-[calc(100dvh-1.25rem)] w-full max-w-lg flex-col rounded-t-[28px] bg-white px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 shadow-xl">
        <div className="mx-auto mb-4 h-1.5 w-10 shrink-0 rounded-full bg-baeruri-border" />
        <div className="flex shrink-0 items-center justify-between gap-2">
          <h2 className="font-baeruri-display text-xl">모임원 추가</h2>
          <button type="button" onClick={onClose} disabled={busy} className="min-h-11 rounded-xl border border-baeruri-border px-3 text-sm font-semibold">닫기</button>
        </div>
        <p className="mt-1 shrink-0 text-xs text-baeruri-secondary">{meeting.title} · 이미 참석 신청된 회원은 제외돼요.</p>
        <input type="search" aria-label="추가할 인원 검색" placeholder="인원을 검색하세요."
          value={search} onChange={(event) => setSearch(event.target.value)}
          className="mt-4 min-h-12 w-full shrink-0 rounded-xl border border-baeruri-border px-3 text-base outline-none focus:border-baeruri-pink" />
        <div className="mt-3 min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-xl border border-baeruri-border" role="group" aria-label="추가할 회원 선택">
          {filtered.length ? filtered.map((member) => {
            const checked = selectedIds.includes(member.id);
            return <label key={member.id} className={`flex min-h-14 cursor-pointer items-center gap-3 border-b border-baeruri-border px-3 py-2 last:border-0 ${checked ? "bg-baeruri-pink-soft" : "bg-white"}`}>
              <input type="checkbox" checked={checked} disabled={busy || saving} onChange={() => toggle(member.id)}
                className="h-5 w-5 shrink-0 accent-baeruri-pink" />
              <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-baeruri-background text-sm font-semibold">
                {member.profileImage ? <img src={member.profileImage} alt="" className="h-full w-full object-cover" /> : String(member.name || "?").slice(0,1)}
              </span>
              <span className="min-w-0 flex-1">
                <strong className="block truncate text-sm">{member.name}</strong>
                <span className="text-xs text-baeruri-secondary">{[member.ageGroup || member.age_group,member.level].filter(Boolean).join(" · ") || "급수 미입력"}</span>
              </span>
            </label>;
          }) : <p className="p-5 text-center text-sm text-baeruri-secondary">추가할 회원이 없어요.</p>}
        </div>
        {error ? <p role="alert" className="mt-2 shrink-0 text-xs leading-5 text-rose-700">{error}</p> : null}
        <button type="button" disabled={busy || saving || !selectedIds.length}
          onClick={() => void submit()}
          className="mt-4 min-h-12 w-full shrink-0 rounded-xl bg-baeruri-pink px-4 text-sm font-bold text-white disabled:opacity-50">
          {busy || saving ? "등록 중…" : `${selectedIds.length}명 추가`}
        </button>
      </section>
    </div>
  );
}
