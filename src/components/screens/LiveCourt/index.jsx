import React, { useEffect, useId, useState } from "react";
import { canReduceCourtCount } from "../../../hooks/court/courtModel";
import { useCourt } from "../../../hooks/useCourt";
import { useCourtMatchHistory } from "../../../hooks/useCourtMatchHistory";
import { getManualPairHistory } from "../../../utils/manualPairHistory";
import { useCourtManualPlans } from "../../../hooks/useCourtManualPlans";
import { useToast } from "../../../hooks/useToast";
import { getMeetingMutationErrorMessage } from "../../../services/meetings";
import { buildServerCourtMatchReadModels, selectCompletedCourtMatchHistory } from "../../../services/courtMatchHistoryModel";
import { DrawRecommend } from "./DrawRecommend";
import { QueuePanel } from "./QueuePanel";
import { CourtBoard } from "./CourtBoard";
import { CourtConnectionStatus } from "./CourtConnectionStatus";
import { CourtCountControl } from "./CourtCountControl";
import { GameHistory } from "./GameHistory";
import { ParticipationPanel, ParticipationSummary } from '../../ui/ParticipationPanel';
import { OperatorCourtSummary } from "./OperatorCourtSummary";
import { OperatorMeetingSelector } from "../../ui/OperatorMeetingSelector";
import { MemberGameStatus } from "./MemberGameStatus";
import { ManualMatchDetails, OperatingSettings, PartnerRequestDetails, QueueDetails } from "./OperatorTools";

export function LiveCourt({ members, events, votes, attendance, embedded = false, canManage = true, canMutate = canManage, viewerMemberId = null, currentMember = null, onNavigate = null, onUpdateCourtCount = null, eventId = "", onEventChange = null, courtMatchId = null }) {
  const showToast = useToast();
  const [operationMode, setOperationMode] = useState(() => {
    try { return window.sessionStorage.getItem("baeruri-field-operation-mode") === "manual" ? "manual" : "auto"; }
    catch { return "auto"; }
  });
  const selectOperationMode = (mode) => {
    setOperationMode(mode);
    try { window.sessionStorage.setItem("baeruri-field-operation-mode", mode); } catch { /* Storage optional. */ }
  };
  const isAutoMode = operationMode === "auto";
  const modeSwitcher = (
    <div className="grid grid-cols-2 gap-2 rounded-2xl border border-baeruri-border bg-white p-1.5" role="group" aria-label="게임 운영 모드">
      <button type="button" onClick={() => selectOperationMode("auto")} aria-pressed={isAutoMode}
        className={`min-h-12 rounded-xl px-3 text-sm font-bold transition-colors ${isAutoMode ? "bg-baeruri-pink text-white" : "bg-white text-baeruri-secondary"}`}>자동모드</button>
      <button type="button" onClick={() => selectOperationMode("manual")} aria-pressed={!isAutoMode}
        className={`min-h-12 rounded-xl px-3 text-sm font-bold transition-colors ${!isAutoMode ? "bg-baeruri-pink text-white" : "bg-white text-baeruri-secondary"}`}>수동모드</button>
    </div>
  );
  const [fieldSection, setFieldSection] = useState("courts");
  const [showMemberPreview, setShowMemberPreview] = useState(false);
  const [courtCountSaving, setCourtCountSaving] = useState(false);
  const [courtCountError, setCourtCountError] = useState("");
  const court = useCourt({ members, events, votes, attendance, currentMember, canManage: canMutate, eventId, onEventChange });
  const {
    selectedEventId, setSelectedEventId,
    matchType, setMatchType,
    queue,
    activeQueue,
    paused, togglePaused,
    activeCourts,
    currentCourtPlayers,
    next,
    nextHasUnknownGuestGender,
    gameResults,
    partnerRequests,
    partnerA, setPartnerA,
    partnerB, setPartnerB,
    partnerRequestType, setPartnerRequestType,
    manualPlayers, setManualPlayers,
    selectedEvent,
    manualQueueMembers,
    manualName, setManualName,
    displayName,
    displayTeam,
    getLevel,
    getAgeGroup,
    getGender,
    getScore,
    getWaitMinutes,
    teamScore,
    formatElapsed,
    syncFromAttendance,
    addQueue,
    moveQueue,
    startGame,
    startManualGame,
    endGame,
    cancelGame,
    replaceCourtPlayer,
    removeQueue,
    deleteGameResult,
    addPartnerRequest,
    removePartnerRequest,
    supabaseMode,
    courtLoading,
    courtSaving,
    courtErrorMessage,
    retryCourtConnection,
    realtimeStatus,
    hasCourtMatches,
    queueWritable,
  } = court;
  const manualPlanDirectory = useCourtManualPlans({ meetingId: selectedEvent?.id || null, enabled: supabaseMode && Boolean(selectedEvent?.id) });
  const [manualPlanMessage, setManualPlanMessage] = useState("");
  const saveManualPlan = async () => {
    setManualPlanMessage("");
    const players = manualPlayers.filter(Boolean);
    if (!queueWritable || players.length !== 4 || new Set(players).size !== 4) {
      setManualPlanMessage("현재 대기 중인 서로 다른 선수 4명을 선택해주세요.");
      return;
    }
    const history = getManualPairHistory(gameHistoryDirectory.matches, players);
    if (history.warnings.length && !window.confirm(`중복 대진\n${history.warnings.join("\n")}\n그래도 저장할까요?`)) return;
    const result = await manualPlanDirectory.create(players);
    setManualPlanMessage(result.message);
    if (result.ok) setManualPlayers(["", "", "", ""]);
  };
  const moveSavedPlan = async (planId, direction) => {
    const ids = manualPlanDirectory.rows.map((plan) => plan.id);
    const index = ids.indexOf(planId);
    const nextIndex = index + direction;
    if (index < 0 || nextIndex < 0 || nextIndex >= ids.length) return;
    [ids[index], ids[nextIndex]] = [ids[nextIndex], ids[index]];
    const result = await manualPlanDirectory.reorder(ids);
    setManualPlanMessage(result.message);
  };
  const updateSavedPlan = async (planId, players) => {
    const result = await manualPlanDirectory.update(planId, players);
    setManualPlanMessage(result.message);
    return result;
  };
  const startSavedPlan = async (planId, courtNumber) => {
    const plan = manualPlanDirectory.rows.find((entry) => entry.id === planId);
    if (!plan) return setManualPlanMessage("예정 경기를 다시 확인해주세요.");
    const history = getManualPairHistory(gameHistoryDirectory.matches, plan.players);
    if (history.warnings.length && !window.confirm(`중복 대진\n${history.warnings.join("\n")}\n그래도 시작할까요?`)) return;
    const result = await manualPlanDirectory.start(planId, courtNumber);
    setManualPlanMessage(result.message);
    if (result.ok) await retryCourtConnection();
  };
  const cancelSavedPlan = async (planId) => {
    if (!window.confirm("이 예정 경기를 취소할까요? 선수들은 대기열에 남아 있습니다.")) return;
    const result = await manualPlanDirectory.cancel(planId);
    setManualPlanMessage(result.message);
  };
  const gameHistoryDirectory = useCourtMatchHistory({ events: selectedEvent ? [selectedEvent] : [], enabled: supabaseMode });
  const serverGameResults = selectCompletedCourtMatchHistory(buildServerCourtMatchReadModels(gameHistoryDirectory.matches, { meetingIds: [selectedEvent?.id] }));
  const manualPairHistory = getManualPairHistory(gameHistoryDirectory.matches, manualPlayers);
  const manualPairHistoryReady = !gameHistoryDirectory.loading && !gameHistoryDirectory.errorMessage;
  const playerGameCounts = manualPairHistoryReady ? manualPairHistory.playerTotals : null;
  const getPlayerGameCount = (id) => playerGameCounts?.[String(id)] ?? 0;
  const availableQueue = activeQueue.filter((player) => !currentCourtPlayers.includes(player));
  const manualCandidates = supabaseMode
    ? court.participation.rows.filter((row) => row.checked_in && row.state === "ACTIVE" && !row.return_requested).map((row) => row.member_id)
    : [...new Set([...activeQueue, ...currentCourtPlayers])].filter((id) => !paused.includes(id));
  const manualMatchProps = {
    activeQueue: availableQueue, manualCandidates, currentCourtPlayers,
    manualPlayers, setManualPlayers, startManualGame,
    saveManualPlan, displayName, getLevel, getAgeGroup, getWaitMinutes, getPlayerGameCount, manualPairHistory, manualPairHistoryReady, saving: courtSaving || manualPlanDirectory.saving,
    plans: manualPlanDirectory.rows, plansLoading: manualPlanDirectory.loading,
    plansError: manualPlanDirectory.error, planMessage: manualPlanMessage,
    onStartPlan: startSavedPlan, onCancelPlan: cancelSavedPlan, onUpdatePlan: updateSavedPlan, onMovePlan: moveSavedPlan, activeCourts,
    serverMode: supabaseMode,
  };
  const drawRecommendProps = {
    preferredStatuses: court.preferredStatuses, preferredError: court.preferredError,
    next, activeQueue: availableQueue, currentCourtPlayers, partnerRequests,
    partnerA, setPartnerA, partnerB, setPartnerB,
    partnerRequestType, setPartnerRequestType,
    addPartnerRequest, removePartnerRequest, startGame,
    displayName, displayTeam, teamScore, getGender,
    matchType, nextHasUnknownGuestGender,
    saving: courtSaving,
  };
  const queuePanelProps = {
    members: manualQueueMembers, queue, paused, togglePaused, moveQueue,
    removeQueue, addQueue, manualName, setManualName,
    displayName, getLevel, getAgeGroup, getGender, getScore, getWaitMinutes, getPlayerGameCount,
    disabled: !queueWritable || courtSaving,
  };
  useEffect(() => {
    if (!canMutate) return undefined;
    const handleSync = () => {
      if (!queueWritable || courtSaving || courtLoading) {
        showToast("대기열 연결을 확인한 뒤 다시 시도해주세요.", "amber");
        return;
      }
      void syncFromAttendance();
    };
    window.addEventListener("baeruri:sync-field-attendance", handleSync);
    return () => window.removeEventListener("baeruri:sync-field-attendance", handleSync);
  }, [canMutate, queueWritable, courtSaving, courtLoading, syncFromAttendance, showToast]);
  useEffect(() => { setCourtCountError(""); }, [selectedEvent?.id, selectedEvent?.courtCount]);
  const changeCourtCount = async (nextCourtCount) => {
    if (!selectedEvent || !onUpdateCourtCount || Number(selectedEvent.courtCount) === nextCourtCount) return;
    if (!canReduceCourtCount(court.activeCourts, nextCourtCount)) return showToast("줄이려는 코트의 경기를 먼저 종료해주세요", "amber");
    setCourtCountSaving(true);
    setCourtCountError("");
    try {
      await onUpdateCourtCount(selectedEvent.id, nextCourtCount);
      showToast(`코트 수를 ${nextCourtCount}코트로 변경했어요`, "green");
    } catch (error) {
      const message = getMeetingMutationErrorMessage(error);
      setCourtCountError(message);
      showToast(message, "amber");
    } finally {
      setCourtCountSaving(false);
    }
  };

  if (!selectedEvent) {
    return <NoMeetingForGame onNavigate={onNavigate} />;
  }

  if (!canManage) {
    return (
      <>
      {supabaseMode ? <ParticipationPanel key={selectedEvent?.id} directory={court.participation} memberId={viewerMemberId} /> : null}
      <MemberGameStatus
        participation={court.participation.rows.find((row) => String(row.member_id) === String(viewerMemberId))}
        activeCourts={activeCourts}
        next={next}
        queue={queue}
        paused={paused}
        viewerMemberId={viewerMemberId}
        displayName={displayName}
        displayTeam={displayTeam}
        formatElapsed={formatElapsed}
        loading={courtLoading}
        errorMessage={courtErrorMessage}
        onRetry={retryCourtConnection}
        realtimeStatus={realtimeStatus}
        hasMatches={hasCourtMatches}
        supabaseMode={supabaseMode}
        plannedMatches={manualPlanDirectory.rows}
        plannedMatchesLoading={manualPlanDirectory.loading}
        plannedMatchesError={manualPlanDirectory.error}
      />
      </>
    );
  }

  if (showMemberPreview && canManage) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-baeruri-border bg-baeruri-lavender p-4">
          <div>
            <h2 className="font-baeruri-display text-lg">회원 화면 미리보기</h2>
            <p className="mt-1 text-xs text-baeruri-secondary">현재 선택한 정모의 회원용 조회 화면입니다. 실제 계정 권한은 변경되지 않아요.</p>
          </div>
          <button type="button" onClick={() => setShowMemberPreview(false)} className="min-h-12 rounded-xl bg-baeruri-pink px-4 text-sm font-bold text-white">운영진 화면으로 돌아가기</button>
        </div>
        <MemberGameStatus
          participation={court.participation.rows.find((row) => String(row.member_id) === String(viewerMemberId))}
          activeCourts={activeCourts}
          next={next}
          queue={queue}
          paused={paused}
          viewerMemberId={viewerMemberId}
          displayName={displayName}
          displayTeam={displayTeam}
          formatElapsed={formatElapsed}
          loading={courtLoading}
          errorMessage={courtErrorMessage}
          onRetry={retryCourtConnection}
          realtimeStatus={realtimeStatus}
          hasMatches={hasCourtMatches}
          supabaseMode={supabaseMode}
          plannedMatches={manualPlanDirectory.rows}
          plannedMatchesLoading={manualPlanDirectory.loading}
          plannedMatchesError={manualPlanDirectory.error}
        />
      </div>
    );
  }

  if (embedded) {
    return (
      <div className="grid min-w-0 gap-6 min-[1000px]:grid-cols-[minmax(0,1fr)_360px] min-[1000px]:items-start">
        <div className="min-w-0 space-y-6">
          {supabaseMode ? <><ParticipationSummary key={selectedEvent?.id} directory={court.participation} eligibleCount={court.recommendationCount} /><ParticipationPanel key={`self-${selectedEvent?.id}`} directory={court.participation} memberId={viewerMemberId} /></> : null}
          <CourtConnectionStatus supabaseMode={supabaseMode} loading={courtLoading} errorMessage={courtErrorMessage} realtimeStatus={realtimeStatus} onRetry={retryCourtConnection} />
          <section aria-labelledby="current-courts-title">
            <div className="mb-4 flex items-end justify-between gap-3">
              <div><p className="text-xs font-semibold text-baeruri-pink">경기 운영</p><h2 id="current-courts-title" className="font-baeruri-display mt-1 text-[24px]">현재 경기</h2></div>
              <span className="text-xs font-semibold text-baeruri-secondary">{activeCourts.length}개 코트</span>
            </div>
            <div className="[&_button]:min-h-12"><CourtCountControl courtCount={selectedEvent.courtCount} saving={courtCountSaving} disabled={!onUpdateCourtCount} errorMessage={courtCountError} onChange={changeCourtCount} /></div>
            <CourtBoard activeCourts={activeCourts} activeQueue={availableQueue} formatElapsed={formatElapsed} displayName={displayName} displayTeam={displayTeam} getLevel={getLevel} getAgeGroup={getAgeGroup} endGame={endGame} cancelGame={cancelGame} replaceCourtPlayer={replaceCourtPlayer} saving={courtSaving} canManage={canManage} targetMatchId={courtMatchId} />
          </section>

          {isAutoMode ? <NextMatchQueue next={next} displayTeam={displayTeam} startGame={startGame} canManage={canManage} saving={courtSaving} /> : null}
        </div>

        <aside className="min-w-0 space-y-3" aria-label="게임 운영 도구">
          <button type="button" onClick={() => setShowMemberPreview(true)} className="min-h-12 w-full rounded-xl border border-baeruri-pink px-4 text-sm font-bold text-baeruri-pink">회원 화면 미리보기</button>
          {modeSwitcher}
          {isAutoMode ? <QuickMatchActions activeQueue={availableQueue} paused={paused} next={next} startGame={startGame} partnerRequests={partnerRequests} saving={courtSaving} /> : null}
          {!isAutoMode ? <ManualMatchDetails {...manualMatchProps} /> : null}

          <QueueDetails activeQueue={activeQueue} paused={paused} queuePanelProps={queuePanelProps} />
          <PartnerRequestDetails partnerRequests={partnerRequests} drawRecommendProps={drawRecommendProps} />
          <OperatingSettings matchType={matchType} setMatchType={setMatchType} disabled={!queueWritable || courtSaving} showCriteria />
        </aside>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {!canMutate && canManage ? <p className="rounded-xl bg-baeruri-lavender p-3 text-xs">미리보기 권한에서는 운영 변경이 서버에 저장되지 않아요.</p> : null}
      <header className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="font-baeruri-display text-[22px]">현장운영</h1>
          <button type="button" onClick={() => setShowMemberPreview(true)} className="min-h-12 rounded-xl border border-baeruri-pink px-4 text-sm font-bold text-baeruri-pink">회원 화면 미리보기</button>
          {onNavigate ? <button type="button" onClick={() => onNavigate("참석관리")} className="min-h-10 rounded-lg border border-baeruri-border px-3 text-xs font-semibold">참석·파트너 관리</button> : null}
        </div>
        <OperatorMeetingSelector meetings={events} selectedMeetingId={selectedEventId} onChange={setSelectedEventId} label="운영 정모 선택" />
        {supabaseMode && court.participation.ready ? <div className="grid grid-cols-3 gap-2" aria-label="현장 참여 현황">
          {[
            ["진행",court.participation.rows.filter((r)=>r.checked_in && r.state==="ACTIVE").length],
            ["휴식",court.participation.rows.filter((r)=>r.checked_in && r.state==="RESTING").length],
            ["귀가",court.participation.rows.filter((r)=>r.state==="FINISHED_TODAY").length],
          ].map(([label,count])=><div key={label} className="rounded-xl border border-baeruri-border bg-white px-2 py-2.5 text-center"><p className="text-xs text-baeruri-secondary">{label}</p><p className="mt-1 text-lg font-bold tabular-nums">{count}명</p></div>)}
        </div> : null}
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-baeruri-background p-1" role="tablist" aria-label="현장운영 메뉴">
          {[["courts","코트"],["queue","대기열"],["history","경기기록"]].map(([id,label])=><button key={id} type="button" role="tab" aria-selected={fieldSection===id} onClick={()=>setFieldSection(id)} className={`min-h-12 rounded-lg text-sm font-semibold ${fieldSection===id?"bg-white text-baeruri-pink shadow-sm":"text-baeruri-secondary"}`}>{label}</button>)}
        </div>
      </header>

      {fieldSection === "courts" ? <div role="tabpanel" className="space-y-3">
        <CourtConnectionStatus supabaseMode={supabaseMode} loading={courtLoading} errorMessage={courtErrorMessage} realtimeStatus={realtimeStatus} onRetry={retryCourtConnection} />
        <CourtBoard activeCourts={activeCourts} activeQueue={availableQueue} formatElapsed={formatElapsed} displayName={displayName} displayTeam={displayTeam} getLevel={getLevel} getAgeGroup={getAgeGroup} endGame={endGame} cancelGame={cancelGame} replaceCourtPlayer={replaceCourtPlayer} saving={courtSaving} canManage={canManage} targetMatchId={courtMatchId} />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <strong className="text-sm">경기 편성</strong>
          {modeSwitcher}
        </div>
        <CourtCountControl courtCount={selectedEvent.courtCount} saving={courtCountSaving} disabled={!onUpdateCourtCount} errorMessage={courtCountError} onChange={changeCourtCount} />
        {isAutoMode ? <>
          <QuickMatchActions activeQueue={availableQueue} paused={paused} next={next} startGame={startGame} partnerRequests={partnerRequests} saving={courtSaving || courtLoading} />
          <NextMatchQueue next={next} displayTeam={displayTeam} startGame={startGame} canManage={canManage} saving={courtSaving}/>
        </> : <ManualMatchDetails {...manualMatchProps} />}
        <PartnerRequestDetails partnerRequests={partnerRequests} drawRecommendProps={drawRecommendProps} />
        <OperatingSettings matchType={matchType} setMatchType={setMatchType} disabled={!queueWritable || courtSaving} />
      </div> : null}

      {fieldSection === "queue" ? <div role="tabpanel" className="space-y-3">
        <div className="flex items-center justify-between gap-2"><h2 className="font-baeruri-display text-lg">대기자 관리</h2><span className="text-xs text-baeruri-secondary">대기 {availableQueue.length}명 · 휴식 {paused.length}명</span></div>
        <QueuePanel {...queuePanelProps} />
        {supabaseMode ? <ParticipationSummary key={selectedEvent?.id} directory={court.participation} eligibleCount={court.recommendationCount} /> : null}
        {supabaseMode ? <ParticipationPanel key={`self-${selectedEvent?.id}`} directory={court.participation} memberId={viewerMemberId} /> : null}
      </div> : null}

      {fieldSection === "history" ? <div role="tabpanel" className="space-y-3">
        <OperatorCourtSummary court={court} votes={votes} attendance={attendance} />
        <GameHistory gameResults={supabaseMode ? serverGameResults : gameResults} deleteGameResult={deleteGameResult} displayTeam={displayTeam} source={supabaseMode?"server":"legacy"} loading={gameHistoryDirectory.loading} errorMessage={gameHistoryDirectory.errorMessage} onRetry={gameHistoryDirectory.refresh}/>
      </div> : null}
    </div>
  );
}

function QuickMatchActions({ activeQueue, paused, next, startGame, partnerRequests, saving = false }) {
  const titleId = useId();
  return (
    <section className="rounded-[20px] border border-baeruri-border bg-white p-4" aria-labelledby={titleId}>
      <div className="flex items-center justify-between gap-3"><h3 id={titleId} className="font-baeruri-display text-[20px]">빠른 자동대진</h3><span className="text-xs text-baeruri-muted">요청 {partnerRequests.length}건 반영</span></div>
      <p className="mt-2 break-keep text-sm leading-6 text-baeruri-secondary">경기 중·휴식·제외 인원을 빼고 대기 {activeQueue.length}명으로 다음 경기를 추천합니다.</p>
      <p className="mt-2 break-keep rounded-xl bg-baeruri-background px-3 py-2 text-xs leading-5 text-baeruri-secondary xl:hidden">자동 조건 · 급수·게임 수·휴식 균형 · 연속 경기·파트너·상대 반복 최소화</p>
      <button type="button" onClick={startGame} disabled={!next || saving} className="mt-4 min-h-12 w-full rounded-2xl bg-baeruri-pink px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-baeruri-border disabled:text-baeruri-muted">{saving ? "경기 저장 중" : next ? "자동 추천 경기 시작" : "대기 인원 4명 필요"}</button>
      <p className="mt-2 text-center text-xs text-baeruri-muted">현재 휴식 {paused.length}명은 추천에서 제외됩니다.</p>
    </section>
  );
}

function NoMeetingForGame({ onNavigate }) {
  return <section className="flex items-center gap-5 py-10"><img src="/brand/baeruri-bear.png" alt="TEAM BAERURI 곰돌이 캐릭터" width="800" height="800" className="h-24 w-24 shrink-0 object-contain" /><div className="min-w-0"><p className="text-sm font-semibold text-baeruri-pink">게임 운영</p><h1 className="font-baeruri-display mt-1 break-keep text-[24px]">정모를 먼저 만들어주세요</h1><p className="mt-2 break-keep text-sm leading-6 text-baeruri-secondary">정모 일정과 코트 수가 등록되면 현장 대진을 시작할 수 있어요.</p>{onNavigate ? <button type="button" onClick={() => onNavigate("일정등록")} className="mt-3 min-h-12 rounded-2xl bg-baeruri-pink px-4 text-sm font-semibold text-white">정모 일정 열기</button> : null}</div></section>;
}

function NextMatchQueue({ next, displayTeam, startGame, canManage, saving = false }) {
  return (
    <section aria-labelledby="next-match-queue-title">
      <div className="mb-3 flex items-center justify-between">
        <div><p className="text-xs font-semibold text-baeruri-pink">자동 운영</p><h3 id="next-match-queue-title" className="font-baeruri-display mt-1 text-[22px]">다음 경기</h3></div>
        <span className="text-xs text-baeruri-muted">최대 2경기 준비</span>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="border-l-4 border-baeruri-pink bg-white px-4 py-4">
          <div className="flex items-center justify-between gap-3"><span className="text-xs font-bold text-baeruri-pink">다음 경기 1</span><span className="text-xs text-baeruri-muted">{next?.court || "코트 대기"}</span></div>
          {next ? <><p className="mt-3 break-keep text-sm font-semibold">{displayTeam(next.a)} <span className="mx-2 text-baeruri-muted">vs</span> {displayTeam(next.b)}</p>{canManage ? <button type="button" disabled={saving} onClick={startGame} className="mt-3 min-h-12 rounded-2xl bg-baeruri-pink px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-baeruri-border disabled:text-baeruri-muted">{saving ? "경기 저장 중" : "추천 경기 시작"}</button> : null}</> : <p className="mt-3 text-sm text-baeruri-secondary">대기 인원이 4명 이상이면 자동 추천됩니다.</p>}
        </div>
        <div className="border-l-4 border-baeruri-border bg-white px-4 py-4">
          <div className="flex items-center justify-between gap-3"><span className="text-xs font-bold text-baeruri-secondary">다음 자동 배정</span><span className="text-xs text-baeruri-muted">준비 슬롯</span></div>
          <p className="mt-3 break-keep text-sm leading-6 text-baeruri-secondary">첫 경기 시작 후 남은 인원과 휴식 상태를 반영할 자리입니다.</p>
        </div>
      </div>
    </section>
  );
}

