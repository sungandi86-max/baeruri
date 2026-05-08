import React from "react";
import { Card, CardContent } from "../../ui/Card";
import { Button } from "../../ui/Button";
import { StatCard } from "../../ui/StatCard";
import { useCourt } from "../../../hooks/useCourt";
import { QueuePanel } from "./QueuePanel";
import { DrawRecommend } from "./DrawRecommend";
import { CourtBoard } from "./CourtBoard";
import { GameHistory } from "./GameHistory";

export function LiveCourt({ members, events, votes, attendance }) {
  const court = useCourt({ members, events, votes, attendance });
  const {
    selectedEventId, setSelectedEventId,
    matchType, setMatchType,
    supportBeginner, setSupportBeginner,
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

  return (
    <div className="space-y-6">
      <Card className="rounded-3xl border-slate-100 shadow-sm">
        <CardContent className="p-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-sm font-bold text-sky-700">현장모드</p>
              <h3 className="text-xl font-black">실시간 코트 운영</h3>
              <p className="mt-2 text-sm text-slate-500">출석자 동기화, 현장 게스트 추가, 자동대진, 경기 종료를 처리합니다.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <select value={selectedEventId} onChange={(e) => setSelectedEventId(e.target.value)} className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-bold outline-none">{events.map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}</select>
              <select value={matchType} onChange={(e) => setMatchType(e.target.value)} className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-bold outline-none"><option>성별무관</option><option>혼복</option><option>남복</option><option>여복</option></select>
              <Button onClick={() => setSupportBeginner((prev) => !prev)} variant="outline" className={`rounded-full ${supportBeginner ? "bg-amber-50 text-amber-700" : ""}`}>초보 배려 {supportBeginner ? "ON" : "OFF"}</Button>
              <Button onClick={syncFromAttendance} variant="outline" className="rounded-full">출석자 동기화</Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-4">
        <StatCard icon="🏸" label="운영 코트" value={`${activeCourts.length}개`} sub={selectedEvent?.title || "선택 일정"} />
        <StatCard icon="👥" label="대진 대기" value={`${activeQueue.length}명`} sub={`전체 ${queue.length}명 중`} />
        <StatCard icon="⏸️" label="휴식" value={`${paused.length}명`} sub="대진 제외" />
        <StatCard icon="🎯" label="추천" value={next ? "가능" : "대기"} sub={next ? `${next.court} · ${matchType}` : "4명 이상 필요"} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[420px_1fr]">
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
        <div className="space-y-6">
          <DrawRecommend
            next={next}
            activeQueue={activeQueue}
            currentCourtPlayers={currentCourtPlayers}
            partnerRequests={partnerRequests}
            partnerA={partnerA}
            setPartnerA={setPartnerA}
            partnerB={partnerB}
            setPartnerB={setPartnerB}
            addPartnerRequest={addPartnerRequest}
            removePartnerRequest={removePartnerRequest}
            startGame={startGame}
            displayName={displayName}
            displayTeam={displayTeam}
            teamScore={teamScore}
            getGender={getGender}
            matchType={matchType}
            supportBeginner={supportBeginner}
            nextHasUnknownGuestGender={nextHasUnknownGuestGender}
          />
          <CourtBoard
            activeCourts={activeCourts}
            formatElapsed={formatElapsed}
            displayTeam={displayTeam}
            endGame={endGame}
          />
        </div>
      </div>

      <GameHistory
        gameResults={gameResults}
        deleteGameResult={deleteGameResult}
        displayTeam={displayTeam}
      />
    </div>
  );
}
