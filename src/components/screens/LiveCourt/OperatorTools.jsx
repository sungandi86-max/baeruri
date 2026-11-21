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

export function ManualMatchDetails({ activeQueue, manualCandidates = activeQueue, currentCourtPlayers = [], manualPlayers, setManualPlayers, startManualGame, saveManualPlan, displayName, getLevel, getAgeGroup, getWaitMinutes, getPlayerGameCount, manualPairHistory = null, manualPairHistoryReady = false, saving = false, plans = [], plansLoading = false, plansError = "", planMessage = "", onStartPlan, onCancelPlan, onUpdatePlan, onMovePlan, activeCourts = [], serverMode = false }) {
  const labels = ["A팀 선수 1", "A팀 선수 2", "B팀 선수 1", "B팀 선수 2"];
  const openCourts = activeCourts.filter((court) => court.status !== "경기중");
  const [selectedCourt, setSelectedCourt] = React.useState({});
  const [editingPlan, setEditingPlan] = React.useState(null);
  const [editingPlayers, setEditingPlayers] = React.useState([]);
  const [editingMessage, setEditingMessage] = React.useState("");
  return (
    <details className="rounded-[20px] border border-baeruri-border bg-white" open={undefined}>
      <summary className="flex min-h-14 cursor-pointer items-center justify-between gap-3 px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">자유대진 <span className="shrink-0 text-xs text-baeruri-pink">예정 경기 저장·시작</span></summary>
      <div className="space-y-3 border-t border-baeruri-border p-4">
        <p className="break-keep text-xs leading-5 text-baeruri-secondary">경기 중인 선수도 다음 경기에 미리 편성할 수 있어요. 같은 선수를 여러 예정 경기에 등록할 수 있지만, 실제 시작 시 선수 4명의 경기 중 여부·출석 상태를 확인해요.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {manualPlayers.map((player, index) => (
            <label key={labels[index]} className="block"><span className="mb-1 block text-xs font-semibold text-baeruri-secondary">{labels[index]}</span><select value={player} onChange={(event) => setManualPlayers((current) => current.map((value, playerIndex) => playerIndex === index ? event.target.value : value))} className="min-h-12 w-full rounded-2xl border border-baeruri-border bg-white px-3 text-sm outline-none focus:border-baeruri-pink"><option value="">선수 선택</option>{manualCandidates.map((name) => <option key={name} value={name} disabled={manualPlayers.some((selected, playerIndex) => playerIndex !== index && selected === name)}>{displayName(name)}{getLevel?.(name) || getAgeGroup?.(name) ? ` ${String(getAgeGroup?.(name) || "").replace("대", "")}${getLevel?.(name) || ""}` : ""}{getPlayerGameCount ? ` · ${getPlayerGameCount(name)}게임` : ""}{currentCourtPlayers.includes(name) ? " · 경기중" : activeQueue.includes(name) ? ` · 대기 ${getWaitMinutes?.(name) ?? 0}분` : " · 대기 확인 필요"}</option>)}</select></label>
          ))}
        </div>
        {serverMode ? <div className="space-y-2 rounded-2xl border border-baeruri-border bg-baeruri-background p-3" aria-live="polite">
          <p className="text-xs font-bold text-baeruri-secondary">오늘 함께 뛴 경기 수 · 이번 정모 기준</p>
          {!manualPairHistoryReady ? <p className="text-xs text-baeruri-muted">경기 기록 확인 중…</p> : <>
            <p className="text-sm">A팀 {manualPlayers[0] && manualPlayers[1] ? <strong>{manualPairHistory?.teamA ?? 0}경기</strong> : "두 명 선택 후 표시"}</p>
            <p className="text-sm">B팀 {manualPlayers[2] && manualPlayers[3] ? <strong>{manualPairHistory?.teamB ?? 0}경기</strong> : "두 명 선택 후 표시"}</p>
            {manualPairHistory?.complete ? <p className="text-sm">같은 네 명의 경기 <strong>{manualPairHistory?.quartetCount ?? 0}경기</strong></p> : null}
            {manualPairHistory?.warnings?.length ? <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
              <b>중복 대진</b>{manualPairHistory.warnings.map((warning, index) => <p key={index} className="mt-1">{warning}</p>)}
            </div> : null}
          </>}
        </div> : null}
        {serverMode ? (
          <Button onClick={saveManualPlan} disabled={saving || !manualPairHistoryReady || manualCandidates.length < 4} className="w-full">{saving ? "저장 중" : "예정 경기 저장"}</Button>
        ) : (
          <Button onClick={startManualGame} disabled={saving || activeQueue.length < 4} className="w-full">{saving ? "경기 저장 중" : "자유대진 시작"}</Button>
        )}
        {planMessage ? <p role="status" className="break-keep text-xs text-baeruri-secondary">{planMessage}</p> : null}
        {serverMode ? <section className="space-y-3 border-t border-baeruri-border pt-3" aria-label="예정 자유대진 목록">
          <h3 className="font-semibold">예정 경기 {plans.length}건</h3>
          {plansLoading ? <p className="text-xs text-baeruri-muted">목록 확인 중…</p> : null}
          {plansError ? <p role="alert" className="text-xs text-rose-700">{plansError}</p> : null}
          {!plans.length && !plansLoading ? <p className="text-xs text-baeruri-muted">저장된 예정 경기가 없어요.</p> : null}
          {plans.map((plan, index) => {
            const firstOpenCourt = openCourts[0]?.name || "";
            const courtName = selectedCourt[plan.id] || firstOpenCourt;
            const selectedIsOpen = openCourts.some((court) => court.name === courtName);
            const stillPlaying = plan.players.some((id) => currentCourtPlayers.includes(id));
            const courtNumber = Number.parseInt(courtName, 10);
            return <div key={plan.id} className="rounded-2xl border border-baeruri-border bg-baeruri-background p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <b className="text-sm">예정 경기 {index + 1}</b>
                <div className="flex items-center gap-1">
                  <button type="button" disabled={saving || index === 0} onClick={() => onMovePlan?.(plan.id, -1)} aria-label={`예정 경기 ${index + 1} 순서 앞으로`} className="min-h-10 rounded-lg border border-baeruri-border bg-white px-3 text-xs font-bold disabled:opacity-40">↑ 앞으로</button>
                  <button type="button" disabled={saving || index === plans.length - 1} onClick={() => onMovePlan?.(plan.id, 1)} aria-label={`예정 경기 ${index + 1} 순서 뒤로`} className="min-h-10 rounded-lg border border-baeruri-border bg-white px-3 text-xs font-bold disabled:opacity-40">↓ 뒤로</button>
                </div>
              </div>
              <p className="mt-1 text-xs text-baeruri-muted">{stillPlaying ? "경기 중인 선수 있음" : openCourts.length ? "시작 가능" : "코트 사용 중"}</p>
              <p className="mt-2 break-keep text-xs font-semibold leading-5">{plan.players.slice(0, 2).map((id) => `${displayName(id)}${getLevel?.(id) || getAgeGroup?.(id) ? ` ${String(getAgeGroup?.(id) || "").replace("대", "")}${getLevel?.(id) || ""}` : ""}${currentCourtPlayers.includes(id) ? " · 경기중" : ""}`).join(" + ")} vs {plan.players.slice(2).map((id) => `${displayName(id)}${getLevel?.(id) || getAgeGroup?.(id) ? ` ${String(getAgeGroup?.(id) || "").replace("대", "")}${getLevel?.(id) || ""}` : ""}${currentCourtPlayers.includes(id) ? " · 경기중" : ""}`).join(" + ")}</p>
              {editingPlan === plan.id ? <div className="mt-3 space-y-2 rounded-xl border border-baeruri-border bg-white p-3">
                <p className="text-xs font-bold">예정 경기 선수·팀 수정</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {labels.map((label, slot) => <label key={label} className="text-xs font-semibold">{label}
                    <select aria-label={`수정 ${label}`} value={editingPlayers[slot] || ""} disabled={saving}
                      onChange={(event) => setEditingPlayers((current) => current.map((id, index) => index === slot ? event.target.value : id))}
                      className="mt-1 min-h-12 w-full rounded-xl border border-baeruri-border bg-white px-2 text-sm">
                      <option value="">선수 선택</option>
                      {[...new Set([...manualCandidates, ...plan.players])].map((id) => <option key={id} value={id} disabled={editingPlayers.some((selected, index) => index !== slot && selected === id)}>{displayName(id)}</option>)}
                    </select>
                  </label>)}
                </div>
                {editingMessage ? <p role="alert" className="text-xs text-rose-700">{editingMessage}</p> : null}
                <div className="flex gap-2">
                  <Button disabled={saving || editingPlayers.length !== 4 || editingPlayers.some((id) => !id) || new Set(editingPlayers).size !== 4} onClick={async () => {
                    const result = await onUpdatePlan?.(plan.id, editingPlayers);
                    if (result?.ok) { setEditingPlan(null); setEditingMessage(""); }
                    else setEditingMessage(result?.message || "수정에 실패했어요.");
                  }}>수정 저장</Button>
                  <Button variant="outline" disabled={saving} onClick={() => { setEditingPlan(null); setEditingMessage(""); }}>닫기</Button>
                </div>
              </div> : null}
              <div className="mt-3 flex flex-wrap gap-2">
                <select aria-label={`예정 경기 ${index + 1} 시작 코트`} value={selectedIsOpen ? courtName : ""} disabled={saving || !openCourts.length} onChange={(event) => setSelectedCourt((old) => ({ ...old, [plan.id]: event.target.value }))} className="min-h-12 min-w-0 flex-1 rounded-xl border border-baeruri-border bg-white px-2 text-xs"><option value="">코트 선택</option>{openCourts.map((court) => <option key={court.name} value={court.name}>{court.name}</option>)}</select>
                <Button disabled={saving || !selectedIsOpen || !Number.isInteger(courtNumber)} onClick={() => onStartPlan?.(plan.id, courtNumber)}>{stillPlaying ? "경기 시작 · 선수 확인" : "경기 시작"}</Button>
                <Button variant="outline" disabled={saving} onClick={() => { setEditingPlan(plan.id); setEditingPlayers([...plan.players]); setEditingMessage(""); }}>대진 수정</Button>
                <Button variant="outline" disabled={saving} onClick={() => onCancelPlan?.(plan.id)}>예약 취소</Button>
              </div>
            </div>;
          })}
        </section> : null}
      </div>
    </details>
  );
}

export function OperatingSettings({ matchType, setMatchType, disabled = false, showCriteria = false }) {
  return (
    <details className="rounded-[20px] border border-baeruri-border bg-white">
      <summary className="flex min-h-14 cursor-pointer items-center justify-between gap-3 px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">운영 설정 <span className="shrink-0 text-xs font-medium text-baeruri-muted">정모 시작 전</span></summary>
      <div className="space-y-3 border-t border-baeruri-border p-4">
        <select aria-label="정모 운영 종목" value={matchType} onChange={(event) => setMatchType(event.target.value)} className="min-h-12 w-full rounded-2xl border border-baeruri-border bg-white px-4 text-sm font-semibold outline-none focus:border-baeruri-pink"><option value="여복">여복</option><option value="혼복">혼복데이</option></select>
        {showCriteria ? <div className="rounded-2xl bg-baeruri-background p-4 text-xs leading-6 text-baeruri-secondary">급수·게임 수·휴식 균형, 연속 경기와 반복 파트너·상대 최소화, 파트너 요청을 자동대진에 반영합니다.</div> : null}
      </div>
    </details>
  );
}
