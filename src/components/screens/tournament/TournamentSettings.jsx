import React, { useEffect, useState } from "react";
import { Button } from "../../ui/Button";
import { TOURNAMENT_EVENT_OPTIONS, TOURNAMENT_FORMAT_OPTIONS, TOURNAMENT_STATUS_LABELS } from "../../../utils/tournaments";

const EMPTY_FORM = Object.freeze({ name: "", held_on: "", competition_type: "team", event_type: "womens_doubles", format: "group_league", individual_win_points: 3, individual_loss_points: 0, court_count: 3, game_point: 21, group_count: 2, status: "draft", note: "" });

export function TournamentSettings({ tournament, canManage, canMutate, saving, onCreate, onUpdate, onDelete, onSaved }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [message, setMessage] = useState("");
  useEffect(() => { setForm(tournament ? pickTournamentForm(tournament) : EMPTY_FORM); setMessage(""); }, [tournament?.id]);

  const submit = async (event) => {
    event.preventDefault();
    if (!form.name.trim()) return setMessage("대회명을 입력해주세요.");
    const values = { ...form, name: form.name.trim(), held_on: form.held_on || null, court_count: Number(form.court_count), game_point: Number(form.game_point), group_count: Number(form.group_count), individual_win_points: Number(form.individual_win_points), individual_loss_points: Number(form.individual_loss_points), note: form.note.trim() || null };
    const result = tournament ? await onUpdate(values) : await onCreate(values);
    setMessage(result.ok ? "대회 설정을 저장했어요." : result.message);
    if (result.ok) onSaved?.(result.data);
  };

  if (!canManage && !tournament) return <ReadonlyEmpty />;
  if (!canManage && tournament) return <TournamentSummary tournament={tournament} />;

  return (
    <form className="baeruri-panel p-5 sm:p-6" onSubmit={submit}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="text-xs font-semibold text-baeruri-pink">{tournament ? "대회 정보" : "새 자체대회"}</p><h2 className="font-baeruri-display mt-1 text-[20px]">대회 설정</h2></div>
        {tournament ? <span className="rounded-full bg-baeruri-pink-soft px-3 py-1 text-xs font-semibold text-baeruri-pink-strong">{TOURNAMENT_STATUS_LABELS[tournament.status]}</span> : null}
      </div>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <Field label="운영 방식" className="md:col-span-2"><div className="grid grid-cols-2 gap-2">{[["team", "팀 대회"], ["individual_points", "개인 점수전"]].map(([value, label]) => <button key={value} type="button" className={`min-h-12 rounded-xl border px-3 text-sm font-semibold ${form.competition_type === value ? "border-baeruri-pink bg-baeruri-pink-soft text-baeruri-pink-strong" : "border-baeruri-border bg-white text-baeruri-secondary"}`} onClick={() => setForm({ ...form, competition_type: value })}>{label}</button>)}</div></Field>
        <Field label="대회명"><input className="baeruri-input" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="TEAM BAERURI 여름 자체대회" /></Field>
        <Field label="개최일"><input className="baeruri-input" type="date" value={form.held_on} onChange={(event) => setForm({ ...form, held_on: event.target.value })} /></Field>
        <Field label="종목"><select className="baeruri-input" value={form.event_type} onChange={(event) => setForm({ ...form, event_type: event.target.value })}>{TOURNAMENT_EVENT_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
        {form.competition_type === "team" ? <Field label="방식"><select className="baeruri-input" value={form.format} onChange={(event) => setForm({ ...form, format: event.target.value })}>{TOURNAMENT_FORMAT_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field> : <IndividualRankingRules form={form} setForm={setForm} />}
        <Field label="코트 수"><input className="baeruri-input" type="number" min="1" max="20" value={form.court_count} onChange={(event) => setForm({ ...form, court_count: event.target.value })} /></Field>
        <Field label="경기 점수"><input className="baeruri-input" type="number" min="1" max="99" value={form.game_point} onChange={(event) => setForm({ ...form, game_point: event.target.value })} /></Field>
        {form.competition_type === "team" && form.format !== "tournament" ? <Field label="조 개수"><input className="baeruri-input" type="number" min="1" max="26" value={form.group_count} onChange={(event) => setForm({ ...form, group_count: event.target.value })} /></Field> : null}
        <Field label="상태"><select className="baeruri-input" value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>{Object.entries(TOURNAMENT_STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
        <Field label="메모" className="md:col-span-2"><textarea className="baeruri-input min-h-24 py-3" value={form.note} onChange={(event) => setForm({ ...form, note: event.target.value })} placeholder="대회 운영 메모를 입력하세요." /></Field>
      </div>
      {message ? <p className="mt-4 text-sm text-baeruri-secondary" role="status">{message}</p> : null}
      <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-end">
        {tournament ? <Button type="button" variant="outline" disabled={!canMutate || saving} onClick={async () => { if (!window.confirm("이 자체대회와 등록 팀, 경기표를 삭제할까요?")) return; const result = await onDelete(); if (!result.ok) setMessage(result.message); }}>대회 삭제</Button> : null}
        <Button type="submit" disabled={!canMutate || saving}>{saving ? "저장 중..." : tournament ? "설정 저장" : "새 자체대회 만들기"}</Button>
      </div>
    </form>
  );
}

function Field({ label, className = "", children }) { return <label className={`text-sm font-semibold text-baeruri-text ${className}`}>{label}<span className="mt-2 block font-normal">{children}</span></label>; }
function IndividualRankingRules({ form, setForm }) {
  return (
    <fieldset className="min-w-0">
      <legend className="text-sm font-semibold text-baeruri-text">개인 순위 점수</legend>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <label className="text-xs text-baeruri-secondary">승리 시<input className="baeruri-input mt-1" type="number" min="0" value={form.individual_win_points} onChange={(event) => setForm({ ...form, individual_win_points: event.target.value })} /></label>
        <label className="text-xs text-baeruri-secondary">패배 시<input className="baeruri-input mt-1" type="number" min="0" value={form.individual_loss_points} onChange={(event) => setForm({ ...form, individual_loss_points: event.target.value })} /></label>
      </div>
      <div className="mt-3 rounded-xl border border-baeruri-border bg-baeruri-background px-3 py-2.5 text-xs leading-5 text-baeruri-secondary">
        <p className="font-semibold text-baeruri-text">순위 기준</p>
        <p>승점 → 승수 → 득실차 → 총 득점</p>
        <p className="text-baeruri-muted">모든 기준이 같으면 공동 순위로 처리합니다.</p>
      </div>
    </fieldset>
  );
}
function pickTournamentForm(tournament) { return Object.fromEntries(Object.keys(EMPTY_FORM).map((key) => [key, tournament[key] ?? EMPTY_FORM[key]])); }
function ReadonlyEmpty() { return <section className="baeruri-panel p-8 text-center"><h2 className="font-baeruri-display text-[20px]">아직 등록된 자체대회가 없어요.</h2><p className="mt-2 text-sm text-baeruri-secondary">운영진이 대회를 만들면 경기표와 결과를 확인할 수 있어요.</p></section>; }
function TournamentSummary({ tournament }) { return <section className="baeruri-panel p-5 sm:p-6"><h2 className="font-baeruri-display text-[20px]">{tournament.name}</h2><dl className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4"><Summary label="운영 방식" value={tournament.competition_type === "individual_points" ? "개인 점수전" : "팀 대회"} /><Summary label="개최일" value={tournament.held_on || "미정"} /><Summary label="코트" value={`${tournament.court_count}코트`} /><Summary label="경기" value={`${tournament.game_point}점`} /></dl>{tournament.competition_type === "individual_points" ? <p className="mt-4 text-sm text-baeruri-secondary">승리 +{tournament.individual_win_points} · 패배 +{tournament.individual_loss_points}</p> : null}{tournament.note ? <p className="mt-5 rounded-2xl bg-baeruri-background p-4 text-sm text-baeruri-secondary">{tournament.note}</p> : null}</section>; }
function Summary({ label, value }) { return <div><dt className="text-xs text-baeruri-muted">{label}</dt><dd className="mt-1 font-semibold text-baeruri-text">{value}</dd></div>; }
