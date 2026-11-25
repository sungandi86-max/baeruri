import React, { useEffect, useRef, useState } from "react";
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
  // Figma: press the handle for 2 seconds, then drag the waiting row.
  // Keeping this on a dedicated handle prevents accidental reorder while tapping controls.
  const hold = useRef(null);
  const [drag, setDrag] = useState(null);
  const [moving, setMoving] = useState(false);
  const movingRef = useRef(false);
  const cancelHold = () => {
    if (hold.current?.timer) window.clearTimeout(hold.current.timer);
    hold.current = null;
    setDrag(null);
  };
  useEffect(() => () => {
    if (hold.current?.timer) window.clearTimeout(hold.current.timer);
  }, []);
  const beginHold = (event, name, index) => {
    if (disabled || movingRef.current || (event.pointerType === "mouse" && event.button !== 0)) return;
    cancelHold();
    const handle = event.currentTarget;
    try { handle.setPointerCapture(event.pointerId); } catch { /* Capture may be unavailable. */ }
    const entry = { name, index, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, targetIndex: index, activated: false, timer: null };
    entry.timer = window.setTimeout(() => {
      if (hold.current !== entry) return;
      entry.activated = true;
      setDrag({ name, targetIndex: index });
    }, 2000);
    hold.current = entry;
  };
  const moveHold = (event) => {
    const entry = hold.current;
    if (!entry || event.pointerId !== entry.pointerId) return;
    if (!entry.activated) {
      if (Math.hypot(event.clientX - entry.startX, event.clientY - entry.startY) > 12) cancelHold();
      return;
    }
    const row = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-queue-index]");
    if (!row) return;
    const targetIndex = Number(row.getAttribute("data-queue-index"));
    if (!Number.isInteger(targetIndex) || targetIndex < 0 || targetIndex >= queue.length) return;
    entry.targetIndex = targetIndex;
    setDrag({ name: entry.name, targetIndex });
  };
  const endHold = async (event) => {
    const entry = hold.current;
    if (!entry || event.pointerId !== entry.pointerId) return;
    const from = queue.indexOf(entry.name);
    const to = entry.activated ? entry.targetIndex : from;
    cancelHold();
    if (disabled || movingRef.current || from < 0 || to < 0 || to === from) return;
    movingRef.current = true;
    setMoving(true);
    try { await moveQueue(entry.name, to - from); }
    finally {
      movingRef.current = false;
      setMoving(false);
    }
  };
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
        <h3 className="font-baeruri-display mb-1 text-[22px]">현재 대기/휴식 인원</h3>
        <p className="mb-4 text-xs leading-5 text-baeruri-secondary">≡ 손잡이를 2초 길게 누른 뒤 위아래로 끌어 순서를 바꿀 수 있어요.</p>
        <div className="mb-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
          <select value={manualName} onChange={(event) => setManualName(event.target.value)} className="min-h-12 min-w-0 rounded-2xl border border-baeruri-border bg-white px-4 text-sm outline-none focus:border-baeruri-pink focus:ring-2 focus:ring-baeruri-pink-soft"><option value="">가입 승인된 실명 회원 선택</option>{members.filter((member) => member.status !== "탈퇴" && String(member.name || "").trim()).map((member) => <option key={member.id} value={member.id}>{member.name}{member.nick ? ` (${member.nick})` : ""} · {member.level || "급수 미입력"}</option>)}</select>
          <Button onClick={addQueue} disabled={disabled || !manualName} className="rounded-2xl bg-baeruri-pink text-white">{disabled ? "연결 확인 중" : "현장 추가"}</Button>
        </div>
        {queue.length === 0 ? (
          <EmptyState title="대기열이 비어 있습니다" desc="현장 출석 동기화 또는 실명 회원 추가를 해주세요." />
        ) : (
          <div className="divide-y divide-baeruri-border rounded-2xl border border-baeruri-border bg-white">
            {queue.map((name, idx) => {
              const isPaused = paused.includes(name);
              return (
                <div key={name} data-queue-index={idx} className={`flex min-w-0 flex-wrap items-center gap-2 px-3 py-2.5 transition-colors ${drag?.targetIndex === idx ? "bg-baeruri-pink-soft" : isPaused ? "bg-baeruri-background" : "bg-white"} ${drag?.name === name ? "ring-2 ring-inset ring-baeruri-pink" : ""}`}>
                  <button type="button" aria-label={`${displayName(name)} 순서 변경, 2초 길게 누른 후 드래그`} title="2초 길게 누른 후 드래그"
                    disabled={disabled || moving} onPointerDown={(event) => beginHold(event, name, idx)}
                    onPointerMove={moveHold} onPointerUp={(event) => void endHold(event)}
                    onPointerCancel={cancelHold} onLostPointerCapture={cancelHold}
                    className="flex h-11 w-8 shrink-0 select-none items-center justify-center rounded-xl border border-baeruri-border bg-white text-xl font-bold text-baeruri-secondary touch-none disabled:opacity-40"
                    style={{ WebkitUserSelect: "none", WebkitTouchCallout: "none" }}>≡</button>
                  <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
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
                        className="min-h-10 rounded-lg border border-baeruri-border bg-white px-2 text-xs font-semibold text-baeruri-text outline-none focus:border-baeruri-pink focus:ring-2 focus:ring-baeruri-pink-soft disabled:opacity-40"
                      >
                        {queueStatusOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                      </select>
                    </label>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button type="button" onClick={() => moveQueue(name, -1)} disabled={disabled || moving || idx === 0} className="min-h-10 rounded-lg border border-baeruri-border bg-white px-2 text-xs font-semibold text-baeruri-secondary outline-none hover:bg-baeruri-background focus-visible:ring-2 focus-visible:ring-baeruri-pink disabled:opacity-40">앞으로</button>
                    <button type="button" onClick={() => moveQueue(name, 1)} disabled={disabled || moving || idx === queue.length - 1} className="min-h-10 rounded-lg border border-baeruri-border bg-white px-2 text-xs font-semibold text-baeruri-secondary outline-none hover:bg-baeruri-background focus-visible:ring-2 focus-visible:ring-baeruri-pink disabled:opacity-40">뒤로</button>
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

