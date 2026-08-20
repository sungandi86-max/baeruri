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

export function OperatingSettings({ matchType, setMatchType, syncFromAttendance, showCriteria = false }) {
  return (
    <details className="rounded-[20px] border border-baeruri-border bg-white">
      <summary className="flex min-h-14 cursor-pointer items-center justify-between gap-3 px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">운영 설정 <span className="shrink-0 text-xs font-medium text-baeruri-muted">정모 시작 전</span></summary>
      <div className="space-y-3 border-t border-baeruri-border p-4">
        <select aria-label="정모 운영 종목" value={matchType} onChange={(event) => setMatchType(event.target.value)} className="min-h-12 w-full rounded-2xl border border-baeruri-border bg-white px-4 text-sm font-semibold outline-none focus:border-baeruri-pink"><option value="여복">여복</option><option value="혼복">혼복데이</option></select>
        <Button onClick={syncFromAttendance} variant="outline" className="w-full">출석자 동기화</Button>
        {showCriteria ? <div className="rounded-2xl bg-baeruri-background p-4 text-xs leading-6 text-baeruri-secondary">급수·게임 수·휴식 균형, 연속 경기와 반복 파트너·상대 최소화, 파트너 요청을 자동대진에 반영합니다.</div> : null}
      </div>
    </details>
  );
}
