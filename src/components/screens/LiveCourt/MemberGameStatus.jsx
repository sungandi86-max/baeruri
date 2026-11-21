import React from "react";

export function MemberGameStatus({ participation = null, activeCourts, next, queue, paused, viewerMemberId, displayName, displayTeam, formatElapsed, loading = false, errorMessage = "", onRetry, realtimeStatus = "off", hasMatches = false, supabaseMode = false, plannedMatches = [], plannedMatchesLoading = false, plannedMatchesError = "" }) {
  const isViewer = (player) => viewerMemberId != null && String(player) === String(viewerMemberId);
  const viewerCourt = activeCourts.find((court) => [...(court.a || []), ...(court.b || [])].some(isViewer));
  const viewerIsNext = next ? [...next.a, ...next.b].some(isViewer) : false;
  const viewerIsResting = paused.some(isViewer);
  const viewerIsWaiting = queue.some(isViewer);
  const viewerStatus = participation?.state === 'FINISHED_TODAY' ? (participation.return_requested ? '오늘 운동 종료 · 복귀 요청 대기 중' : '오늘 운동 종료')
    : participation?.state === 'RESTING' ? '현재 휴식 중'
    : participation && !participation.checked_in ? '현장 출석 확인이 필요해요'
    : viewerCourt
    ? `${viewerCourt.name}에서 경기 중`
    : viewerIsNext
      ? `${next.court} 다음 경기 예정`
      : viewerIsResting
        ? "현재 휴식 중"
        : viewerIsWaiting
          ? "현재 대기 중"
          : viewerMemberId == null
            ? "로그인 회원 정보 연결 후 표시됩니다"
            : "경기 배정을 기다리고 있어요";

  return (
    <div className="space-y-5" aria-label="회원 게임 현황">
      {supabaseMode && loading ? <p className="rounded-2xl bg-baeruri-background px-4 py-3 text-sm text-baeruri-secondary" role="status">코트 현황을 불러오고 있어요.</p> : null}
      {supabaseMode && errorMessage ? <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert"><span>{errorMessage}</span><button type="button" onClick={onRetry} className="min-h-12 rounded-2xl border border-rose-200 bg-white px-4 font-semibold">다시 시도</button></div> : null}
      {supabaseMode && !loading && !errorMessage && !hasMatches ? <div className="rounded-[20px] border border-baeruri-border bg-white p-5"><h2 className="font-baeruri-display text-xl">아직 시작된 게임이 없어요</h2><p className="mt-2 text-sm text-baeruri-secondary">운영진이 게임을 준비하고 있어요.</p></div> : null}
      {supabaseMode && realtimeStatus === "error" ? <p className="rounded-2xl bg-baeruri-yellow px-4 py-3 text-sm text-amber-800">실시간 연결이 잠시 끊겼어요. 화면을 새로고침하면 최신 상태를 확인할 수 있어요.</p> : null}
      <section aria-labelledby="member-current-games-title">
        <div className="mb-3 flex items-end justify-between gap-3">
          <div><p className="text-xs font-semibold text-baeruri-pink">실시간 현황</p><h2 id="member-current-games-title" className="font-baeruri-display mt-1 text-[23px]">현재 경기</h2></div>
          <span className="text-xs font-semibold text-baeruri-secondary">{activeCourts.length}개 코트</span>
        </div>
        <div className="grid gap-2 min-[768px]:grid-cols-3">
          {activeCourts.map((court) => {
            const players = [...(court.a || []), ...(court.b || [])];
            const isPlaying = court.status === "경기중" && players.length > 0;
            const isMine = players.some(isViewer);
            return (
              <article key={court.name} className={`rounded-[18px] border bg-white p-3 ${isMine ? "border-baeruri-pink bg-baeruri-pink-soft/40" : "border-baeruri-border"}`}>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold">{court.name}</h3>
                  <div className="flex items-center gap-2">
                    {isMine ? <span className="rounded-full bg-baeruri-pink px-2 py-1 text-[10px] font-bold text-white">내 경기</span> : null}
                    <span className={`text-[11px] font-semibold ${isPlaying ? "text-baeruri-pink" : "text-baeruri-muted"}`}>{isPlaying ? "진행중" : "대기중"}</span>
                  </div>
                </div>
                {isPlaying ? (
                  <div className="mt-2 grid grid-cols-[minmax(0,1fr)_24px_minmax(0,1fr)] items-center gap-1 text-xs font-semibold leading-5">
                    <MemberTeamNames team={court.a} displayName={displayName} /><span className="text-center text-[10px] text-baeruri-muted">VS</span><MemberTeamNames team={court.b} displayName={displayName} align="right" />
                  </div>
                ) : <p className="mt-2 text-xs text-baeruri-muted">코트 대기중</p>}
                {isPlaying ? <p className="mt-2 text-[11px] tabular-nums text-baeruri-muted">{formatElapsed(court.startedAt)}</p> : null}
              </article>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="member-next-game-title" className={`border-l-4 bg-white px-4 py-4 ${viewerIsNext ? "border-baeruri-pink bg-baeruri-pink-soft/40" : "border-baeruri-lavender"}`}>
        <div className="flex items-center justify-between gap-3">
          <div><p className="text-xs font-semibold text-baeruri-pink">다음 순서</p><h3 id="member-next-game-title" className="font-baeruri-display mt-1 text-[21px]">다음 경기</h3></div>
          {viewerIsNext ? <span className="rounded-full bg-baeruri-pink px-3 py-1.5 text-[10px] font-bold text-white">내 다음 경기</span> : <span className="text-xs text-baeruri-muted">{next?.court || "배정 대기"}</span>}
        </div>
        {next ? <p className="mt-3 break-keep text-sm font-semibold leading-6">{displayTeam(next.a)} <span className="mx-2 text-baeruri-muted">vs</span> {displayTeam(next.b)}</p> : <p className="mt-3 text-sm text-baeruri-secondary">대기 인원을 반영해 다음 경기를 준비하고 있어요.</p>}
      </section>

      {supabaseMode ? <section aria-labelledby="member-planned-games-title" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h3 id="member-planned-games-title" className="font-baeruri-display text-[21px]">예정 경기</h3>
          <span className="text-xs text-baeruri-secondary">{plannedMatches.length}건</span>
        </div>
        {plannedMatchesLoading ? <p role="status" className="text-sm text-baeruri-secondary">예정 경기를 불러오는 중이에요.</p> : null}
        {plannedMatchesError ? <p role="alert" className="text-sm text-rose-700">{plannedMatchesError}</p> : null}
        {!plannedMatchesLoading && !plannedMatchesError && !plannedMatches.length ? <p className="rounded-2xl bg-baeruri-background p-4 text-sm text-baeruri-secondary">아직 저장된 예정 경기가 없어요.</p> : null}
        {plannedMatches.map((plan, index) => {
          const players = Array.isArray(plan.players) ? plan.players : [];
          const isMine = players.some(isViewer);
          return <article key={plan.id} className={`rounded-2xl border p-4 ${isMine ? "border-baeruri-pink bg-baeruri-pink-soft/40" : "border-baeruri-border bg-white"}`}>
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold">예정 경기 {index + 1}</h4>
              {isMine ? <span className="rounded-full bg-baeruri-pink px-2 py-1 text-[10px] font-bold text-white">내 경기</span> : null}
            </div>
            <div className="mt-3 grid grid-cols-[minmax(0,1fr)_24px_minmax(0,1fr)] items-center gap-1 text-xs font-semibold leading-5">
              <MemberTeamNames team={players.slice(0, 2)} displayName={displayName} />
              <span className="text-center text-[10px] text-baeruri-muted">VS</span>
              <MemberTeamNames team={players.slice(2, 4)} displayName={displayName} align="right" />
            </div>
          </article>;
        })}
      </section> : null}

      <section className="flex items-center justify-between gap-3 border-y border-baeruri-border py-3" aria-label="내 게임 상태">
        <div><p className="text-xs font-semibold text-baeruri-pink">내 상태</p><p className="mt-1 text-sm font-semibold">{viewerStatus}</p></div>
        <span className="shrink-0 text-xs text-baeruri-muted">기록·결과는 상단 탭</span>
      </section>
    </div>
  );
}

function MemberTeamNames({ team, displayName, align = "left" }) {
  return (
    <span className={`flex flex-wrap gap-x-1 ${align === "right" ? "justify-end text-right" : "justify-start"}`}>
      {(team || []).map((player, index) => (
        <React.Fragment key={String(player)}><span className="whitespace-nowrap">{displayName(player)}</span>{index < team.length - 1 ? <span aria-hidden="true">+</span> : null}</React.Fragment>
      ))}
    </span>
  );
}
