import React from "react";
import { Card, CardContent } from "../../ui/Card";
import { Button } from "../../ui/Button";
import { Icon } from "../../ui/Icon";
import { useCourt } from "../../../hooks/useCourt";
import { QueuePanel } from "./QueuePanel";
import { DrawRecommend } from "./DrawRecommend";
import { CourtBoard } from "./CourtBoard";
import { GameHistory } from "./GameHistory";

export function LiveCourt({ members, events, votes, attendance, embedded = false, canManage = true }) {
  const court = useCourt({ members, events, votes, attendance });
  const {
    selectedEventId, setSelectedEventId,
    matchType, setMatchType,
    queue, setQueue,
    activeQueue,
    paused, setPaused,
    activeCourts,
    currentCourtPlayers,
    next,
    nextHasUnknownGuestGender,
    gameResults,
    partnerRequests,
    partnerA, setPartnerA,
    partnerB, setPartnerB,
    partnerRequestType, setPartnerRequestType,
    selectedEvent,
    manualName, setManualName,
    manualLevel, setManualLevel,
    manualGender, setManualGender,
    displayName,
    displayTeam,
    getGender,
    getScore,
    getWaitMinutes,
    teamScore,
    formatElapsed,
    syncFromAttendance,
    addQueue,
    startGame,
    endGame,
    removeQueue,
    deleteGameResult,
    addPartnerRequest,
    removePartnerRequest,
  } = court;

  if (embedded) {
    return (
      <div className="grid min-w-0 gap-6 min-[1000px]:grid-cols-[minmax(0,1fr)_360px] min-[1000px]:items-start">
        <div className="min-w-0 space-y-6">
          <section aria-labelledby="current-courts-title">
            <div className="mb-4 flex items-end justify-between gap-3">
              <div><p className="text-xs font-semibold text-baeruri-pink">경기 운영</p><h2 id="current-courts-title" className="font-baeruri-display mt-1 text-[24px]">현재 경기</h2></div>
              <span className="text-xs font-semibold text-baeruri-secondary">{activeCourts.length}개 코트</span>
            </div>
            <CourtBoard activeCourts={activeCourts} formatElapsed={formatElapsed} displayTeam={displayTeam} endGame={endGame} canManage={canManage} />
          </section>

          <NextMatchQueue next={next} displayTeam={displayTeam} startGame={startGame} canManage={canManage} />
        </div>

        {canManage ? <aside className="min-w-0 space-y-3" aria-label="게임 운영 도구">
          <QuickMatchActions activeQueue={activeQueue} paused={paused} next={next} startGame={startGame} partnerRequests={partnerRequests} />

          <details className="rounded-[20px] border border-baeruri-border bg-white">
            <summary className="flex min-h-14 cursor-pointer items-center justify-between px-4 text-sm font-semibold">대기 {activeQueue.length}명 · 휴식 {paused.length}명 <span className="text-xs text-baeruri-pink">대기자 보기</span></summary>
            <div className="border-t border-baeruri-border p-3">
              <QueuePanel queue={queue} paused={paused} setPaused={setPaused} setQueue={setQueue} removeQueue={removeQueue} addQueue={addQueue} manualName={manualName} setManualName={setManualName} manualLevel={manualLevel} setManualLevel={setManualLevel} manualGender={manualGender} setManualGender={setManualGender} displayName={displayName} getGender={getGender} getScore={getScore} getWaitMinutes={getWaitMinutes} />
            </div>
          </details>

          <details className="rounded-[20px] border border-baeruri-border bg-white">
            <summary className="flex min-h-14 cursor-pointer items-center justify-between px-4 text-sm font-semibold">파트너 요청 {partnerRequests.length}건 <span className="text-xs text-baeruri-pink">관리</span></summary>
            <div className="border-t border-baeruri-border p-3">
              <DrawRecommend next={next} activeQueue={activeQueue} currentCourtPlayers={currentCourtPlayers} partnerRequests={partnerRequests} partnerA={partnerA} setPartnerA={setPartnerA} partnerB={partnerB} setPartnerB={setPartnerB} partnerRequestType={partnerRequestType} setPartnerRequestType={setPartnerRequestType} addPartnerRequest={addPartnerRequest} removePartnerRequest={removePartnerRequest} startGame={startGame} displayName={displayName} displayTeam={displayTeam} teamScore={teamScore} getGender={getGender} matchType={matchType} nextHasUnknownGuestGender={nextHasUnknownGuestGender} partnerOnly />
            </div>
          </details>

          <details className="rounded-[20px] border border-baeruri-border bg-white">
            <summary className="flex min-h-14 cursor-pointer items-center justify-between px-4 text-sm font-semibold">운영 설정 <span className="text-xs font-medium text-baeruri-muted">정모 시작 전 설정</span></summary>
            <div className="space-y-3 border-t border-baeruri-border p-4">
              <select aria-label="정모 운영 종목" value={matchType} onChange={(e) => setMatchType(e.target.value)} className="min-h-12 w-full rounded-2xl border border-baeruri-border bg-white px-4 text-sm font-semibold outline-none focus:border-baeruri-pink"><option value="여복">여복</option><option value="혼복">혼복데이</option></select>
              <Button onClick={syncFromAttendance} variant="outline" className="w-full">출석자 동기화</Button>
              <div className="rounded-2xl bg-baeruri-background p-4 text-xs leading-6 text-baeruri-secondary">급수·게임 수·휴식 균형, 연속 경기와 반복 파트너·상대 최소화, 파트너 요청을 자동대진에 반영합니다.</div>
            </div>
          </details>
        </aside> : <aside className="rounded-[20px] border border-baeruri-border bg-white p-5"><h3 className="font-baeruri-display text-xl">운영진이 경기를 준비하고 있어요</h3><p className="mt-2 text-sm leading-6 text-baeruri-secondary">회원은 현재 경기와 다음 경기를 실시간으로 확인할 수 있습니다.</p></aside>}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="border-b border-baeruri-border pb-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-sm font-semibold text-baeruri-pink">정모 게임</p>
            <h1 className="font-baeruri-display mt-1 text-[24px]">정모 게임 운영</h1>
            <p className="mt-2 text-sm text-baeruri-secondary">현재 코트와 다음 경기를 먼저 확인합니다.</p>
          </div>
          <div className="min-w-0 lg:w-[360px]">
            <select aria-label="운영 일정" value={selectedEventId} onChange={(e) => setSelectedEventId(e.target.value)} className="min-h-12 w-full rounded-2xl border border-baeruri-border bg-white px-4 text-sm font-semibold outline-none focus:border-baeruri-pink">{events.map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}</select>
          </div>
        </div>
        {selectedEvent && <p className="mt-3 flex items-center gap-2 text-xs text-baeruri-muted"><Icon name="calendar" size={16} />{selectedEvent.title} · 전체 대기 {queue.length}명 · {matchType}</p>}
      </section>

      <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start">
        <div className="min-w-0 space-y-6">
          <CourtBoard activeCourts={activeCourts} formatElapsed={formatElapsed} displayTeam={displayTeam} endGame={endGame} />
          <NextMatchQueue next={next} displayTeam={displayTeam} startGame={startGame} />
          <DrawRecommend
            next={next}
            activeQueue={activeQueue}
            currentCourtPlayers={currentCourtPlayers}
            partnerRequests={partnerRequests}
            partnerA={partnerA}
            setPartnerA={setPartnerA}
            partnerB={partnerB}
            setPartnerB={setPartnerB}
            partnerRequestType={partnerRequestType}
            setPartnerRequestType={setPartnerRequestType}
            addPartnerRequest={addPartnerRequest}
            removePartnerRequest={removePartnerRequest}
            startGame={startGame}
            displayName={displayName}
            displayTeam={displayTeam}
            teamScore={teamScore}
            getGender={getGender}
            matchType={matchType}
            nextHasUnknownGuestGender={nextHasUnknownGuestGender}
          />
        </div>
        <aside className="min-w-0 space-y-3" aria-label="게임 운영 도구">
          <QuickMatchActions activeQueue={activeQueue} paused={paused} next={next} startGame={startGame} partnerRequests={partnerRequests} />
          <details className="rounded-[20px] border border-baeruri-border bg-white">
            <summary className="flex min-h-14 cursor-pointer items-center justify-between px-4 text-sm font-semibold">대기 {activeQueue.length}명 · 휴식 {paused.length}명 <span className="text-xs text-baeruri-pink">대기자 보기</span></summary>
            <div className="border-t border-baeruri-border p-3">
              <QueuePanel
                queue={queue}
                paused={paused}
                setPaused={setPaused}
                setQueue={setQueue}
                removeQueue={removeQueue}
                addQueue={addQueue}
                manualName={manualName}
                setManualName={setManualName}
                manualLevel={manualLevel}
                setManualLevel={setManualLevel}
                manualGender={manualGender}
                setManualGender={setManualGender}
                displayName={displayName}
                getGender={getGender}
                getScore={getScore}
                getWaitMinutes={getWaitMinutes}
              />
            </div>
          </details>
          <details className="rounded-[20px] border border-baeruri-border bg-white">
            <summary className="flex min-h-14 cursor-pointer items-center justify-between px-4 text-sm font-semibold">운영 설정 <span className="text-xs font-medium text-baeruri-muted">정모 시작 전</span></summary>
            <div className="space-y-3 border-t border-baeruri-border p-4">
              <select aria-label="정모 운영 종목" value={matchType} onChange={(e) => setMatchType(e.target.value)} className="min-h-12 w-full rounded-2xl border border-baeruri-border bg-white px-4 text-sm font-semibold outline-none focus:border-baeruri-pink"><option value="여복">여복</option><option value="혼복">혼복데이</option></select>
              <Button onClick={syncFromAttendance} variant="outline" className="w-full">출석자 동기화</Button>
            </div>
          </details>
        </aside>
      </div>

      <GameHistory
        gameResults={gameResults}
        deleteGameResult={deleteGameResult}
        displayTeam={displayTeam}
      />
    </div>
  );
}

function QuickMatchActions({ activeQueue, paused, next, startGame, partnerRequests }) {
  return (
    <section className="rounded-[20px] border border-baeruri-border bg-white p-4" aria-labelledby="quick-match-title">
      <div className="flex items-center justify-between gap-3"><h3 id="quick-match-title" className="font-baeruri-display text-[20px]">빠른 자동대진</h3><span className="text-xs text-baeruri-muted">요청 {partnerRequests.length}건 반영</span></div>
      <p className="mt-2 text-sm leading-6 text-baeruri-secondary">경기 중·휴식·제외 인원을 빼고 대기 {activeQueue.length}명으로 다음 경기를 추천합니다.</p>
      <button type="button" onClick={startGame} disabled={!next} className="mt-4 min-h-12 w-full rounded-2xl bg-baeruri-pink px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-baeruri-border disabled:text-baeruri-muted">{next ? "자동 추천 경기 시작" : "대기 인원 4명 필요"}</button>
      <p className="mt-2 text-center text-xs text-baeruri-muted">현재 휴식 {paused.length}명은 추천에서 제외됩니다.</p>
    </section>
  );
}

function NextMatchQueue({ next, displayTeam, startGame, canManage }) {
  return (
    <section aria-labelledby="next-match-queue-title">
      <div className="mb-3 flex items-center justify-between">
        <div><p className="text-xs font-semibold text-baeruri-pink">자동 운영</p><h3 id="next-match-queue-title" className="font-baeruri-display mt-1 text-[22px]">다음 경기</h3></div>
        <span className="text-xs text-baeruri-muted">최대 2경기 준비</span>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="border-l-4 border-baeruri-pink bg-white px-4 py-4">
          <div className="flex items-center justify-between gap-3"><span className="text-xs font-bold text-baeruri-pink">다음 경기 1</span><span className="text-xs text-baeruri-muted">{next?.court || "코트 대기"}</span></div>
          {next ? <><p className="mt-3 break-keep text-sm font-semibold">{displayTeam(next.a)} <span className="mx-2 text-baeruri-muted">vs</span> {displayTeam(next.b)}</p>{canManage ? <button type="button" onClick={startGame} className="mt-3 min-h-12 rounded-2xl bg-baeruri-pink px-4 text-sm font-semibold text-white">추천 경기 시작</button> : null}</> : <p className="mt-3 text-sm text-baeruri-secondary">대기 인원이 4명 이상이면 자동 추천됩니다.</p>}
        </div>
        <div className="border-l-4 border-baeruri-border bg-white px-4 py-4">
          <div className="flex items-center justify-between gap-3"><span className="text-xs font-bold text-baeruri-secondary">다음 자동 배정</span><span className="text-xs text-baeruri-muted">준비 슬롯</span></div>
          <p className="mt-3 break-keep text-sm leading-6 text-baeruri-secondary">첫 경기 시작 후 남은 인원과 휴식 상태를 반영할 자리입니다.</p>
        </div>
      </div>
    </section>
  );
}
