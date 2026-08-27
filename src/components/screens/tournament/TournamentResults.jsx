import React, { useMemo } from "react";
import { EmptyState } from "../../ui/EmptyState";
import { calculateTournamentStandings, groupStandings } from "../../../utils/tournaments";

export function TournamentResults({ tournament, teams, matches }) {
  const finished = matches.filter((match) => match.status === "finished");
  const standings = useMemo(() => tournament.format === "tournament" ? [] : groupStandings(teams, matches.filter((match) => match.stage === "group")), [matches, teams, tournament.format]);
  const knockout = matches.filter((match) => match.stage === "knockout");
  if (!finished.length) return <EmptyState title="아직 종료된 경기가 없어요." desc="경기 종료 후 승패와 조별 순위가 자동으로 계산됩니다." />;

  return (
    <div className="space-y-5">
      {standings.map((group) => <StandingTable key={group.code} title={`${group.code}조 순위`} rows={group.rows} />)}
      {tournament.format === "tournament" && !standings.length ? <StandingTable title="대회 성적" rows={calculateTournamentStandings(teams, matches)} /> : null}
      {knockout.length ? <KnockoutResults matches={knockout} teams={teams} /> : null}
    </div>
  );
}

function StandingTable({ title, rows }) {
  return <section className="baeruri-panel overflow-hidden"><div className="border-b border-baeruri-border px-5 py-5"><h2 className="font-baeruri-display text-[20px]">{title}</h2></div><div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead className="bg-baeruri-background text-xs text-baeruri-secondary"><tr>{["순위", "팀", "경기", "승", "패", "득점", "실점", "득실"].map((label) => <th key={label} className="px-4 py-3 font-semibold">{label}</th>)}</tr></thead><tbody className="divide-y divide-baeruri-border">{rows.map((row) => <tr key={row.team.id}><td className="px-4 py-4 font-bold text-baeruri-pink-strong">{row.rank}</td><td className="px-4 py-4 font-semibold">{row.team.team_name}</td><td className="px-4 py-4">{row.played}</td><td className="px-4 py-4">{row.wins}</td><td className="px-4 py-4">{row.losses}</td><td className="px-4 py-4">{row.scored}</td><td className="px-4 py-4">{row.conceded}</td><td className="px-4 py-4 font-semibold">{row.difference > 0 ? `+${row.difference}` : row.difference}</td></tr>)}</tbody></table></div></section>;
}

function KnockoutResults({ matches, teams }) {
  const teamMap = new Map(teams.map((team) => [team.id, team]));
  const sorted = [...matches].sort((a, b) => Number(b.round_number) - Number(a.round_number) || Number(a.bracket_position) - Number(b.bracket_position));
  const completedFinal = sorted.find((match) => match.status === "finished" && Number(match.round_number) === 1);
  return <section className="baeruri-panel p-5 sm:p-6"><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-semibold text-baeruri-pink">본선</p><h2 className="font-baeruri-display mt-1 text-[20px]">브래킷 결과</h2></div>{completedFinal ? <span className="rounded-full bg-baeruri-yellow px-3 py-1 text-sm font-semibold">우승 · {teamMap.get(completedFinal.winner_team_id)?.team_name}</span> : null}</div><div className="mt-5 grid gap-3 md:grid-cols-2">{sorted.map((match) => <article key={match.id} className="rounded-2xl border border-baeruri-border p-4"><p className="text-xs font-semibold text-baeruri-secondary">{roundLabel(match.round_number)} · #{match.match_number}</p><div className="mt-3 space-y-2"><ResultTeam name={teamMap.get(match.team_a_id)?.team_name} score={match.team_a_score} winner={match.winner_team_id === match.team_a_id} /><ResultTeam name={teamMap.get(match.team_b_id)?.team_name} score={match.team_b_score} winner={match.winner_team_id === match.team_b_id} /></div></article>)}</div></section>;
}
function ResultTeam({ name, score, winner }) { return <div className={`flex items-center justify-between rounded-xl px-3 py-2 text-sm ${winner ? "bg-baeruri-pink-soft font-semibold text-baeruri-pink-strong" : "bg-baeruri-background"}`}><span>{name || "미정"}</span><strong>{score ?? "—"}</strong></div>; }
function roundLabel(roundNumber) { const count = 2 ** Number(roundNumber || 1); return count === 2 ? "결승" : `${count}강`; }
