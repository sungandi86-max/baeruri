import React, { useEffect, useState } from "react";
import { Card, CardContent } from "../../ui/Card";
import { Button } from "../../ui/Button";
import { Badge } from "../../ui/Badge";

export function CourtBoard({ activeCourts, activeQueue = [], formatElapsed, displayName, displayTeam, endGame, cancelGame, replaceCourtPlayer, saving = false, canManage = true, targetMatchId = null }) {
  const targetCourt = activeCourts.find((court) => targetMatchId && String(court.gameId || "") === String(targetMatchId));
  const [selectedCourtName, setSelectedCourtName] = useState(targetCourt?.name || activeCourts.find((court) => court.status === "경기중")?.name || activeCourts[0]?.name || "");
  const selectedCourt = activeCourts.find((court) => court.name === selectedCourtName) || activeCourts[0];
  const mobileColumns = activeCourts.length === 2 ? "grid-cols-2" : "grid-cols-3";

  useEffect(() => { if (targetCourt?.name) setSelectedCourtName(targetCourt.name); }, [targetCourt?.name, targetMatchId]);
  useEffect(() => {
    if (!activeCourts.some((court) => court.name === selectedCourtName)) setSelectedCourtName(activeCourts.find((court) => court.status === "경기중")?.name || activeCourts[0]?.name || "");
  }, [activeCourts, selectedCourtName]);

  return <div>
    <div className={`grid ${mobileColumns} gap-2 md:hidden`} role="tablist" aria-label="운영 코트 선택">
      {activeCourts.map((court) => {
        const selected = court.name === selectedCourt?.name;
        const playing = court.status === "경기중";
        return <button key={court.name} type="button" role="tab" aria-selected={selected} aria-controls={`court-panel-${court.name}`} onClick={() => setSelectedCourtName(court.name)} className={`min-h-14 min-w-0 rounded-2xl border px-3 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink ${selected ? "border-baeruri-pink bg-baeruri-pink-soft" : "border-baeruri-border bg-white"}`}>
          <span className="block truncate text-xs font-bold text-baeruri-text">{court.name}</span>
          <span className={`mt-1 block truncate text-[11px] font-semibold ${playing ? "text-baeruri-pink" : "text-baeruri-muted"}`}>{playing ? formatElapsed(court.startedAt) : "비어 있음"}</span>
        </button>;
      })}
    </div>
    <div className="mt-3 min-w-0 overflow-hidden md:hidden" role="tabpanel" id={selectedCourt ? `court-panel-${selectedCourt.name}` : undefined}>
      {selectedCourt ? <CourtCard court={selectedCourt} activeQueue={activeQueue} formatElapsed={formatElapsed} displayName={displayName} displayTeam={displayTeam} endGame={endGame} cancelGame={cancelGame} replaceCourtPlayer={replaceCourtPlayer} saving={saving} canManage={canManage} isTargetMatch={Boolean(targetMatchId && String(selectedCourt.gameId || "") === String(targetMatchId))} compact /> : null}
    </div>
    <div className="hidden gap-3 md:grid md:grid-cols-2 min-[1400px]:grid-cols-3">
      {activeCourts.map((court) => <CourtCard key={court.name} court={court} activeQueue={activeQueue} formatElapsed={formatElapsed} displayName={displayName} displayTeam={displayTeam} endGame={endGame} cancelGame={cancelGame} replaceCourtPlayer={replaceCourtPlayer} saving={saving} canManage={canManage} isTargetMatch={Boolean(targetMatchId && String(court.gameId || "") === String(targetMatchId))} />)}
    </div>
  </div>;
}

function CourtCard({ court, activeQueue, formatElapsed, displayName, displayTeam, endGame, cancelGame, replaceCourtPlayer, saving, canManage, isTargetMatch, compact = false }) {
  const playing = court.status === "경기중";
  return <Card className={`min-w-0 overflow-hidden rounded-[24px] ${isTargetMatch ? "border-baeruri-pink bg-baeruri-pink-soft ring-2 ring-baeruri-pink-soft" : playing ? "border-baeruri-pink bg-baeruri-pink-soft" : "border-baeruri-border bg-white"}`}>
    <CardContent className={compact ? "p-4" : "p-4 md:p-5"}>
      <div className="flex items-center justify-between gap-3"><h3 className="font-bold">{court.name}</h3><div className="flex flex-wrap justify-end gap-2">{isTargetMatch ? <Badge tone="pink">알림 경기</Badge> : null}<Badge tone={playing ? "green" : "slate"}>{playing ? "경기 중" : "비어 있음"}</Badge></div></div>
      {playing ? <div className="mt-3">
        <p className="text-xl font-bold tabular-nums text-baeruri-pink">{formatElapsed(court.startedAt)}</p>
        <div className="mt-3 rounded-2xl bg-white p-3 text-sm">
          <div className="grid grid-cols-[minmax(0,1fr)_28px_minmax(0,1fr)] items-stretch gap-2"><TeamPanel label="A팀" team={court.a} displayName={displayName} displayTeam={displayTeam} /><div className="flex items-center justify-center text-xs font-bold text-baeruri-muted">VS</div><TeamPanel label="B팀" team={court.b} displayName={displayName} displayTeam={displayTeam} /></div>
          {canManage ? <div className="mt-4 grid grid-cols-3 gap-2"><Button disabled={saving} onClick={() => endGame(court.name, "A팀 승")} variant="outline" className="min-h-[52px] min-w-0 w-full whitespace-nowrap rounded-full px-1 text-sm">A승</Button><Button disabled={saving} onClick={() => endGame(court.name, "B팀 승")} variant="outline" className="min-h-[52px] min-w-0 w-full whitespace-nowrap rounded-full px-1 text-sm">B승</Button><Button disabled={saving} onClick={() => endGame(court.name, "무기록")} variant="outline" className="min-h-[52px] min-w-0 w-full whitespace-nowrap rounded-full px-1 text-sm">무기록</Button></div> : null}
          {canManage ? <Button disabled={saving} onClick={() => { if (window.confirm(`${court.name} 경기를 취소할까요? 선수들은 대기열로 돌아갑니다.`)) cancelGame?.(court.name); }} variant="outline" className="mt-2 min-h-[48px] w-full rounded-full border-rose-200 text-sm text-rose-700 hover:bg-rose-50 disabled:text-baeruri-muted">경기 취소</Button> : null}
          {canManage && activeQueue.length ? <PlayerSwapDetails court={court} activeQueue={activeQueue} displayName={displayName} saving={saving} onReplace={replaceCourtPlayer} /> : null}
        </div>
      </div> : <div className="mt-3 rounded-2xl bg-baeruri-background px-4 py-4 text-sm text-baeruri-muted">현재 진행 중인 경기가 없습니다.</div>}
    </CardContent>
  </Card>;
}

function TeamPanel({ label, team, displayName, displayTeam }) { return <div className="min-w-0 rounded-2xl bg-baeruri-background p-3"><p className="text-xs font-bold text-baeruri-muted">{label}</p><TeamNames team={team} displayName={displayName} displayTeam={displayTeam} /></div>; }

function PlayerSwapDetails({ court, activeQueue, displayName, saving, onReplace }) {
  const players = [...court.a, ...court.b];
  return <details className="mt-3 rounded-2xl border border-baeruri-border bg-white"><summary className="flex min-h-12 cursor-pointer items-center justify-between gap-3 px-3 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">선수 교체 <span className="text-baeruri-muted">대기 선수 선택</span></summary><div className="space-y-2 border-t border-baeruri-border p-3">{players.map((player, index) => <label key={`${court.name}-${String(player?.id || player)}-${index}`} className="grid grid-cols-[72px_minmax(0,1fr)] items-center gap-2"><span className="truncate text-xs font-semibold text-baeruri-secondary">{resolvePlayerName(player, displayName)}</span><select aria-label={`${resolvePlayerName(player, displayName)} 교체 선수`} value={player?.id || player} disabled={saving} onChange={(event) => onReplace(court.name, player?.id || player, event.target.value)} className="min-h-12 min-w-0 rounded-xl border border-baeruri-border bg-white px-3 text-xs outline-none focus:border-baeruri-pink"><option value={player?.id || player}>유지</option>{activeQueue.map((name) => <option key={name} value={name}>{displayName(name)}</option>)}</select></label>)}</div></details>;
}

function TeamNames({ team, displayName, displayTeam }) {
  if (!Array.isArray(team)) return <b className="mt-2 block break-keep">{displayTeam?.(team) || "선수 정보 없음"}</b>;
  return <div className="mt-2 space-y-1.5">{team.map((player, index) => { const level = typeof player === "object" ? player?.level || player?.member_level || "" : ""; return <p key={`${String(player?.id || player)}-${index}`} className="min-w-0"><span className="block break-keep font-semibold [overflow-wrap:anywhere]">{resolvePlayerName(player, displayName)}</span>{level ? <span className="block text-[11px] font-medium text-baeruri-muted">{level}</span> : null}</p>; })}</div>;
}

function resolvePlayerName(player, displayName) { const identity = typeof player === "object" ? player?.id || player?.member_id || player?.name : player; return typeof displayName === "function" ? displayName(identity) : String(player?.name || identity || "선수 정보 없음"); }
