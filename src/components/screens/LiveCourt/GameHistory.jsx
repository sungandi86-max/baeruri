import React from "react";
import { Card, CardContent } from "../../ui/Card";
import { Button } from "../../ui/Button";
import { Badge } from "../../ui/Badge";
import { EmptyState } from "../../ui/EmptyState";

const RESULT_LABELS = Object.freeze({ team_a: "A팀 승", team_b: "B팀 승", no_record: "무기록" });

export function GameHistory({ gameResults, deleteGameResult, displayTeam, source = "legacy", loading = false, errorMessage = "", onRetry = null }) {
  const recentGames = sortRecentGames(gameResults).slice(0, 8);
  return <details className="rounded-[24px] border border-baeruri-border bg-white">
    <summary className="flex min-h-16 cursor-pointer items-center justify-between gap-3 px-5 py-4 font-semibold outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink sm:px-6">
      <span>경기 기록 · 최근 종료 경기</span>
      <span className="text-xs font-semibold text-baeruri-pink">펼쳐서 보기 ({recentGames.length}건)</span>
    </summary>
    <div className="border-t border-baeruri-border p-5 sm:p-6">
    {loading && source === "server" ? <p className="rounded-2xl bg-baeruri-background px-4 py-3 text-sm text-baeruri-secondary" role="status">경기 기록을 불러오고 있어요.</p> : null}
    {!loading && errorMessage && source === "server" ? <div className="rounded-2xl bg-baeruri-yellow px-4 py-3 text-sm text-amber-900" role="alert"><p>{errorMessage}</p>{onRetry ? <Button onClick={onRetry} variant="outline" className="mt-3 min-h-12 rounded-full">다시 시도</Button> : null}</div> : null}
    {!loading && !errorMessage && recentGames.length === 0 ? <EmptyState title="아직 종료된 경기가 없습니다" /> : !loading && !errorMessage ? <div className="space-y-3">{recentGames.map((game) => { const resultLabel = getResultLabel(game); return <article key={game.id} className="min-w-0 overflow-hidden rounded-2xl border border-baeruri-border bg-white p-4 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><b>{game.matchNumber ? `${game.matchNumber}경기` : "경기"}</b><span className="text-baeruri-muted">·</span><b>{game.court}</b><Badge tone={game.resultCode === "no_record" || !game.resultCode ? "slate" : "blue"}>{resultLabel}</Badge></div><p className="mt-1 text-xs text-baeruri-muted">{game.endedAtLabel || game.endedAt || "종료 시각 미기록"}</p></div>{source === "legacy" ? <Button onClick={() => deleteGameResult(game.id)} variant="outline" className="min-h-12 rounded-full">삭제</Button> : null}</div>
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)_28px_minmax(0,1fr)] items-stretch gap-2"><HistoryTeam label="A팀" players={game.aDisplay || game.a} displayTeam={displayTeam} /><div className="flex items-center justify-center text-xs font-bold text-baeruri-muted">VS</div><HistoryTeam label="B팀" players={game.bDisplay || game.b} displayTeam={displayTeam} /></div>
    </article>; })}</div> : null}
  </div></details>;
}

export function sortRecentGames(gameResults = []) { return [...gameResults].sort((left, right) => { const byFinishedAt = String(right?.endedAt || right?.finishedAt || "").localeCompare(String(left?.endedAt || left?.finishedAt || "")); return byFinishedAt || Number(right?.matchNumber || 0) - Number(left?.matchNumber || 0); }); }
function getResultLabel(game) { return game.resultLabel || game.winner || RESULT_LABELS[game.resultCode] || "결과 미기록"; }
function HistoryTeam({ label, players, displayTeam }) { if (!Array.isArray(players)) return <div className="min-w-0 rounded-2xl bg-baeruri-background p-3"><p className="text-xs font-bold text-baeruri-muted">{label}</p><p className="mt-2 break-keep font-semibold">{displayTeam?.(players) || "선수 정보 없음"}</p></div>; return <div className="min-w-0 rounded-2xl bg-baeruri-background p-3"><p className="text-xs font-bold text-baeruri-muted">{label}</p><div className="mt-2 space-y-1.5">{players.map((player, index) => <PlayerName key={`${String(player?.id || player)}-${index}`} player={player} />)}</div></div>; }
function PlayerName({ player }) { const name = typeof player === "object" ? player?.name || player?.member_name || "선수 정보 없음" : String(player || "선수 정보 없음"); const level = typeof player === "object" ? player?.level || player?.member_level || "" : ""; return <p className="min-w-0"><span className="block break-keep font-semibold [overflow-wrap:anywhere]">{name}</span>{level ? <span className="block text-[11px] font-medium text-baeruri-muted">{level}</span> : null}</p>; }

