import React from "react";
import { Card, CardContent } from "../../ui/Card";
import { Button } from "../../ui/Button";
import { Badge } from "../../ui/Badge";
import { EmptyState } from "../../ui/EmptyState";

const queueStatusOptions = [
  { value: "playing", label: "진행" },
  { value: "resting", label: "휴식" },
  { value: "cancelled", label: "취소" },
];

export function QueuePanel({ members, queue, paused, togglePaused, moveQueue, removeQueue, addQueue, manualName, setManualName, displayName, getLevel, getAgeGroup, getGender, getScore, getWaitMinutes, getPlayerGameCount, disabled = false }) {
  const changeQueueStatus = (name, isPaused, status) => {
    if (status === "cancelled") {
      removeQueue(name);
      return;
    }
    const shouldPause = status === "resting";
    if (shouldPause !== isPaused) togglePaused(name);
  };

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
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1">
                        <b className="truncate text-xs">{displayName(name)}{getAgeGroup?.(name) || getLevel?.(name) ? ` ${String(getAgeGroup?.(name) || "").replace("대", "")}${getLevel?.(name) || ""}` : ""}</b>
                        {getGender(name) && getGender(name) !== "게스트" ? <Badge>{getGender(name)}</Badge> : null}
                        {!isPaused && getWaitMinutes(name) >= 10 ? <Badge tone="amber">우선</Badge> : null}
                      </div>
                      <p className="mt-1 text-xs leading-5 text-baeruri-muted">대기 {getWaitMinutes(name)}분 · {getPlayerGameCount?.(name) ?? 0}게임 · 점수 {getScore(name)}</p>
                    </div>
                    <label className="shrink-0">
                      <span className="sr-only">{displayName(name)} 대기열 상태</span>
                      <select
                        value={isPaused ? "resting" : "playing"}
                        onChange={(event) => changeQueueStatus(name, isPaused, event.target.value)}
                        disabled={disabled}
                        className="min-h-12 rounded-xl border border-baeruri-border bg-white px-2 text-xs font-semibold text-baeruri-text outline-none focus:border-baeruri-pink focus:ring-2 focus:ring-baeruri-pink-soft disabled:opacity-40"
                      >
                        {queueStatusOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                      </select>
                    </label>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-1">
                    <button type="button" onClick={() => moveQueue(name, -1)} disabled={disabled || idx === 0} className="min-h-12 rounded-xl border border-baeruri-border bg-white px-2 text-xs font-semibold text-baeruri-secondary outline-none hover:bg-baeruri-background focus-visible:ring-2 focus-visible:ring-baeruri-pink disabled:opacity-40">앞으로</button>
                    <button type="button" onClick={() => moveQueue(name, 1)} disabled={disabled || idx === queue.length - 1} className="min-h-12 rounded-xl border border-baeruri-border bg-white px-2 text-xs font-semibold text-baeruri-secondary outline-none hover:bg-baeruri-background focus-visible:ring-2 focus-visible:ring-baeruri-pink disabled:opacity-40">뒤로</button>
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
