import React from "react";
import { Card, CardContent } from "../../ui/Card";
import { Button } from "../../ui/Button";
import { Badge } from "../../ui/Badge";
import { EmptyState } from "../../ui/EmptyState";

export function QueuePanel({ queue, paused, setPaused, setQueue, removeQueue, addQueue, manualName, setManualName, manualLevel, setManualLevel, manualGender, setManualGender, displayName, getGender, getScore, getWaitMinutes }) {
  return (
    <Card className="min-w-0 rounded-[24px] border-baeruri-border">
      <CardContent className="p-4 sm:p-6">
        <p className="text-sm font-bold text-baeruri-pink">대기열</p>
        <h3 className="font-baeruri-display mb-4 text-[22px]">현재 대기/휴식 인원</h3>
        <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto]">
          <input value={manualName} onChange={(e) => setManualName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") addQueue(); }} className="col-span-2 min-h-12 min-w-0 rounded-2xl border border-baeruri-border px-4 text-sm outline-none sm:col-span-1" placeholder="회원 닉네임 또는 게스트명" />
          <select value={manualLevel} onChange={(e) => setManualLevel(e.target.value)} className="min-h-12 rounded-2xl border border-baeruri-border bg-white px-3 text-sm"><option>S</option><option>A</option><option>B</option><option>C</option><option>D</option><option>E</option></select>
          <select value={manualGender} onChange={(e) => setManualGender(e.target.value)} className="min-h-12 rounded-2xl border border-baeruri-border bg-white px-3 text-sm"><option value="">성별</option><option>남</option><option>여</option></select>
          <Button onClick={addQueue} className="col-span-2 rounded-2xl bg-baeruri-pink text-white sm:col-span-1">추가</Button>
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
                <div key={`${name}-${idx}`} className={`w-56 flex-shrink-0 rounded-2xl border p-3 ${isPaused ? "bg-baeruri-background opacity-60" : "bg-white"}`}>
                  <div className="flex flex-wrap items-center gap-1">
                    <b className="text-xs">{displayName(name)}</b>
                    {getGender(name) && getGender(name) !== "게스트" ? <Badge>{getGender(name)}</Badge> : null}
                    {!isPaused && getWaitMinutes(name) >= 10 ? <Badge tone="amber">우선</Badge> : null}
                  </div>
                  <p className="mt-1 text-xs leading-5 text-baeruri-muted">점수 {getScore(name)} · {getWaitMinutes(name)}분{isPaused ? " · 휴식" : ""}</p>
                  <div className="mt-2 grid grid-cols-3 gap-1">
                    <button onClick={() => setPaused((prev) => prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name])} className="min-h-12 rounded-xl border border-baeruri-border bg-white px-2 text-xs font-semibold text-baeruri-secondary hover:bg-baeruri-background">{isPaused ? "복귀" : "휴식"}</button>
                    <button onClick={() => setQueue((prev) => [name, ...prev.filter((x) => x !== name)])} className="min-h-12 rounded-xl border border-baeruri-border bg-white px-2 text-xs font-semibold text-baeruri-secondary hover:bg-baeruri-background">우선</button>
                    <button onClick={() => removeQueue(name)} className="min-h-12 rounded-xl border border-baeruri-border bg-white px-2 text-xs font-semibold text-baeruri-secondary hover:bg-baeruri-background">제외</button>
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
