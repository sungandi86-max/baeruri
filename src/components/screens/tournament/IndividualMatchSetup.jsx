import React, { useEffect, useMemo, useState } from "react";
import { Button } from "../../ui/Button";
import { EmptyState } from "../../ui/EmptyState";
import { buildIndividualSchedule, validateIndividualMatch } from "../../../utils/tournamentIndividualSchedule";

const SLOT_KEYS = Object.freeze(["player_a1_entry_id", "player_a2_entry_id", "player_b1_entry_id", "player_b2_entry_id"]);

export function IndividualMatchSetup({ tournament, entries, matches, canMutate, saving, onReplaceMatches }) {
  const [targetGames, setTargetGames] = useState(4);
  const [draft, setDraft] = useState([]);
  const [message, setMessage] = useState("");
  const eligible = useMemo(() => entries.filter((entry) => !["rejected", "cancelled"].includes(entry.status)), [entries]);

  useEffect(() => {
    setDraft(matches.map(toDraftMatch));
  }, [matches]);

  const generate = () => {
    const next = buildIndividualSchedule(eligible, targetGames, tournament.court_count);
    setDraft(next);
    setMessage(next.length ? `${next.length}경기를 고르게 구성했어요. 저장 전 선수를 직접 바꿀 수 있어요.` : "경기 구성에는 참가자 네 명 이상이 필요해요.");
  };

  const save = async () => {
    if (!draft.length) return setMessage("저장할 경기를 먼저 구성해주세요.");
    if (draft.some((match) => !validateIndividualMatch(match))) return setMessage("모든 경기에 서로 다른 참가자 네 명을 배정해주세요.");
    const payload = draft.map((match) => Object.fromEntries([...SLOT_KEYS, "court_number"].map((key) => [key, key === "court_number" ? Number(match[key]) : match[key]])));
    const result = await onReplaceMatches(payload);
    setMessage(result.ok ? "개인 경기표를 저장했어요." : result.message);
  };

  if (eligible.length < 4 && !matches.length) return <EmptyState title="경기 구성에는 참가자 네 명 이상이 필요해요." desc="참가 신청이 모이면 개인 경기표를 만들 수 있어요." />;

  return (
    <section className="baeruri-panel p-4 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div><p className="text-xs font-semibold text-baeruri-pink">개인 점수전</p><h2 className="font-baeruri-display mt-1 text-[21px]">경기 구성</h2><p className="mt-2 break-keep text-sm leading-6 text-baeruri-secondary">출전 수를 고르게 맞추고 파트너·상대 반복을 줄여 2명 대 2명 경기를 만듭니다.</p></div>
        <label className="text-sm font-semibold text-baeruri-secondary">1인당 목표 경기 수<input className="baeruri-input mt-2 w-full sm:w-36" type="number" min="1" max="20" value={targetGames} onChange={(event) => setTargetGames(event.target.value)} /></label>
      </div>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row"><Button type="button" variant="outline" disabled={!canMutate || saving} onClick={generate}>자동 경기 구성</Button><Button type="button" disabled={!canMutate || saving || !draft.length} onClick={save}>경기표 저장</Button></div>
      {message ? <p className="mt-4 rounded-xl bg-baeruri-background px-4 py-3 text-sm text-baeruri-secondary" role="status">{message}</p> : null}
      <div className="mt-5 space-y-3">{draft.map((match, index) => <MatchEditor key={`${index}-${match.id || "draft"}`} index={index} match={match} entries={eligible} courtCount={tournament.court_count} disabled={!canMutate || saving} onChange={(next) => setDraft((current) => current.map((item, itemIndex) => itemIndex === index ? next : item))} onDelete={() => setDraft((current) => current.filter((_, itemIndex) => itemIndex !== index))} />)}</div>
    </section>
  );
}

function MatchEditor({ index, match, entries, courtCount, disabled, onChange, onDelete }) {
  return <article className="rounded-2xl border border-baeruri-border p-4"><div className="flex items-center justify-between gap-3"><h3 className="font-semibold">경기 {index + 1}</h3><button type="button" className="min-h-11 px-2 text-sm font-semibold text-baeruri-pink-strong disabled:opacity-40" disabled={disabled} onClick={onDelete}>삭제</button></div><div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto_1fr_1fr_110px] sm:items-end">{SLOT_KEYS.map((key, slotIndex) => <React.Fragment key={key}>{slotIndex === 2 ? <span className="hidden pb-3 text-center text-xs text-baeruri-muted sm:block">VS</span> : null}<label className="text-xs text-baeruri-secondary">{slotIndex < 2 ? `A${slotIndex + 1}` : `B${slotIndex - 1}`}<select className="baeruri-input mt-1" value={match[key] || ""} disabled={disabled} onChange={(event) => onChange({ ...match, [key]: event.target.value })}><option value="">선택</option>{entries.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</select></label></React.Fragment>)}<label className="text-xs text-baeruri-secondary">코트<select className="baeruri-input mt-1" value={match.court_number || 1} disabled={disabled} onChange={(event) => onChange({ ...match, court_number: Number(event.target.value) })}>{Array.from({ length: tournamentCourtCount(courtCount) }, (_, courtIndex) => <option key={courtIndex + 1} value={courtIndex + 1}>{courtIndex + 1}</option>)}</select></label></div></article>;
}

function tournamentCourtCount(value) { return Math.max(1, Number(value) || 1); }
function toDraftMatch(match) { return Object.fromEntries([...SLOT_KEYS, "court_number", "id"].map((key) => [key, match[key]])); }
