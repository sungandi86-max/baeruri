import React from "react";
import { Card, CardContent } from "../../ui/Card";
import { Button } from "../../ui/Button";
import { Badge } from "../../ui/Badge";
import { EmptyState } from "../../ui/EmptyState";

export function QueuePanel({ members, queue, paused, togglePaused, moveQueue, removeQueue, addQueue, manualName, setManualName, displayName, getGender, getScore, getWaitMinutes, disabled = false }) {
  return (
    <Card className="min-w-0 rounded-[24px] border-baeruri-border">
      <CardContent className="p-4 sm:p-6">
        <p className="text-sm font-bold text-baeruri-pink">대기열</p>
        <h3 className="font-baeruri-display mb-4 text-[22px]">현재 대기/휴식 인원</h3>
        <div className="mb-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
          <select value={manualName} onChange={(event) => setManualName(event.target.value)} className="min-h-12 min-w-0 rounded-2xl border border-baeruri-border bg-white px-4 text-sm outline-none focus:border-baeruri-pink focus:ring-2 focus:ring-baeruri-pink-soft"><option value="">가입 승인된 실명 회원 선택</option>{members.filter((member) => member.status !== "탈퇴" && String(member.name || "").trim()).map((member) => <option key={member.id} value={member.id}>{member.name}{member.nick ? ` (${member.nick})` : ""} · {member.level || "급수 미입력"}</option>)}</select>
          <Button onClick={addQueue} disabled={disabled || !manualName} className="rounded-2xl bg-baeruri-pink text-white">{disabled ? "연결 확인 중" : "현장 추가"}</Button>
        </div>
        {queue.length === 0 ? (
          <EmptyState title="대기열이 비어 있습니다" desc="현장 출석 동기화 또는 실명 회원 추가를 해주세요." />
        ) : (
          <div
            className="flex gap-2 overflow-x-auto pb-1 [&::-webkit-scrollbar]:hidden"
            style={{ scrollbarWidth: "none" }}
          >
            {queue.map((name, idx) => {
              const isPaused = paused.includes(name);
              return (
                <div key={`${name}-${idx}`} className={`w-56 flex-shrink-0 rounded-2xl border border-baeruri-border p-3 ${isPaused ? "bg-baeruri-background opacity-60" : "bg-white"}`}>
                  <div className="flex flex-wrap items-center gap-1">
                    <b className="text-xs">{displayName(name)}</b>
                    {getGender(name) && getGender(name) !== "게스트" ? <Badge>{getGender(name)}</Badge> : null}
                    {!isPaused && getWaitMinutes(name) >= 10 ? <Badge tone="amber">우선</Badge> : null}
                  </div>
                  <p className="mt-1 text-xs leading-5 text-baeruri-muted">점수 {getScore(name)} · {getWaitMinutes(name)}분{isPaused ? " · 휴식" : ""}</p>
                  <div className="mt-2 grid grid-cols-2 gap-1">
                    <button onClick={() => togglePaused(name)} disabled={disabled} className="min-h-12 rounded-xl border border-baeruri-border bg-white px-2 text-xs font-semibold text-baeruri-secondary outline-none hover:bg-baeruri-background focus-visible:ring-2 focus-visible:ring-baeruri-pink disabled:opacity-40">{isPaused ? "복귀" : "휴식"}</button>
                    <button onClick={() => moveQueue(name, -1)} disabled={disabled || idx === 0} className="min-h-12 rounded-xl border border-baeruri-border bg-white px-2 text-xs font-semibold text-baeruri-secondary outline-none hover:bg-baeruri-background focus-visible:ring-2 focus-visible:ring-baeruri-pink disabled:opacity-40">앞으로</button>
                    <button onClick={() => moveQueue(name, 1)} disabled={disabled || idx === queue.length - 1} className="min-h-12 rounded-xl border border-baeruri-border bg-white px-2 text-xs font-semibold text-baeruri-secondary outline-none hover:bg-baeruri-background focus-visible:ring-2 focus-visible:ring-baeruri-pink disabled:opacity-40">뒤로</button>
                    <button onClick={() => removeQueue(name)} disabled={disabled} className="min-h-12 rounded-xl border border-baeruri-border bg-white px-2 text-xs font-semibold text-baeruri-secondary outline-none hover:bg-baeruri-background focus-visible:ring-2 focus-visible:ring-baeruri-pink disabled:opacity-40">제외</button>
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
