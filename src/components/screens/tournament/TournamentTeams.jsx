import React, { useEffect, useState } from "react";
import { Button } from "../../ui/Button";
import { EmptyState } from "../../ui/EmptyState";
import { BAERURI_LEVELS } from "../../../constants/levels";

const EMPTY_TEAM = Object.freeze({ team_name: "", player1: "", player2: "", level: "D", note: "", seed: "" });

export function TournamentTeams({ teams, canManage, canMutate, saving, onCreate, onUpdate, onDelete }) {
  const [editingId, setEditingId] = useState("");
  const [form, setForm] = useState(EMPTY_TEAM);
  const [message, setMessage] = useState("");
  useEffect(() => { setEditingId(""); setForm(EMPTY_TEAM); setMessage(""); }, [teams[0]?.tournament_id]);

  const edit = (team) => { setEditingId(team.id); setForm({ ...EMPTY_TEAM, ...team, seed: team.seed ?? "" }); setMessage(""); };
  const reset = () => { setEditingId(""); setForm(EMPTY_TEAM); setMessage(""); };
  const submit = async (event) => {
    event.preventDefault();
    if (![form.team_name, form.player1, form.player2].every((value) => value.trim())) return setMessage("팀명과 두 선수 이름을 모두 입력해주세요.");
    if (form.player1.trim() === form.player2.trim()) return setMessage("서로 다른 두 선수를 입력해주세요.");
    const values = { team_name: form.team_name.trim(), player1: form.player1.trim(), player2: form.player2.trim(), level: form.level || null, note: form.note.trim() || null, seed: form.seed === "" ? null : Number(form.seed) };
    const result = editingId ? await onUpdate(editingId, values) : await onCreate(values);
    if (result.ok) reset(); else setMessage(result.message);
  };

  return (
    <div className={`grid gap-5 ${canManage ? "min-[1200px]:grid-cols-[minmax(300px,0.72fr)_minmax(0,1.28fr)]" : ""}`}>
      {canManage ? (
        <form className="baeruri-panel p-5 sm:p-6" onSubmit={submit}>
          <h2 className="font-baeruri-display text-[20px]">{editingId ? "팀 수정" : "팀 등록"}</h2>
          <div className="mt-4 space-y-3">
            <Input label="팀명" value={form.team_name} onChange={(value) => setForm({ ...form, team_name: value })} placeholder="배루리 A" />
            <div className="grid grid-cols-2 gap-3"><Input label="선수 1" value={form.player1} onChange={(value) => setForm({ ...form, player1: value })} /><Input label="선수 2" value={form.player2} onChange={(value) => setForm({ ...form, player2: value })} /></div>
            <div className="grid grid-cols-2 gap-3"><SelectLevel value={form.level} onChange={(value) => setForm({ ...form, level: value })} /><Input label="시드" type="number" min="1" value={form.seed} onChange={(value) => setForm({ ...form, seed: value })} placeholder="선택" /></div>
            <Input label="비고" value={form.note} onChange={(value) => setForm({ ...form, note: value })} placeholder="선택 입력" />
          </div>
          {message ? <p className="mt-3 text-sm text-baeruri-pink-strong" role="alert">{message}</p> : null}
          <div className="mt-4 flex gap-2">{editingId ? <Button type="button" variant="outline" className="flex-1" onClick={reset}>취소</Button> : null}<Button type="submit" className="flex-1" disabled={!canMutate || saving}>{saving ? "저장 중..." : editingId ? "수정 저장" : "팀 추가"}</Button></div>
        </form>
      ) : null}

      <section className="baeruri-panel p-5 sm:p-6">
        <div className="flex items-end justify-between gap-3"><div><p className="text-xs font-semibold text-baeruri-pink">사전 확정 파트너</p><h2 className="font-baeruri-display mt-1 text-[20px]">등록 팀 {teams.length}팀</h2></div></div>
        {!teams.length ? <div className="mt-5"><EmptyState title="아직 등록된 팀이 없어요." desc={canManage ? "팀명과 선수 두 명을 등록해주세요." : "운영진이 팀을 등록하면 여기에서 확인할 수 있어요."} /></div> : (
          <div className="mt-5 overflow-hidden rounded-2xl border border-baeruri-border">
            <div className="hidden grid-cols-[minmax(110px,1fr)_1.4fr_64px_64px_120px] gap-3 bg-baeruri-background px-4 py-3 text-xs font-semibold text-baeruri-secondary min-[900px]:grid"><span>팀명</span><span>선수</span><span>급수</span><span>조</span><span className="text-right">관리</span></div>
            <div className="divide-y divide-baeruri-border">{teams.map((team) => <TeamRow key={team.id} team={team} canManage={canManage} canMutate={canMutate} onEdit={() => edit(team)} onDelete={async () => { if (!window.confirm(`${team.team_name} 팀을 삭제할까요?`)) return; const result = await onDelete(team.id); if (!result.ok) setMessage(result.message); }} />)}</div>
          </div>
        )}
      </section>
    </div>
  );
}

function TeamRow({ team, canManage, canMutate, onEdit, onDelete }) {
  return <article className="grid gap-2 px-4 py-4 text-sm min-[900px]:grid-cols-[minmax(110px,1fr)_1.4fr_64px_64px_120px] min-[900px]:items-center min-[900px]:gap-3"><div className="flex items-center gap-2"><strong>{team.team_name}</strong>{team.seed ? <span className="rounded-full bg-baeruri-yellow px-2 py-0.5 text-[11px]">시드 {team.seed}</span> : null}</div><p className="text-baeruri-secondary">{team.player1} · {team.player2}</p><p><span className="min-[900px]:hidden">급수 </span>{team.level || "—"}</p><p><span className="min-[900px]:hidden">조 </span>{team.group_code ? `${team.group_code}조` : "미편성"}</p>{canManage ? <div className="flex justify-end gap-2"><button type="button" disabled={!canMutate} className="min-h-11 rounded-xl border border-baeruri-border px-3 font-semibold disabled:opacity-40" onClick={onEdit}>수정</button><button type="button" disabled={!canMutate} className="min-h-11 rounded-xl px-3 font-semibold text-baeruri-pink-strong disabled:opacity-40" onClick={onDelete}>삭제</button></div> : null}</article>;
}
function Input({ label, value, onChange, ...props }) { return <label className="text-xs font-semibold text-baeruri-secondary">{label}<input className="baeruri-input mt-2" value={value} onChange={(event) => onChange(event.target.value)} {...props} /></label>; }
function SelectLevel({ value, onChange }) { return <label className="text-xs font-semibold text-baeruri-secondary">급수<select className="baeruri-input mt-2" value={value} onChange={(event) => onChange(event.target.value)}>{BAERURI_LEVELS.map((level) => <option key={level}>{level}</option>)}</select></label>; }
