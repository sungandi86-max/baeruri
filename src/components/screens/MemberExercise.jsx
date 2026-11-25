import React, { useMemo } from "react";
import { useParticipation } from "../../hooks/useParticipation";
import { ParticipationPanel } from "../ui/ParticipationPanel";
import { useMemberExerciseMatches } from "../../hooks/useMemberExerciseMatches";
import { useLocalStorageState } from "../../hooks/useLocalStorage";
import { getMemberDisplayName } from "../../utils/identity";
import { resolveMemberExerciseRows } from "./memberExerciseRows";
import { Badge } from "../ui/Badge";
import { EmptyState } from "../ui/EmptyState";
import { Icon } from "../ui/Icon";
import { MemberAttendanceCalendar } from "./member/MemberAttendanceCalendar";

const GAME_RESULTS_STORAGE_KEY = "funcock-game-results";

export { buildMemberExerciseRows, resolveMemberExerciseRows } from "./memberExerciseRows";

export function MemberExercise({ member, events = [], members = [], gameResults: providedGameResults = null, courtMatches = [], attendanceRows = [], onOpenEvent = null }) {
  const todayKst = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
  const todaysMeeting = events.find((event) => event?.date === todayKst && ["scheduled", "open"].includes(event?.status || "scheduled"));
  const participantDirectory = useParticipation({ meetingId: todaysMeeting?.id || null, enabled: Boolean(member?.supabaseMember && todaysMeeting?.id) });
  const [storedGameResults] = useLocalStorageState(GAME_RESULTS_STORAGE_KEY, []);
  const remote = useMemberExerciseMatches({ member, events });
  const gameResults = Array.isArray(providedGameResults) ? providedGameResults : storedGameResults;
  const rows = useMemo(() => resolveMemberExerciseRows({ member, events, members, gameResults, courtMatches, remote }), [courtMatches, events, gameResults, member, members, remote]);
  const finishedCount = rows.filter((row) => row.status === "finished" || row.status === "종료").length;
  const liveCount = rows.filter((row) => row.status === "playing" || row.status === "진행중").length;
  const winCount = rows.filter((row) => row.outcome === "win").length;
  const lossCount = rows.filter((row) => row.outcome === "loss").length;
  const noRecordCount = rows.filter((row) => row.outcome === "no_record").length;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header className="border-b border-baeruri-border pb-5">
        <p className="text-sm font-semibold text-baeruri-pink">운동</p>
        <h1 className="font-baeruri-display mt-1 text-[25px]">내 경기</h1>
        <p className="mt-2 break-keep text-sm leading-6 text-baeruri-secondary">{getMemberDisplayName(member)}님의 정모 경기 기록을 모아 보여줘요.</p>
      </header>

      {member?.supabaseMember ? <MemberAttendanceCalendar events={events} attendanceRows={attendanceRows} memberId={member.id} onOpenEvent={onOpenEvent} /> : null}

      {todaysMeeting && member?.supabaseMember ? (
        <section aria-label="내 휴식 및 운동 종료">
          <ParticipationPanel directory={participantDirectory} memberId={member.id} />
        </section>
      ) : null}

      <section className="baeruri-panel p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-baeruri-lavender text-violet-700">
            <Icon name="activity" size={21} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-baeruri-pink">이번 기록</p>
            <h2 className="font-baeruri-display mt-1 text-[21px]">경기 요약</h2>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
              <ExerciseMetric label="종료 경기" value={`${finishedCount}경기`} />
              <ExerciseMetric label="진행 경기" value={`${liveCount}경기`} />
              <ExerciseMetric label="승리" value={`${winCount}경기`} />
              <ExerciseMetric label="패배" value={`${lossCount}경기`} />
              <ExerciseMetric label="무기록" value={`${noRecordCount}경기`} />
            </div>
          </div>
        </div>
      </section>

      <section className="baeruri-panel overflow-hidden">
        <div className="border-b border-baeruri-border p-5">
          <p className="text-sm font-semibold text-baeruri-pink">최근 경기</p>
          <h2 className="font-baeruri-display mt-1 text-[21px]">정모에서 뛴 경기</h2>
        </div>
        {remote.loading ? (
          <p className="p-5 text-sm text-baeruri-secondary" role="status">경기 기록을 불러오고 있어요.</p>
        ) : remote.errorMessage ? (
          <div className="mx-5 mt-5 rounded-2xl bg-baeruri-yellow px-4 py-3 text-sm text-amber-900" role="alert"><p>{remote.errorMessage}</p><button type="button" onClick={remote.refresh} className="mt-3 min-h-12 rounded-full border border-amber-300 bg-white px-4 font-semibold">다시 시도</button></div>
        ) : null}
        {!remote.loading && rows.length === 0 ? (
          <div className="p-5"><EmptyState title="아직 표시할 경기 기록이 없어요" desc="정모 경기 운영에서 기록된 내 경기가 여기에 표시돼요." /></div>
        ) : !remote.loading && !remote.errorMessage ? (
          <div className="divide-y divide-baeruri-border">
            {rows.slice(0, 12).map((row) => <ExerciseGameRow key={row.id} row={row} />)}
          </div>
        ) : null}
      </section>
    </div>
  );
}

function ExerciseMetric({ label, value }) {
  return <div className="rounded-[18px] bg-baeruri-background p-4"><p className="text-xs text-baeruri-secondary">{label}</p><strong className="mt-1 block text-lg tabular-nums">{value}</strong></div>;
}

function ExerciseGameRow({ row }) {
  return (
    <article className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <strong className="block truncate">{row.title}</strong>
          <p className="mt-1 text-xs text-baeruri-secondary">{[row.date, row.court].filter(Boolean).join(" · ")}</p>
        </div>
        <Badge tone={row.status === "종료" || row.status === "finished" ? "green" : row.status === "진행중" || row.status === "playing" ? "pink" : "blue"}>{row.result || row.status}</Badge>
      </div>
      <p className="mt-3 break-keep text-sm text-baeruri-secondary">{row.summary}</p>
    </article>
  );
}
