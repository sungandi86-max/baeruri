import React from "react";
import { Card, CardContent } from "../../ui/Card";
import { Button } from "../../ui/Button";
import { Badge } from "../../ui/Badge";

export function CourtBoard({ activeCourts, formatElapsed, displayName, displayTeam, endGame, canManage = true }) {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-3 lg:grid-cols-2 min-[1500px]:grid-cols-3">
      {activeCourts.map((court) => (
        <Card key={court.name} className={`rounded-[24px] ${court.status === "경기중" ? "border-baeruri-pink bg-baeruri-pink-soft" : "border-baeruri-border bg-white"}`}>
          <CardContent className="p-4 md:p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-bold">{court.name}</h3>
              <Badge tone={court.status === "경기중" ? "green" : "slate"}>{court.status}</Badge>
            </div>
            {court.status === "경기중" ? (
              <div className="mt-3">
                <p className="text-2xl font-bold tabular-nums text-baeruri-pink">{formatElapsed(court.startedAt)}</p>
                <div className="mt-3 rounded-2xl bg-white p-4 text-sm leading-7">
                <div className="space-y-2">
                  <div className="rounded-2xl bg-baeruri-background p-3"><p className="text-xs font-bold text-baeruri-muted">A팀</p><TeamNames team={court.a} displayName={displayName} displayTeam={displayTeam} /></div>
                  <p className="text-center text-xs font-bold text-baeruri-muted">VS</p>
                  <div className="rounded-2xl bg-baeruri-background p-3"><p className="text-xs font-bold text-baeruri-muted">B팀</p><TeamNames team={court.b} displayName={displayName} displayTeam={displayTeam} /></div>
                </div>
                {canManage ? <div className="mt-4 grid grid-cols-3 gap-2">
                  <Button onClick={() => endGame(court.name, "A팀 승")} variant="outline" className="w-full min-h-[52px] rounded-full text-sm whitespace-nowrap">A승</Button>
                  <Button onClick={() => endGame(court.name, "B팀 승")} variant="outline" className="w-full min-h-[52px] rounded-full text-sm whitespace-nowrap">B승</Button>
                  <Button onClick={() => endGame(court.name, "무기록")} variant="outline" className="w-full min-h-[52px] rounded-full text-sm whitespace-nowrap">종료</Button>
                </div> : null}
                </div>
              </div>
            ) : (
              <div className="mt-3 rounded-2xl bg-baeruri-background px-4 py-3 text-sm text-baeruri-muted">비어 있음</div>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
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
