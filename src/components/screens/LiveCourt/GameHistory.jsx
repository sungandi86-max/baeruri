import React from "react";
import { Card, CardContent } from "../../ui/Card";
import { Button } from "../../ui/Button";
import { Badge } from "../../ui/Badge";
import { EmptyState } from "../../ui/EmptyState";

export function GameHistory({ gameResults, deleteGameResult, displayTeam, source = "legacy", loading = false, errorMessage = "", onRetry = null }) {
  return (
    <Card className="rounded-[24px] border-baeruri-border">
      <CardContent className="p-6">
        <p className="text-sm font-bold text-baeruri-pink">경기 기록</p>
        <h3 className="font-baeruri-display mb-4 text-[22px]">최근 종료 경기</h3>
        {loading && source === "server" ? <p className="rounded-2xl bg-baeruri-background px-4 py-3 text-sm text-baeruri-secondary" role="status">경기 기록을 불러오고 있어요.</p> : null}
        {!loading && errorMessage && source === "server" ? (
          <div className="rounded-2xl bg-baeruri-yellow px-4 py-3 text-sm text-amber-900" role="alert">
            <p>{errorMessage}</p>
            {onRetry ? <Button onClick={onRetry} variant="outline" className="mt-3 min-h-12 rounded-full">다시 시도</Button> : null}
          </div>
        ) : null}
        {!loading && !errorMessage && gameResults.length === 0 ? (
          <EmptyState title="아직 종료된 경기가 없습니다" />
        ) : !loading && !errorMessage ? (
          <div className="space-y-2">
            {gameResults.slice(0, 8).map((game) => (
              <div key={game.id} className="rounded-2xl border border-baeruri-border p-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <b>{game.court}</b>
                    <Badge tone="blue">{game.winner}</Badge>
                    <span className="text-xs text-baeruri-muted">{game.endedAtLabel || game.endedAt}</span>
                  </div>
                  {source === "legacy" ? <Button onClick={() => deleteGameResult(game.id)} variant="outline" className="min-h-12 rounded-full">삭제</Button> : null}
                </div>
                <p className="mt-2 break-keep leading-6 text-slate-600">A팀 {displayTeam(game.a)} vs B팀 {displayTeam(game.b)}</p>
              </div>
            ))}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
