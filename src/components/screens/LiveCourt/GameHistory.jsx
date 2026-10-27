import React from "react";
import { Card, CardContent } from "../../ui/Card";
import { Button } from "../../ui/Button";
import { Badge } from "../../ui/Badge";
import { EmptyState } from "../../ui/EmptyState";

export function GameHistory({ gameResults, deleteGameResult, displayTeam }) {
  return (
    <Card className="rounded-[24px] border-baeruri-border">
      <CardContent className="p-6">
        <p className="text-sm font-bold text-baeruri-pink">경기 기록</p>
        <h3 className="font-baeruri-display mb-4 text-[22px]">최근 종료 경기</h3>
        {gameResults.length === 0 ? (
          <EmptyState title="아직 종료된 경기가 없습니다" />
        ) : (
          <div className="space-y-2">
            {gameResults.slice(0, 8).map((game) => (
              <div key={game.id} className="rounded-2xl border border-baeruri-border p-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <b>{game.court}</b>
                    <Badge tone="blue">{game.winner}</Badge>
                    <span className="text-xs text-baeruri-muted">{game.endedAt}</span>
                  </div>
                  <Button onClick={() => deleteGameResult(game.id)} variant="outline" className="rounded-full">삭제</Button>
                </div>
                <p className="mt-2 break-keep leading-6 text-slate-600">A팀 {displayTeam(game.a)} vs B팀 {displayTeam(game.b)}</p>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
