import React, { useMemo, useState } from "react";
import { Button } from "../../ui/Button";
import { EmptyState } from "../../ui/EmptyState";

export function TournamentOperations({ tournament, teams, matches, canManage, canMutate, saving, onSetMatchState }) {
  const [scores, setScores] = useState({});
  const [message, setMessage] = useState("");
  const teamMap = useMemo(() => new Map(teams.map((team) => [team.id, team])), [teams]);
  const playing = matches.filter((match) => match.status === "playing");
  const waiting = matches.filter((match) => match.status === "waiting");
  const courts = Array.from({ length: tournament.court_count }, (_, index) => ({ number: index + 1, match: playing.find((item) => Number(item.court_number) === index + 1) || null }));

  const act = async (matchId, status) => {
    const values = scores[matchId] || {};
    const scoreA = status === "finished" ? Number(values.a) : null;
    const scoreB = status === "finished" ? Number(values.b) : null;
    if (status === "finished" && (!Number.isInteger(scoreA) || !Number.isInteger(scoreB) || scoreA < 0 || scoreB < 0)) return setMessage("두 팀의 점수를 0 이상의 숫자로 입력해주세요.");
    if (status === "finished" && scoreA === scoreB) return setMessage("동점은 입력할 수 없어요.");
    const result = await onSetMatchState(matchId, status, scoreA, scoreB);
    setMessage(result.ok ? status === "playing" ? "경기를 시작했어요." : status === "finished" ? "점수와 경기 결과를 저장했어요." : "경기를 취소했어요." : result.message);
  };

  if (!matches.length) return <EmptyState title="운영할 경기표가 없어요." desc="경기표 단계에서 대진을 먼저 생성해주세요." />;
  return (
    <div className="space-y-5">
      <section>
        <div className="mb-3 px-1"><p className="text-xs font-semibold text-baeruri-pink">현재 경기</p><h2 className="font-baeruri-display mt-1 text-[20px]">코트 운영</h2></div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{courts.map((court) => <CourtCard key={court.number} court={court} teamMap={teamMap} scores={scores} setScores={setScores} canManage={canManage} canMutate={canMutate} saving={saving} onAct={act} />)}</div>
      </section>
      {message ? <p className="rounded-2xl bg-baeruri-mint px-4 py-3 text-sm text-baeruri-secondary" role="status">{message}</p> : null}
      <section className="baeruri-panel overflow-hidden">
        <div className="border-b border-baeruri-border px-5 py-5"><h2 className="font-baeruri-display text-[20px]">다음 경기</h2><p className="mt-1 text-sm text-baeruri-secondary">대기 {waiting.length}경기</p></div>
        {!waiting.length ? <div className="p-5 text-sm text-baeruri-muted">준비된 다음 경기가 없어요.</div> : <div className="divide-y divide-baeruri-border">{waiting.map((match) => <WaitingMatch key={match.id} match={match} teamMap={teamMap} canManage={canManage} canMutate={canMutate} saving={saving} onAct={act} />)}</div>}
      </section>
    </div>
  );
}

function CourtCard({ court, teamMap, scores, setScores, canManage, canMutate, saving, onAct }) {
  const match = court.match;
  return <article className="baeruri-panel min-h-52 p-5"><div className="flex items-center justify-between"><h3 className="font-baeruri-display text-[19px]">{court.number}코트</h3><span className={`rounded-full px-3 py-1 text-xs font-semibold ${match ? "bg-baeruri-pink-soft text-baeruri-pink-strong" : "bg-baeruri-background text-baeruri-muted"}`}>{match ? "진행 중" : "비어 있음"}</span></div>{match ? <><p className="mt-5 text-center text-base font-semibold">{teamMap.get(match.team_a_id)?.team_name}<span className="mx-2 text-baeruri-muted">vs</span>{teamMap.get(match.team_b_id)?.team_name}</p><p className="mt-2 text-center text-xs text-baeruri-secondary">#{match.match_number} · {match.group_code ? `${match.group_code}조` : "본선"}</p>{canManage ? <><div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-2"><ScoreInput value={scores[match.id]?.a ?? ""} onChange={(value) => setScores((current) => ({ ...current, [match.id]: { ...current[match.id], a: value } }))} /><span className="text-baeruri-muted">:</span><ScoreInput value={scores[match.id]?.b ?? ""} onChange={(value) => setScores((current) => ({ ...current, [match.id]: { ...current[match.id], b: value } }))} /></div><div className="mt-3 flex gap-2"><Button variant="outline" className="flex-1" disabled={!canMutate || saving} onClick={() => onAct(match.id, "cancelled")}>취소</Button><Button className="flex-1" disabled={!canMutate || saving} onClick={() => onAct(match.id, "finished")}>경기 종료</Button></div></> : null}</> : <p className="mt-14 text-center text-sm text-baeruri-muted">다음 경기 시작을 기다리고 있어요.</p>}</article>;
}
function WaitingMatch({ match, teamMap, canManage, canMutate, saving, onAct }) { return <article className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-xs font-semibold text-baeruri-pink">#{match.match_number} · {match.court_number}코트</p><p className="mt-1 text-sm font-semibold">{teamMap.get(match.team_a_id)?.team_name} <span className="px-1 text-baeruri-muted">vs</span> {teamMap.get(match.team_b_id)?.team_name}</p></div>{canManage ? <Button disabled={!canMutate || saving} onClick={() => onAct(match.id, "playing")}>경기 시작</Button> : null}</article>; }
function ScoreInput({ value, onChange }) { return <input aria-label="점수" className="baeruri-input px-2 text-center text-xl font-bold" type="number" min="0" value={value} onChange={(event) => onChange(event.target.value)} />; }
