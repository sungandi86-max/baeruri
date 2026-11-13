import React from "react";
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
          {canManage ? <Button disabled={saving} onClick={() => { if (window.confirm(`${court.name} 경기를 취소할까요? 선수들은 대기열로 돌아갑니다.`)) cancelGame?.(court.name); }} variant="outline" className="mt-2 min-h-[48px] w-full rounded-full border-rose-200 text-sm text-rose-700 hover:bg-rose-50 disabled:text-baeruri-muted">경기 취소</Button> : null}
          {canManage && activeQueue.length ? <PlayerSwapDetails court={court} activeQueue={activeQueue} displayName={displayName} getAgeGroup={getAgeGroup} getLevel={getLevel} saving={saving} onReplace={replaceCourtPlayer} /> : null}
        </div>
      </div> : <div className="mt-3 rounded-2xl bg-baeruri-background px-4 py-4 text-sm text-baeruri-muted">현재 진행 중인 경기가 없습니다.</div>}
    </CardContent>
  </Card>;
}

function TeamPanel({ label, team, displayName, displayTeam, getLevel, getAgeGroup }) { return <div className="min-w-0 rounded-xl bg-baeruri-background p-1.5 sm:p-3"><p className="text-xs font-bold text-baeruri-muted">{label}</p><TeamNames team={team} displayName={displayName} displayTeam={displayTeam} getLevel={getLevel} getAgeGroup={getAgeGroup} /></div>; }

function PlayerSwapDetails({ court, activeQueue, displayName, getAgeGroup, getLevel, saving, onReplace }) {
  const players = [...court.a, ...court.b];
  return <details className="mt-3 rounded-2xl border border-baeruri-border bg-white"><summary className="flex min-h-12 cursor-pointer items-center justify-between gap-3 px-3 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">선수 교체 <span className="text-baeruri-muted">대기 선수 선택</span></summary><div className="space-y-2 border-t border-baeruri-border p-3">{players.map((player, index) => <label key={`${court.name}-${String(player?.id || player)}-${index}`} className="grid grid-cols-[72px_minmax(0,1fr)] items-center gap-2"><span className="truncate text-xs font-semibold text-baeruri-secondary">{resolvePlayerName(player, displayName)}</span><select aria-label={`${resolvePlayerName(player, displayName)} 교체 선수`} value={player?.id || player} disabled={saving} onChange={(event) => onReplace(court.name, player?.id || player, event.target.value)} className="min-h-12 min-w-0 rounded-xl border border-baeruri-border bg-white px-3 text-xs outline-none focus:border-baeruri-pink"><option value={player?.id || player}>유지</option>{activeQueue.map((name) => <option key={name} value={name}>{displayName(name)}{getAgeGroup?.(name) || getLevel?.(name) ? ` ${String(getAgeGroup?.(name) || "").replace("대", "")}${getLevel?.(name) || ""}` : ""}</option>)}</select></label>)}</div></details>;
}

function TeamNames({ team, displayName, displayTeam, getLevel, getAgeGroup }) {
  if (!Array.isArray(team)) return <b className="mt-2 block break-keep">{displayTeam?.(team) || "선수 정보 없음"}</b>;
  return <div className="mt-2 space-y-1.5">{team.map((player, index) => { const identity = typeof player === "object" ? player?.id || player?.member_id || player?.name : player; const level = (typeof player === "object" ? player?.level || player?.member_level : "") || getLevel?.(identity) || ""; const ageGroup = getAgeGroup?.(identity) || ""; return <p key={`${String(player?.id || player)}-${index}`} className="min-w-0"><span className="inline break-keep text-[11px] font-semibold [overflow-wrap:anywhere] sm:text-sm">{resolvePlayerName(player, displayName)}</span>{level || ageGroup ? <span className="ml-1 inline text-[10px] font-semibold text-baeruri-muted">{`${String(ageGroup).replace("대", "")}${level}`}</span> : null}</p>; })}</div>;
}

function resolvePlayerName(player, displayName) { const identity = typeof player === "object" ? player?.id || player?.member_id || player?.name : player; return typeof displayName === "function" ? displayName(identity) : String(player?.name || identity || "선수 정보 없음"); }

