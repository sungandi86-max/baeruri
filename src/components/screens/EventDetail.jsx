import React, { useMemo, useState } from "react";
import { useLocalStorageState } from "../../hooks/useLocalStorage";
import { Icon } from "../ui/Icon";
import { LiveCourt } from "./LiveCourt";
import { getMemberDisplayName } from "../../utils/identity";
import { getGuestDisplayName } from "../../utils/guest";
import { getBaeruriMemberType } from "../../utils/baeruriFees";

const tabs = ["참가자", "게임", "기록", "결과"];
const avatarTones = ["bg-baeruri-pink-soft", "bg-baeruri-lavender", "bg-baeruri-sky", "bg-baeruri-mint", "bg-baeruri-yellow"];

export function EventDetail({ event, members, votes, attendance, onNavigate, onBack, onUpdateCourtCount = null, initialTab = "참가자", canManage = false, viewerMemberId = null, currentMember = null }) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [guestDetails] = useLocalStorageState("funcock-guest-details", {});
  const [gameResults] = useLocalStorageState("funcock-game-results", []);
  const [paused, setPaused] = useLocalStorageState("funcock-paused", []);
  const isMixedMeeting = event?.meetingType === "mixed";

  const participants = useMemo(() => buildParticipants(event, members, votes, attendance, guestDetails, paused), [event, members, votes, attendance, guestDetails, paused]);
  const eventResults = useMemo(() => gameResults
    .filter((game) => String(game.eventId) === String(event?.id))
    .map((game) => ({ ...game, a: resolveGameTeam(game.a, members, guestDetails), b: resolveGameTeam(game.b, members, guestDetails) })), [gameResults, event, members, guestDetails]);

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

      <nav aria-label="정모 상세 메뉴" className="sticky top-0 z-20 -mx-4 grid grid-cols-4 border-b border-baeruri-border bg-baeruri-background px-4 min-[1200px]:mx-0 min-[1200px]:px-0">
        {tabs.map((tab) => (
          <button key={tab} type="button" onClick={() => setActiveTab(tab)} aria-current={activeTab === tab ? "page" : undefined} className={`relative min-h-14 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink ${activeTab === tab ? "text-baeruri-pink after:absolute after:inset-x-4 after:bottom-0 after:h-0.5 after:bg-baeruri-pink" : "text-baeruri-muted hover:text-baeruri-text"}`}>
            {tab}
          </button>
        ))}
      </nav>

      <div className="pt-6">
        {activeTab === "참가자" && <ParticipantsTab event={event} participants={participants} onNavigate={onNavigate} setPaused={setPaused} canManage={canManage} />}
        {activeTab === "게임" && <LiveCourt members={members} events={[event]} votes={votes} attendance={attendance} embedded canManage={canManage} viewerMemberId={viewerMemberId} currentMember={currentMember} onUpdateCourtCount={onUpdateCourtCount} />}
        {activeTab === "기록" && <RecordsTab results={eventResults} />}
        {activeTab === "결과" && <ResultsTab results={eventResults} participants={participants} />}
      </div>
    </div>
  );
}

function ParticipantsTab({ event, participants, onNavigate, setPaused, canManage }) {
  const attending = participants.filter((person) => person.vote === "참석").length;
  const checkedIn = participants.filter((person) => person.attendance === "출석").length;
  const resting = participants.filter((person) => person.paused).length;
  return (
    <section aria-labelledby="participants-title">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-baeruri-text pb-4">
        <div>
          <p className="text-sm font-semibold text-baeruri-pink">{canManage ? "참석 관리" : "참석 현황"}</p>
          <h2 id="participants-title" className="font-baeruri-display mt-1 text-[23px]">참가자 {attending}명</h2>
          <p className="mt-1 text-xs text-baeruri-secondary">출석 {checkedIn} · 휴식 {resting} · 정원 {event.capacity || "미정"}</p>
        </div>
        {canManage ? <div className="flex gap-2">
          <button type="button" onClick={() => onNavigate("참석투표")} className="min-h-12 rounded-2xl border border-baeruri-border bg-white px-4 text-sm font-semibold text-baeruri-text">참석 신청</button>
          <button type="button" onClick={() => onNavigate("참석관리")} className="min-h-12 rounded-2xl bg-baeruri-pink px-4 text-sm font-semibold text-white">정모 참석자 관리</button>
        </div> : null}
      </div>
      {participants.length ? (
        <div className="divide-y divide-baeruri-border">
          {participants.map((person, index) => <ParticipantRow key={person.id} person={person} index={index} setPaused={setPaused} canManage={canManage} />)}
        </div>
      ) : (
        <div className="flex items-center gap-5 py-8">
          <img src="/brand/baeruri-bear.png" alt="TEAM BAERURI 곰돌이 캐릭터" width="800" height="800" className="h-20 w-20 object-contain" />
          <div><p className="font-baeruri-display text-xl">아직 참가자가 없어요</p><p className="mt-1 text-sm text-baeruri-secondary">참석 신청을 받으면 이곳에 표시됩니다.</p></div>
        </div>
      )}
    </section>
  );
}

function ParticipantRow({ person, index, setPaused, canManage }) {
  const image = person.profileImage || person.avatarUrl || person.imageUrl || person.avatar;
  const togglePaused = () => setPaused((current) => current.includes(person.pauseKey) ? current.filter((name) => name !== person.pauseKey) : [...current, person.pauseKey]);
  return (
    <article className="flex min-h-[76px] items-center gap-3 py-3">
      {image ? <img src={image} alt={`${person.name} 프로필`} width="88" height="88" className="h-11 w-11 rounded-full object-cover" /> : <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold text-baeruri-secondary ${avatarTones[index % avatarTones.length]}`}>{String(person.name || "배").slice(0, 1)}</span>}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <strong className="truncate text-sm">{person.name}</strong>
          {person.guest && <StatusBadge tone="lavender">게스트</StatusBadge>}
          {person.paused && <StatusBadge tone="yellow">휴식</StatusBadge>}
        </div>
        <p className="mt-1 text-xs text-baeruri-secondary">{person.level || "급수 미정"} · {person.attendance === "출석" ? "현장 출석" : person.vote === "참석" ? "참석 확정" : person.vote === "대기신청" ? "대기" : "상태 확인"}</p>
      </div>
      {canManage ? <button type="button" onClick={togglePaused} aria-label={`${person.name} ${person.paused ? "복귀" : "휴식"} 처리`} className={`min-h-12 shrink-0 rounded-full px-4 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink ${person.paused ? "bg-baeruri-lavender text-baeruri-secondary" : "bg-baeruri-pink-soft text-baeruri-pink"}`}>{person.paused ? "복귀" : "휴식"}</button> : null}
    </article>
  );
}

function RecordsTab({ results }) {
  return (
    <section aria-labelledby="records-title">
      <div className="border-b border-baeruri-text pb-4"><p className="text-sm font-semibold text-baeruri-pink">경기 기록</p><h2 id="records-title" className="font-baeruri-display mt-1 text-[23px]">종료된 경기</h2></div>
      {results.length ? <div className="space-y-4 pt-4">{results.map((game) => (
        <article key={game.id} className="rounded-[20px] border border-baeruri-border bg-white p-4">
          <div className="flex items-center justify-between gap-3"><span className="rounded-full bg-baeruri-pink-soft px-3 py-1.5 text-xs font-semibold text-baeruri-pink">{game.court} · {game.matchType || "종목 미기록"}</span><time className="text-xs text-baeruri-muted">{game.endedAt}</time></div>
          <div className="mt-4 grid grid-cols-[minmax(0,1fr)_56px_minmax(0,1fr)] items-center gap-2">
            <TeamSummary label="1팀" team={game.a} winner={game.winner === "A팀 승"} />
            <div className="text-center"><strong className="block text-xl font-bold tabular-nums">{formatScore(game)}</strong><span className="mt-1 block text-[11px] font-semibold text-baeruri-muted">스코어</span></div>
            <TeamSummary label="2팀" team={game.b} winner={game.winner === "B팀 승"} />
          </div>
          {game.winner && game.winner !== "무기록" ? <p className="mt-4 text-center text-xs font-semibold text-baeruri-pink">{game.winner}</p> : null}
        </article>
      ))}</div> : <SimpleEmpty title="아직 종료된 경기가 없어요" description="게임 탭에서 경기를 종료하면 기록이 쌓입니다." />}
    </section>
  );
}

function ResultsTab({ results, participants }) {
  const standings = buildStandings(results);
  return (
    <section aria-labelledby="results-title">
      <div className="border-b border-baeruri-text pb-4"><p className="text-sm font-semibold text-baeruri-pink">정모 결과</p><h2 id="results-title" className="font-baeruri-display mt-1 text-[23px]">오늘의 경기 요약</h2></div>
      <div className="grid grid-cols-3 divide-x divide-baeruri-border border-b border-baeruri-border py-5 text-center">
        <ResultMetric label="총 경기" value={results.length} /><ResultMetric label="참가자" value={participants.length} /><ResultMetric label="승패 기록" value={standings.length} />
      </div>
      {standings.length ? <div className="divide-y divide-baeruri-border">{standings.map((row, index) => (
        <div key={row.name} className="grid min-h-14 grid-cols-[24px_minmax(0,1fr)_42px_34px_34px_44px] items-center gap-1 text-sm"><span className="text-baeruri-muted">{index + 1}</span><strong className="truncate">{row.name}</strong><span className="text-center text-xs tabular-nums text-baeruri-secondary">{row.win + row.loss}경기</span><span className="text-center tabular-nums text-baeruri-secondary">{row.win}승</span><span className="text-center tabular-nums text-baeruri-secondary">{row.loss}패</span><span className="text-right text-xs font-semibold tabular-nums text-baeruri-pink">{getWinRate(row)}%</span></div>
      ))}</div> : <SimpleEmpty title="집계할 결과가 없어요" description="종료 경기의 승팀 기록을 기준으로 자동 집계합니다." />}
    </section>
  );
}

function buildParticipants(event, members, votes, attendance, guestDetails, paused) {
  const rows = Object.entries(votes[event?.id] || {});
  return rows.map(([id, vote]) => {
    const member = members.find((item) => String(item.id) === String(id));
    const guest = guestDetails[id];
    const person = member || guest || {};
    const name = person.name ? `${person.name}${person.nick && person.nick !== person.name ? ` (${person.nick})` : ""}` : (String(id).startsWith("guest-") ? "과거 게스트" : person.nick || String(id));
    const pauseKey = member ? String(member.id) : String(id);
    return { ...person, id, name, pauseKey, vote, guest: member ? getBaeruriMemberType(member) === "게스트" : Boolean(guest || String(id).startsWith("guest-")), attendance: attendance[`${event.id}-${id}`], paused: paused.includes(pauseKey) };
  }).filter((person) => person.vote === "참석" || person.vote === "대기신청");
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

function StatusBadge({ children, tone }) {
  const tones = { lavender: "bg-baeruri-lavender text-baeruri-secondary", yellow: "bg-baeruri-yellow text-amber-700" };
  return <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${tones[tone]}`}>{children}</span>;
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
