import React, { useEffect, useState } from "react";
import { Card, CardContent } from "../../ui/Card";
import { Button } from "../../ui/Button";
import { Badge } from "../../ui/Badge";

export function CourtBoard({ activeCourts, activeQueue = [], formatElapsed, displayName, displayTeam, getLevel, getAgeGroup, endGame, cancelGame, replaceCourtPlayer, saving = false, canManage = true, targetMatchId = null }) {
  return <div className={`grid min-w-0 gap-2 sm:gap-3 ${activeCourts.length === 1 ? "grid-cols-1" : "grid-cols-2"} ${activeCourts.length >= 3 ? "lg:grid-cols-3" : ""}`} aria-label="코트별 현재 경기">
    {activeCourts.map((court) => <CourtCard key={court.name} court={court} activeQueue={activeQueue} formatElapsed={formatElapsed} displayName={displayName} displayTeam={displayTeam} getLevel={(id) => court.participantLevels !== undefined ? court.participantLevels[String(id)] || court.legacyLevels?.[String(id)] || "" : getLevel?.(id)} getAgeGroup={getAgeGroup} endGame={endGame} cancelGame={cancelGame} replaceCourtPlayer={replaceCourtPlayer} saving={saving} canManage={canManage} isTargetMatch={Boolean(targetMatchId && String(court.gameId || "") === String(targetMatchId))} compact />)}
  </div>;
}

function CourtCard({ court, activeQueue, formatElapsed, displayName, displayTeam, getLevel, getAgeGroup, endGame, cancelGame, replaceCourtPlayer, saving, canManage, isTargetMatch, compact = false }) {
  const playing = court.status === "경기중";
  return <Card className={`min-w-0 overflow-hidden rounded-[24px] ${isTargetMatch ? "border-baeruri-pink bg-baeruri-pink-soft ring-2 ring-baeruri-pink-soft" : playing ? "border-baeruri-pink bg-baeruri-pink-soft" : "border-baeruri-border bg-white"}`}>
    <CardContent className={compact ? "p-2.5 sm:p-4" : "p-4 md:p-5"}>
      <div className="flex items-center justify-between gap-3"><h3 className="font-bold">{court.name}</h3><div className="flex flex-wrap justify-end gap-2">{isTargetMatch ? <Badge tone="pink">알림 경기</Badge> : null}<Badge tone={playing ? "green" : "slate"}>{playing ? "경기 중" : "비어 있음"}</Badge></div></div>
      {playing ? <div className="mt-3">
        <p className="text-xl font-bold tabular-nums text-baeruri-pink">{formatElapsed(court.startedAt)}</p>
        <div className="mt-3 rounded-2xl bg-white p-1.5 text-sm sm:p-3">
          <div className="grid grid-cols-[minmax(0,1fr)_16px_minmax(0,1fr)] items-stretch gap-1 sm:grid-cols-[minmax(0,1fr)_28px_minmax(0,1fr)] sm:gap-2"><TeamPanel label="A팀" team={court.a} displayName={displayName} displayTeam={displayTeam} getLevel={getLevel} getAgeGroup={getAgeGroup} /><div className="flex items-center justify-center text-xs font-bold text-baeruri-muted">VS</div><TeamPanel label="B팀" team={court.b} displayName={displayName} displayTeam={displayTeam} getLevel={getLevel} getAgeGroup={getAgeGroup} /></div>
          {canManage ? <div className="mt-4 grid grid-cols-3 gap-2"><Button disabled={saving} onClick={() => endGame(court.name, "A팀 승")} variant="outline" className="min-h-[52px] min-w-0 w-full whitespace-nowrap rounded-full px-1 text-sm">A승</Button><Button disabled={saving} onClick={() => endGame(court.name, "B팀 승")} variant="outline" className="min-h-[52px] min-w-0 w-full whitespace-nowrap rounded-full px-1 text-sm">B승</Button><Button disabled={saving} onClick={() => endGame(court.name, "무기록")} variant="outline" className="min-h-[52px] min-w-0 w-full whitespace-nowrap rounded-full px-1 text-sm">무기록</Button></div> : null}
          {canManage ? <Button disabled={saving} onClick={() => { if (window.confirm(`${court.name} 경기를 취소하고 선수들을 대기열로 돌려보낼까요? 경기 결과는 저장되지 않습니다.`)) cancelGame?.(court.name); }} variant="outline" className="mt-2 min-h-[48px] w-full rounded-full border-rose-200 text-sm text-rose-700 hover:bg-rose-50 disabled:text-baeruri-muted">경기 취소 · 대기로 복귀</Button> : null}
          {canManage && activeQueue.length ? <PlayerSwapDetails court={court} activeQueue={activeQueue} displayName={displayName} getAgeGroup={getAgeGroup} getLevel={getLevel} saving={saving} onReplace={replaceCourtPlayer} /> : null}
        </div>
      </div> : <div className="mt-3 rounded-2xl bg-baeruri-background px-4 py-4 text-sm text-baeruri-muted">현재 진행 중인 경기가 없습니다.</div>}
    </CardContent>
  </Card>;
}

function TeamPanel({ label, team, displayName, displayTeam, getLevel, getAgeGroup }) { return <div className="min-w-0 rounded-xl bg-baeruri-background p-1.5 sm:p-3"><p className="text-xs font-bold text-baeruri-muted">{label}</p><TeamNames team={team} displayName={displayName} displayTeam={displayTeam} getLevel={getLevel} getAgeGroup={getAgeGroup} /></div>; }

function PlayerSwapDetails({ court, activeQueue, displayName, getAgeGroup, getLevel, saving, onReplace }) {
  const players = [...court.a, ...court.b];
  const [selected, setSelected] = useState("");
  const [replacement, setReplacement] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [localSaving, setLocalSaving] = useState(false);

  const courtPlayersKey = players.map((player) => String(player?.id || player)).join("|");
  useEffect(() => {
    setSelected("");
    setReplacement("");
    setConfirming(false);
  }, [courtPlayersKey]);

  const available = activeQueue.filter((name) => !players.some((person) => String(person?.id || person) === String(name)));
  const canSubmit = !saving && !localSaving && selected && replacement && available.includes(replacement);
  const apply = async () => {
    if (!canSubmit || !confirming) return;
    setLocalSaving(true);
    try {
      await onReplace(court.name, selected, replacement);
    } finally {
      setLocalSaving(false);
      setConfirming(false);
      setSelected("");
      setReplacement("");
    }
  };
  return <details className="mt-3 rounded-2xl border border-baeruri-border bg-white">
    <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-3 px-3 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">
      선수 교체 <span className="text-baeruri-muted">대기 선수로 변경</span>
    </summary>
    <div className="space-y-3 border-t border-baeruri-border p-3">
      <p className="break-keep text-xs leading-5 text-baeruri-secondary">교체할 현재 선수와 대기 중인 선수를 선택한 다음 확인해주세요. 교체된 선수는 대기열로 돌아갑니다.</p>
      <label className="block text-xs font-semibold text-baeruri-secondary">
        교체할 선수
        <select aria-label={`${court.name} 교체할 현재 선수`} value={selected}
          disabled={saving || localSaving} onChange={(event) => { setSelected(event.target.value); setConfirming(false); }}
          className="mt-1 min-h-12 w-full rounded-xl border border-baeruri-border bg-white px-3 text-sm text-baeruri-text">
          <option value="">현재 선수 선택</option>
          {players.map((player, index) => {
            const id = String(player?.id || player);
            return <option key={`${id}-${index}`} value={id}>{resolvePlayerName(player, displayName)}</option>;
          })}
        </select>
      </label>
      <label className="block text-xs font-semibold text-baeruri-secondary">
        대기 선수
        <select aria-label={`${court.name} 교체할 대기 선수`} value={replacement}
          disabled={saving || localSaving || !selected} onChange={(event) => { setReplacement(event.target.value); setConfirming(false); }}
          className="mt-1 min-h-12 w-full rounded-xl border border-baeruri-border bg-white px-3 text-sm text-baeruri-text disabled:opacity-50">
          <option value="">대기 선수 선택</option>
          {available.map((name) => <option key={name} value={name}>
            {displayName(name)}{getAgeGroup?.(name) || getLevel?.(name) ? ` ${String(getAgeGroup?.(name) || "").replace("대", "")}${getLevel?.(name) || ""}` : ""}
          </option>)}
        </select>
      </label>
      {confirming && canSubmit ? <p role="alert" className="rounded-xl bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">
        {displayName(selected)} 선수를 {displayName(replacement)} 선수로 교체할까요?
      </p> : null}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={localSaving} onClick={() => { setSelected(""); setReplacement(""); setConfirming(false); }}
          className="min-h-12 rounded-xl border border-baeruri-border px-3 text-sm font-semibold">선택 취소</button>
        <button type="button" disabled={!canSubmit} onClick={() => confirming ? void apply() : setConfirming(true)}
          className="min-h-12 rounded-xl bg-baeruri-pink px-3 text-sm font-bold text-white disabled:opacity-40">
          {localSaving ? "교체 중…" : confirming ? "교체 확정" : "교체 확인"}
        </button>
      </div>
    </div>
  </details>;
}

function TeamNames({ team, displayName, displayTeam, getLevel, getAgeGroup }) {
  if (!Array.isArray(team)) return <b className="mt-2 block break-keep">{displayTeam?.(team) || "선수 정보 없음"}</b>;
  return <div className="mt-2 space-y-1.5">{team.map((player, index) => { const identity = typeof player === "object" ? player?.id || player?.member_id || player?.name : player; const level = (typeof player === "object" ? player?.level || player?.member_level : "") || getLevel?.(identity) || ""; const ageGroup = getAgeGroup?.(identity) || ""; return <p key={`${String(player?.id || player)}-${index}`} className="min-w-0"><span className="inline break-keep text-[11px] font-semibold [overflow-wrap:anywhere] sm:text-sm">{resolvePlayerName(player, displayName)}</span>{level || ageGroup ? <span className="ml-1 inline text-[10px] font-semibold text-baeruri-muted">{`${String(ageGroup).replace("대", "")}${level}`}</span> : null}</p>; })}</div>;
}

function resolvePlayerName(player, displayName) { const identity = typeof player === "object" ? player?.id || player?.member_id || player?.name : player; return typeof displayName === "function" ? displayName(identity) : String(player?.name || identity || "선수 정보 없음"); }

