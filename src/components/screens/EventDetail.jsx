import React, { useEffect, useMemo, useState } from "react";
import { useLocalStorageState } from "../../hooks/useLocalStorage";
import { useCourtWaitQueue } from "../../hooks/useCourtWaitQueue";
import { useCourtMatchHistory } from "../../hooks/useCourtMatchHistory";
import { buildServerCourtMatchReadModels, selectCompletedCourtMatchHistory } from "../../services/courtMatchHistoryModel";
import { Icon } from "../ui/Icon";
import { LiveCourt } from "./LiveCourt";
import { ParticipantsTab } from "./event/ParticipantsTab";
import { MeetingOverview } from "./MeetingOverview";
import { getMemberDisplayName } from "../../utils/identity";
import { getGuestDisplayName } from "../../utils/guest";
import { getBaeruriMemberType } from "../../utils/baeruriFees";
import { MeetingChatScreen } from "../meeting-chat/MeetingChatScreen";
import { reconcileMeetingDetailTab } from "../meeting-chat/meetingChatUiState";

const detailTabs = ["참가자", "게임", "기록", "결과"];

export function EventDetail({ event, members, votes, attendance, onNavigate, onBack, onOpenChat, onUpdateCourtCount = null, initialTab = "참가자", canManage = false, canMutate = canManage, viewerMemberId = null, currentMember = null, attendanceManage = null, attendanceTypes = {}, attendanceRows = [], onSubmitAttendance = null, attendanceSaving = false, onUpdateParticipantLevel = null, onRefreshMembers = null, canEditLevels = false }) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [guestDetails] = useLocalStorageState("funcock-guest-details", {});
  const [gameResults] = useLocalStorageState("funcock-game-results", []);
  const [paused] = useLocalStorageState("funcock-paused", []);
  const [participantStatusMessage, setParticipantStatusMessage] = useState("");
  const chatAvailable = Boolean(isUuid(event?.id) && currentMember?.authUserId);
  const tabs = useMemo(() => chatAvailable ? [...detailTabs, "채팅"] : detailTabs, [chatAvailable]);
  useEffect(() => {
    const validTab = reconcileMeetingDetailTab(activeTab, tabs);
    if (validTab !== activeTab) setActiveTab(validTab);
  }, [activeTab, tabs]);
  const serverHistoryEnabled = Boolean(currentMember?.supabaseMember && activeTab !== "게임");
  const matchHistory = useCourtMatchHistory({ events: event ? [event] : [], enabled: serverHistoryEnabled });
  const isMixedMeeting = event?.meetingType === "mixed";
  const remoteMeetingId = isUuid(event?.id) && attendanceManage && !attendanceManage.disabled ? String(event.id) : "";
  const participantQueue = useCourtWaitQueue({ meetingId: remoteMeetingId, enabled: Boolean(remoteMeetingId), canManage: Boolean(canManage && attendanceManage?.canManage) });
  const participantPaused = participantQueue.source === "remote"
    ? participantQueue.rows.filter((row) => row.status === "paused").map((row) => row.member_id)
    : participantQueue.source === "loading" ? [] : paused;

  const participants = useMemo(() => buildParticipants(event, members, votes, attendance, guestDetails, participantPaused, attendanceRows), [event, members, votes, attendance, guestDetails, participantPaused, attendanceRows]);
  const legacyEventResults = useMemo(() => gameResults
    .filter((game) => String(game.eventId) === String(event?.id))
    .map((game) => ({ ...game, a: resolveGameTeam(game.a, members, guestDetails), b: resolveGameTeam(game.b, members, guestDetails) })), [gameResults, event, members, guestDetails]);
  const serverEventResults = useMemo(
    () => selectCompletedCourtMatchHistory(buildServerCourtMatchReadModels(matchHistory.matches, { meetingIds: [event?.id] })),
    [event?.id, matchHistory.matches],
  );
  const eventResults = currentMember?.supabaseMember ? serverEventResults : legacyEventResults;

  if (!event) {
    return (
      <section className="flex items-center gap-5 py-10">
        <img src="/brand/baeruri-bear.png" alt="TEAM BAERURI 곰돌이 캐릭터" width="800" height="800" className="h-24 w-24 object-contain" />
        <div>
          <h1 className="font-baeruri-display text-[24px]">정모를 먼저 선택해주세요</h1>
          <button type="button" onClick={onBack} className="mt-3 min-h-12 text-sm font-semibold text-baeruri-pink">정모 목록으로</button>
        </div>
      </section>
    );
  }

  if (initialTab === "운동정보") {
    return <MeetingOverview
      event={event}
      members={members}
      votes={votes}
      participants={participants}
      resultsContent={<ResultsTab results={eventResults} participants={participants} directory={matchHistory} serverMode={Boolean(currentMember?.supabaseMember)} />}
      currentMember={currentMember}
      viewerMemberId={viewerMemberId}
      attendanceTypes={attendanceTypes}
      onSubmitAttendance={onSubmitAttendance}
      attendanceSaving={attendanceSaving}
      attendanceManage={attendanceManage}
      participantQueue={participantQueue}
      onUpdateParticipantLevel={onUpdateParticipantLevel}
      onRefreshMembers={onRefreshMembers}
      canEditLevels={canEditLevels}
      onNavigate={onNavigate}
      onBack={onBack}
      canManage={canManage}
    />;
  }

  if (activeTab === "채팅" && chatAvailable) {
    return <MeetingChatScreen event={event} authUserId={currentMember.authUserId} canManage={canManage} onBack={() => setActiveTab("참가자")} />;
  }

  return (
    <div className="mx-auto max-w-7xl">
      <header className="border-b border-baeruri-border pb-5">
        <button type="button" onClick={onBack} className="flex min-h-12 items-center gap-2 text-sm font-semibold text-baeruri-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">
          <Icon name="chevronLeft" size={18} /> 정모 목록
        </button>
        <div className="mt-2 flex items-start gap-3">
          <span className="mt-1 shrink-0 rounded-full bg-baeruri-pink-soft px-3 py-2 text-xs font-bold tabular-nums text-baeruri-pink">{getDday(event.date)}</span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-semibold text-baeruri-pink">토요일 정모</p>
              {isMixedMeeting ? <MixedMeetingBadge /> : null}
            </div>
            <h1 className="font-baeruri-display mt-1 break-keep text-[25px] min-[768px]:text-[29px]">{event.title || "TEAM BAERURI 정모"}</h1>
            <p className="mt-2 break-keep text-sm leading-6 text-baeruri-secondary">{formatDate(event.date)} · {event.start}–{event.end} · {event.place || "장소 확인 중"}</p>
          </div>
        </div>
      </header>

      <nav aria-label="정모 상세 메뉴" className="sticky top-0 z-20 -mx-4 overflow-x-auto border-b border-baeruri-border bg-baeruri-background px-4 min-[1200px]:mx-0 min-[1200px]:px-0">
        <div className="flex min-w-max min-[600px]:min-w-0">
          {tabs.map((tab) => (
            <button key={tab} type="button" onClick={() => tab === "채팅" && onOpenChat ? onOpenChat(event.id) : setActiveTab(tab)} aria-current={activeTab === tab ? "page" : undefined} className={`relative min-h-14 min-w-[76px] flex-1 px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink ${activeTab === tab ? "text-baeruri-pink after:absolute after:inset-x-4 after:bottom-0 after:h-0.5 after:bg-baeruri-pink" : "text-baeruri-muted hover:text-baeruri-text"}`}>
              {tab}
            </button>
          ))}
        </div>
      </nav>

      <div className="pt-6">
        {activeTab === "참가자" && <ParticipantsTab event={event} participants={participants} onNavigate={onNavigate} canManage={canManage} attendanceManage={attendanceManage} participantQueue={participantQueue} statusMessage={participantStatusMessage} setStatusMessage={setParticipantStatusMessage} />}
        {activeTab === "게임" && <LiveCourt members={members} events={[event]} votes={votes} attendance={attendance} embedded canManage={canManage} canMutate={canMutate} viewerMemberId={viewerMemberId} currentMember={currentMember} onUpdateCourtCount={onUpdateCourtCount} />}
        {activeTab === "기록" && <RecordsTab results={eventResults} directory={matchHistory} serverMode={Boolean(currentMember?.supabaseMember)} />}
        {activeTab === "결과" && <ResultsTab results={eventResults} participants={participants} directory={matchHistory} serverMode={Boolean(currentMember?.supabaseMember)} />}
      </div>
    </div>
  );
}

function RecordsTab({ results, directory, serverMode }) {
  return (
    <section aria-labelledby="records-title">
      <div className="border-b border-baeruri-text pb-4"><p className="text-sm font-semibold text-baeruri-pink">경기 기록</p><h2 id="records-title" className="font-baeruri-display mt-1 text-[23px]">종료된 경기</h2></div>
      <MatchHistoryState directory={directory} serverMode={serverMode} />
      {!directory.loading && !directory.errorMessage && results.length ? <div className="space-y-4 pt-4">{results.map((game) => (
        <article key={game.id} className="rounded-[20px] border border-baeruri-border bg-white p-4">
          <div className="flex items-center justify-between gap-3"><span className="rounded-full bg-baeruri-pink-soft px-3 py-1.5 text-xs font-semibold text-baeruri-pink">{game.court} · {game.matchType || "종목 미기록"}</span><time className="text-xs text-baeruri-muted">{game.endedAtLabel || game.endedAt}</time></div>
          <div className="mt-4 grid grid-cols-[minmax(0,1fr)_56px_minmax(0,1fr)] items-center gap-2">
            <TeamSummary label="1팀" team={game.aDisplay || game.a} winner={game.winner === "A팀 승"} />
            <div className="text-center"><strong className="block text-xl font-bold tabular-nums">{formatScore(game)}</strong><span className="mt-1 block text-[11px] font-semibold text-baeruri-muted">스코어</span></div>
            <TeamSummary label="2팀" team={game.bDisplay || game.b} winner={game.winner === "B팀 승"} />
          </div>
          {game.winner && game.winner !== "무기록" ? <p className="mt-4 text-center text-xs font-semibold text-baeruri-pink">{game.winner}</p> : null}
        </article>
      ))}</div> : !directory.loading && !directory.errorMessage ? <SimpleEmpty title="아직 종료된 경기가 없어요" description="게임 탭에서 경기를 종료하면 기록이 쌓입니다." /> : null}
    </section>
  );
}

function ResultsTab({ results, participants, directory, serverMode }) {
  const standings = buildStandings(results);
  return (
    <section aria-labelledby="results-title">
      <div className="border-b border-baeruri-text pb-4"><p className="text-sm font-semibold text-baeruri-pink">정모 결과</p><h2 id="results-title" className="font-baeruri-display mt-1 text-[23px]">오늘의 경기 요약</h2></div>
      <MatchHistoryState directory={directory} serverMode={serverMode} />
      {!directory.loading && !directory.errorMessage ? <>
      <div className="grid grid-cols-3 divide-x divide-baeruri-border border-b border-baeruri-border py-5 text-center">
        <ResultMetric label="총 경기" value={results.length} /><ResultMetric label="참가자" value={participants.length} /><ResultMetric label="승패 기록" value={standings.length} />
      </div>
      {standings.length ? <div className="divide-y divide-baeruri-border">{standings.map((row, index) => (
        <div key={row.name} className="grid min-h-14 grid-cols-[24px_minmax(0,1fr)_42px_34px_34px_44px] items-center gap-1 text-sm"><span className="text-baeruri-muted">{index + 1}</span><strong className="truncate">{row.name}</strong><span className="text-center text-xs tabular-nums text-baeruri-secondary">{row.win + row.loss}경기</span><span className="text-center tabular-nums text-baeruri-secondary">{row.win}승</span><span className="text-center tabular-nums text-baeruri-secondary">{row.loss}패</span><span className="text-right text-xs font-semibold tabular-nums text-baeruri-pink">{getWinRate(row)}%</span></div>
      ))}</div> : <SimpleEmpty title="집계할 결과가 없어요" description="종료 경기의 승팀 기록을 기준으로 자동 집계합니다." />}</> : null}
    </section>
  );
}

function MatchHistoryState({ directory, serverMode }) {
  if (!serverMode) return null;
  if (directory.loading) return <p className="mt-4 rounded-2xl bg-baeruri-background px-4 py-3 text-sm text-baeruri-secondary" role="status">경기 기록을 불러오고 있어요.</p>;
  if (directory.errorMessage) return <div className="mt-4 rounded-2xl bg-baeruri-yellow px-4 py-3 text-sm text-amber-900" role="alert"><p>{directory.errorMessage}</p><button type="button" onClick={directory.refresh} className="mt-3 min-h-12 rounded-full border border-amber-300 bg-white px-4 font-semibold">다시 시도</button></div>;
  if (directory.realtimeStatus === "error") return <div className="mt-4 rounded-2xl bg-baeruri-yellow px-4 py-3 text-sm text-amber-900" role="status"><p>실시간 연결이 끊겼어요. 다시 시도하면 최신 기록을 확인할 수 있어요.</p><button type="button" onClick={directory.refresh} className="mt-3 min-h-12 rounded-full border border-amber-300 bg-white px-4 font-semibold">다시 시도</button></div>;
  return null;
}

function buildParticipants(event, members, votes, attendance, guestDetails, paused, attendanceRows = []) {
  const rows = Object.entries(votes[event?.id] || {});
  const levelMap = new Map(attendanceRows.filter((row) => String(row.meeting_id) === String(event?.id))
    .map((row) => [String(row.member_id), row.participant_level]));
  const applicationTimes = new Map(
    attendanceRows
      .filter((row) => String(row.meeting_id) === String(event?.id) && row.member_id)
      .map((row) => [String(row.member_id), Date.parse(row.created_at || "") || null]),
  );
  return rows.map(([id, vote], index) => {
    const member = members.find((item) => String(item.id) === String(id));
    const guest = guestDetails[id];
    const person = member || guest || {};
    const name = person.name ? `${person.name}${person.nick && person.nick !== person.name ? ` (${person.nick})` : ""}` : (String(id).startsWith("guest-") ? "과거 게스트" : person.nick || String(id));
    const pauseKey = member ? String(member.id) : String(id);
    return { ...person, level: levelMap.get(String(id)) || person.level, id, name, pauseKey, vote, applicationTime: applicationTimes.get(String(id)) ?? null, applicationOrder: index, guest: member ? getBaeruriMemberType(member) === "게스트" : Boolean(guest || String(id).startsWith("guest-")), attendance: attendance[`${event.id}-${id}`], paused: paused.includes(pauseKey) };
  }).filter((person) => person.vote === "참석" || person.vote === "대기신청")
    .sort((a, b) => {
      // Newer attendance requests appear on top. Keep waiting applications separate.
      if (a.vote !== b.vote) return a.vote === "참석" ? -1 : 1;
      if (a.applicationTime != null && b.applicationTime != null && a.applicationTime !== b.applicationTime) return b.applicationTime - a.applicationTime;
      // For older locally stored records with no timestamps, retain their insertion order.
      return a.applicationOrder - b.applicationOrder;
    });
}

function resolveGameTeam(team, members, guestDetails) {
  return (team || []).map((identity) => {
    const member = members.find((item) => String(item.id) === String(identity) || item.name === identity || item.nick === identity);
    return member ? getMemberDisplayName(member) : getGuestDisplayName(identity, guestDetails);
  });
}

function buildStandings(results) {
  const map = new Map();
  const ensure = (name) => { if (!map.has(name)) map.set(name, { name, win: 0, loss: 0 }); return map.get(name); };
  results.forEach((game) => {
    const aWon = game.winner === "A팀 승";
    const bWon = game.winner === "B팀 승";
    (game.a || []).forEach((name) => { const row = ensure(name); if (aWon) row.win += 1; if (bWon) row.loss += 1; });
    (game.b || []).forEach((name) => { const row = ensure(name); if (bWon) row.win += 1; if (aWon) row.loss += 1; });
  });
  return [...map.values()].sort((a, b) => b.win - a.win || a.loss - b.loss);
}

function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || ""));
}
function MixedMeetingBadge() { return <span className="shrink-0 rounded-full bg-baeruri-pink-soft px-2.5 py-1 text-[11px] font-bold text-baeruri-pink">혼복데이</span>; }

function ResultMetric({ label, value }) { return <div><strong className="block text-xl tabular-nums">{value}</strong><span className="mt-1 block text-xs text-baeruri-secondary">{label}</span></div>; }
function TeamSummary({ label, team, winner }) { return <div className={`min-w-0 rounded-2xl p-3 ${winner ? "bg-baeruri-pink-soft" : "bg-baeruri-background"}`}><span className="text-[11px] font-semibold text-baeruri-muted">{label}</span><strong className="mt-2 block break-keep text-sm leading-6">{formatTeam(team)}</strong></div>; }
function SimpleEmpty({ title, description }) { return <div className="py-10 text-center"><p className="font-baeruri-display text-xl">{title}</p><p className="mt-2 text-sm text-baeruri-secondary">{description}</p></div>; }
function formatTeam(team) { return Array.isArray(team) && team.length ? team.join(" · ") : "기록 없음"; }
function formatScore(game) { return Number.isFinite(game.scoreA) && Number.isFinite(game.scoreB) ? `${game.scoreA} : ${game.scoreB}` : "—"; }
function getWinRate(row) { const total = row.win + row.loss; return total ? Math.round((row.win / total) * 100) : 0; }
function formatDate(value) { const date = new Date(`${value}T00:00:00`); return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("ko-KR", { month: "long", day: "numeric", weekday: "short" }); }
function getDday(value) { const target = new Date(`${value}T00:00:00`); const today = new Date(); today.setHours(0, 0, 0, 0); const diff = Math.ceil((target.getTime() - today.getTime()) / 86400000); return diff === 0 ? "D-DAY" : diff > 0 ? `D-${diff}` : `D+${Math.abs(diff)}`; }

