import React, { useEffect, useState } from "react";
import { Card, CardContent } from "../../ui/Card";
import { Button } from "../../ui/Button";
import { Badge } from "../../ui/Badge";

export function CourtBoard({ activeCourts, activeQueue = [], formatElapsed, displayName, displayTeam, endGame, cancelGame, replaceCourtPlayer, saving = false, canManage = true, targetMatchId = null }) {
  const targetCourt = activeCourts.find((court) => targetMatchId && String(court.gameId || "") === String(targetMatchId));
  const [selectedCourtName, setSelectedCourtName] = useState(targetCourt?.name || activeCourts.find((court) => court.status === "경기중")?.name || activeCourts[0]?.name || "");
  const selectedCourt = activeCourts.find((court) => court.name === selectedCourtName) || activeCourts[0];

  useEffect(() => {
    if (targetCourt?.name) setSelectedCourtName(targetCourt.name);
  }, [targetCourt?.name, targetMatchId]);

  useEffect(() => {
    if (!activeCourts.some((court) => court.name === selectedCourtName)) setSelectedCourtName(activeCourts[0]?.name || "");
  }, [activeCourts, selectedCourtName]);

  return (
    <div>
      <div className="grid grid-cols-3 gap-2 md:hidden" role="tablist" aria-label="운영 코트 선택">
        {activeCourts.map((court) => {
          const selected = court.name === selectedCourt?.name;
          const playing = court.status === "경기중";
          return (
            <button key={court.name} type="button" role="tab" aria-selected={selected} onClick={() => setSelectedCourtName(court.name)} className={`min-h-14 rounded-2xl border px-2 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink ${selected ? "border-baeruri-pink bg-baeruri-pink-soft" : "border-baeruri-border bg-white"}`}>
              <span className="block text-xs font-bold text-baeruri-text">{court.name}</span>
              <span className={`mt-1 block text-[11px] font-semibold ${playing ? "text-baeruri-pink" : "text-baeruri-muted"}`}>{playing ? formatElapsed(court.startedAt) : "대기"}</span>
            </button>
          );
        })}
      </div>
      <div className="mt-3 md:hidden">
        {selectedCourt ? <CourtCard court={selectedCourt} activeQueue={activeQueue} formatElapsed={formatElapsed} displayName={displayName} displayTeam={displayTeam} endGame={endGame} cancelGame={cancelGame} replaceCourtPlayer={replaceCourtPlayer} saving={saving} canManage={canManage} isTargetMatch={Boolean(targetMatchId && String(selectedCourt.gameId || "") === String(targetMatchId))} compact /> : null}
      </div>
      <div className="hidden gap-3 md:grid md:grid-cols-2 xl:grid-cols-3">
        {activeCourts.map((court) => <CourtCard key={court.name} court={court} activeQueue={activeQueue} formatElapsed={formatElapsed} displayName={displayName} displayTeam={displayTeam} endGame={endGame} cancelGame={cancelGame} replaceCourtPlayer={replaceCourtPlayer} saving={saving} canManage={canManage} isTargetMatch={Boolean(targetMatchId && String(court.gameId || "") === String(targetMatchId))} />)}
      </div>
    </div>
  );
}

function CourtCard({ court, activeQueue, formatElapsed, displayName, displayTeam, endGame, cancelGame, replaceCourtPlayer, saving, canManage, isTargetMatch, compact = false }) {
  return (
        <Card className={`rounded-[24px] ${isTargetMatch ? "border-baeruri-pink bg-baeruri-pink-soft ring-2 ring-baeruri-pink-soft" : court.status === "경기중" ? "border-baeruri-pink bg-baeruri-pink-soft" : "border-baeruri-border bg-white"}`}>
          <CardContent className="p-4 md:p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-bold">{court.name}</h3>
              <div className="flex flex-wrap justify-end gap-2">
                {isTargetMatch ? <Badge tone="pink">알림 경기</Badge> : null}
                <Badge tone={court.status === "경기중" ? "green" : "slate"}>{court.status}</Badge>
              </div>
            </div>
            {court.status === "경기중" ? (
              <div className="mt-3">
                <p className="text-2xl font-bold tabular-nums text-baeruri-pink">{formatElapsed(court.startedAt)}</p>
                <div className={`mt-3 rounded-2xl bg-white text-sm leading-7 ${compact ? "p-3" : "p-4"}`}>
                <div className="space-y-2">
                  <div className="rounded-2xl bg-baeruri-background p-3"><p className="text-xs font-bold text-baeruri-muted">A팀</p><TeamNames team={court.a} displayName={displayName} displayTeam={displayTeam} /></div>
                  <p className="text-center text-xs font-bold text-baeruri-muted">VS</p>
                  <div className="rounded-2xl bg-baeruri-background p-3"><p className="text-xs font-bold text-baeruri-muted">B팀</p><TeamNames team={court.b} displayName={displayName} displayTeam={displayTeam} /></div>
                </div>
                {canManage ? <div className="mt-4 grid grid-cols-3 gap-2">
                  <Button disabled={saving} onClick={() => endGame(court.name, "A팀 승")} variant="outline" className="w-full min-h-[52px] rounded-full text-sm whitespace-nowrap">A승</Button>
                  <Button disabled={saving} onClick={() => endGame(court.name, "B팀 승")} variant="outline" className="w-full min-h-[52px] rounded-full text-sm whitespace-nowrap">B승</Button>
                  <Button disabled={saving} onClick={() => endGame(court.name, "무기록")} variant="outline" className="w-full min-h-[52px] rounded-full text-sm whitespace-nowrap">종료</Button>
                </div> : null}
                {canManage ? <Button disabled={saving} onClick={() => {
                  if (window.confirm(`${court.name} 경기를 취소할까요? 선수들은 대기열로 돌아갑니다.`)) cancelGame?.(court.name);
                }} variant="outline" className="mt-2 min-h-[48px] w-full rounded-full border-rose-200 text-sm text-rose-700 hover:bg-rose-50 disabled:text-baeruri-muted">경기 취소</Button> : null}
                {canManage && activeQueue.length ? <PlayerSwapDetails court={court} activeQueue={activeQueue} displayName={displayName} saving={saving} onReplace={replaceCourtPlayer} /> : null}
                </div>
              </div>
            ) : (
              <div className="mt-3 rounded-2xl bg-baeruri-background px-4 py-3 text-sm text-baeruri-muted">비어 있음</div>
            )}
          </CardContent>
        </Card>
  );
}

function PlayerSwapDetails({ court, activeQueue, displayName, saving, onReplace }) {
  const players = [...court.a, ...court.b];
  return (
    <details className="mt-3 rounded-2xl border border-baeruri-border bg-white">
      <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-3 px-3 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">선수 교체 <span className="text-baeruri-muted">대기 선수 선택</span></summary>
      <div className="space-y-2 border-t border-baeruri-border p-3">
        {players.map((player, index) => <label key={`${court.name}-${player}-${index}`} className="grid grid-cols-[72px_minmax(0,1fr)] items-center gap-2"><span className="truncate text-xs font-semibold text-baeruri-secondary">{displayName(player)}</span><select aria-label={`${displayName(player)} 교체 선수`} value={player} disabled={saving} onChange={(event) => onReplace(court.name, player, event.target.value)} className="min-h-12 min-w-0 rounded-xl border border-baeruri-border bg-white px-3 text-xs outline-none focus:border-baeruri-pink"><option value={player}>유지</option>{activeQueue.map((name) => <option key={name} value={name}>{displayName(name)}</option>)}</select></label>)}
      </div>
    </details>
  );
}

function TeamNames({ team, displayName, displayTeam }) {
  if (typeof displayName !== "function") return <b className="mt-1 block break-keep">{displayTeam(team)}</b>;
  return (
    <b className="mt-1 flex flex-wrap gap-x-1">
      {(team || []).map((player, index) => (
        <React.Fragment key={String(player)}><span className="whitespace-nowrap">{displayName(player)}</span>{index < team.length - 1 ? <span aria-hidden="true">+</span> : null}</React.Fragment>
      ))}
    </b>
  );
}
