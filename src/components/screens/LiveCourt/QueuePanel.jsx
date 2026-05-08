import React from "react";
import { Card, CardContent } from "../../ui/Card";
import { Button } from "../../ui/Button";
import { Badge } from "../../ui/Badge";
import { EmptyState } from "../../ui/EmptyState";

export function QueuePanel({ queue, paused, setPaused, setQueue, removeQueue, addQueue, manualName, setManualName, manualLevel, setManualLevel, manualGender, setManualGender, displayName, getGender, getScore, getWaitMinutes }) {
  return (
    <Card className="rounded-3xl border-slate-100 shadow-sm">
      <CardContent className="p-6">
        <p className="text-sm font-bold text-sky-700">대기열</p>
        <h3 className="mb-4 text-xl font-black">현재 대기/휴식 인원</h3>
        <div className="mb-4 flex gap-2">
          <input value={manualName} onChange={(e) => setManualName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") addQueue(); }} className="min-w-0 flex-1 rounded-2xl border border-slate-200 px-4 py-3 text-sm outline-none" placeholder="회원 닉네임 또는 게스트명" />
          <select value={manualLevel} onChange={(e) => setManualLevel(e.target.value)} className="rounded-2xl border border-slate-200 bg-white px-3 text-sm"><option>S</option><option>A</option><option>B</option><option>C</option><option>D</option><option>E</option></select>
          <select value={manualGender} onChange={(e) => setManualGender(e.target.value)} className="rounded-2xl border border-slate-200 bg-white px-3 text-sm"><option value="">성별</option><option>남</option><option>여</option></select>
          <Button onClick={addQueue} className="rounded-2xl bg-slate-950 text-white">추가</Button>
        </div>
        {queue.length === 0 ? (
          <EmptyState title="대기열이 비어 있습니다" desc="출석자 동기화 또는 현장 추가를 해주세요." />
        ) : (
          <div
            className="flex gap-2 overflow-x-auto pb-1 [&::-webkit-scrollbar]:hidden"
            style={{ scrollbarWidth: "none" }}
          >
            {queue.map((name, idx) => {
              const isPaused = paused.includes(name);
              return (
                <div key={`${name}-${idx}`} className={`flex-shrink-0 min-w-[136px] w-36 rounded-2xl border p-2 ${isPaused ? "bg-slate-50 opacity-60" : "bg-white"}`}>
                  <div className="flex flex-wrap items-center gap-1">
                    <b className="text-xs">{displayName(name)}</b>
                    {getGender(name) && getGender(name) !== "게스트" ? <Badge>{getGender(name)}</Badge> : null}
                    {!isPaused && getWaitMinutes(name) >= 10 ? <Badge tone="amber">우선</Badge> : null}
                  </div>
                  <p className="mt-1 text-[10px] leading-4 text-slate-400">점수 {getScore(name)} · {getWaitMinutes(name)}분{isPaused ? " · 휴식" : ""}</p>
                  <div className="mt-1.5 flex gap-1">
                    <button onClick={() => setPaused((prev) => prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name])} className="flex-shrink-0 min-h-[28px] rounded-full border border-slate-200 bg-white px-2 text-[10px] font-bold text-slate-700 hover:bg-slate-50">{isPaused ? "복귀" : "휴식"}</button>
                    <button onClick={() => setQueue((prev) => [name, ...prev.filter((x) => x !== name)])} className="flex-shrink-0 min-h-[28px] rounded-full border border-slate-200 bg-white px-2 text-[10px] font-bold text-slate-700 hover:bg-slate-50">우선</button>
                    <button onClick={() => removeQueue(name)} className="flex-shrink-0 min-h-[28px] rounded-full border border-slate-200 bg-white px-2 text-[10px] font-bold text-slate-700 hover:bg-slate-50">제외</button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
