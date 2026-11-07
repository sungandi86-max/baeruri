import React from "react";
import { Button } from "../../ui/Button";
import { DrawRecommend } from "./DrawRecommend";
import { QueuePanel } from "./QueuePanel";

export function QueueDetails({ activeQueue, paused, queuePanelProps }) {
  return (
    <details className="rounded-[20px] border border-baeruri-border bg-white">
      <summary className="flex min-h-14 cursor-pointer items-center justify-between gap-3 px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">대기 {activeQueue.length}명 · 휴식 {paused.length}명 <span className="shrink-0 text-xs text-baeruri-pink">대기자 보기</span></summary>
      <div className="border-t border-baeruri-border p-3"><QueuePanel {...queuePanelProps} /></div>
    </details>
  );
}

export function PartnerRequestDetails({ partnerRequests, drawRecommendProps }) {
  const practiceRequest = partnerRequests.find((request) => request.type === "tournament_practice");
  const progress = practiceRequest ? Math.min(Number(practiceRequest.completedGames) || 0, 3) : null;
  const summary = practiceRequest ? `대회 대비 ${progress}/3 · 요청 ${partnerRequests.length}건` : `파트너 요청 ${partnerRequests.length}건`;
  return (
    <details className="rounded-[20px] border border-baeruri-border bg-white">
      <summary className="flex min-h-14 cursor-pointer items-center justify-between gap-3 px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">{summary}<span className="shrink-0 text-xs text-baeruri-pink">펼쳐서 관리</span></summary>
      <div className="border-t border-baeruri-border p-3"><DrawRecommend {...drawRecommendProps} partnerOnly /></div>
    </details>
  );
}

export function ManualMatchDetails({ activeQueue, manualPlayers, setManualPlayers, startManualGame, displayName, getLevel, saving = false }) {
  const labels = ["A팀 선수 1", "A팀 선수 2", "B팀 선수 1", "B팀 선수 2"];
  return (
    <details className="rounded-[20px] border border-baeruri-border bg-white">
      <summary className="flex min-h-14 cursor-pointer items-center justify-between gap-3 px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">자유대진 <span className="shrink-0 text-xs text-baeruri-pink">선수 4명 선택</span></summary>
      <div className="space-y-3 border-t border-baeruri-border p-4">
        <p className="break-keep text-xs leading-5 text-baeruri-secondary">현재 대기 중인 선수 4명을 선택하면 비어 있는 첫 코트에서 바로 시작합니다.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {manualPlayers.map((player, index) => (
            <label key={labels[index]} className="block"><span className="mb-1 block text-xs font-semibold text-baeruri-secondary">{labels[index]}</span><select value={player} onChange={(event) => setManualPlayers((current) => current.map((value, playerIndex) => playerIndex === index ? event.target.value : value))} className="min-h-12 w-full rounded-2xl border border-baeruri-border bg-white px-3 text-sm outline-none focus:border-baeruri-pink"><option value="">선수 선택</option>{activeQueue.map((name) => <option key={name} value={name} disabled={manualPlayers.some((selected, playerIndex) => playerIndex !== index && selected === name)}>{displayName(name)}{getLevel?.(name) ? ` (${getLevel(name)})` : ""}</option>)}</select></label>
          ))}
        </div>
        <Button onClick={startManualGame} disabled={saving || activeQueue.length < 4} className="w-full">{saving ? "경기 저장 중" : "자유대진 시작"}</Button>
      </div>
    </details>
  );
}

export function OperatingSettings({ matchType, setMatchType, syncFromAttendance, disabled = false, showCriteria = false }) {
  return (
    <details className="rounded-[20px] border border-baeruri-border bg-white">
      <summary className="flex min-h-14 cursor-pointer items-center justify-between gap-3 px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">운영 설정 <span className="shrink-0 text-xs font-medium text-baeruri-muted">정모 시작 전</span></summary>
      <div className="space-y-3 border-t border-baeruri-border p-4">
        <select aria-label="정모 운영 종목" value={matchType} onChange={(event) => setMatchType(event.target.value)} className="min-h-12 w-full rounded-2xl border border-baeruri-border bg-white px-4 text-sm font-semibold outline-none focus:border-baeruri-pink"><option value="여복">여복</option><option value="혼복">혼복데이</option></select>
        <Button onClick={syncFromAttendance} disabled={disabled} variant="outline" className="w-full">{disabled ? "대기열 연결 확인 중" : "출석자 동기화"}</Button>
        {showCriteria ? <div className="rounded-2xl bg-baeruri-background p-4 text-xs leading-6 text-baeruri-secondary">급수·게임 수·휴식 균형, 연속 경기와 반복 파트너·상대 최소화, 파트너 요청을 자동대진에 반영합니다.</div> : null}
      </div>
    </details>
  );
}
