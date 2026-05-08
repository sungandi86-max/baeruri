import React from "react";
import { Card, CardContent } from "../../ui/Card";
import { Button } from "../../ui/Button";
import { Badge } from "../../ui/Badge";

export function CourtBoard({ activeCourts, formatElapsed, displayTeam, endGame }) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {activeCourts.map((court) => (
        <Card key={court.name} className={`rounded-3xl shadow-sm ${court.status === "경기중" ? "border-emerald-200 bg-emerald-50/40" : "border-slate-100 bg-white"}`}>
          <CardContent className="p-4 md:p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-black">{court.name}</h3>
              <Badge tone={court.status === "경기중" ? "green" : "slate"}>{court.status}</Badge>
            </div>
            <p className={`mt-3 font-black ${court.status === "경기중" ? "text-4xl text-emerald-700" : "text-sm text-slate-500"}`}>{formatElapsed(court.startedAt)}</p>
            {court.status === "경기중" ? (
              <div className="mt-4 rounded-2xl bg-white p-4 text-center text-sm leading-7 shadow-sm">
                <div className="grid gap-3 md:grid-cols-[1fr_auto_1fr] md:items-center">
                  <div className="rounded-2xl bg-slate-50 p-3"><p className="text-xs font-bold text-slate-400">A팀</p><b>{displayTeam(court.a)}</b></div>
                  <span className="text-xs font-black text-slate-400">VS</span>
                  <div className="rounded-2xl bg-slate-50 p-3"><p className="text-xs font-bold text-slate-400">B팀</p><b>{displayTeam(court.b)}</b></div>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2">
                  <Button onClick={() => endGame(court.name, "A팀 승")} variant="outline" className="w-full min-h-[52px] rounded-full text-base">A팀 승</Button>
                  <Button onClick={() => endGame(court.name, "B팀 승")} variant="outline" className="w-full min-h-[52px] rounded-full text-base">B팀 승</Button>
                  <Button onClick={() => endGame(court.name, "무기록")} variant="outline" className="w-full min-h-[52px] rounded-full text-base">종료</Button>
                </div>
              </div>
            ) : (
              <div className="mt-4 rounded-2xl bg-slate-50 p-4 text-sm text-slate-400">대기 중</div>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
