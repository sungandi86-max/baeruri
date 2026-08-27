import React, { useMemo, useState } from "react";
import { Button } from "../../ui/Button";
import { EmptyState } from "../../ui/EmptyState";
import { buildGroupRoundRobin, buildKnockoutRound, makeGroupCodes, MATCH_STATUS_LABELS } from "../../../utils/tournaments";

export function TournamentSchedule({ tournament, teams, matches, canManage, canMutate, saving, onReplaceGroupMatches, onReplaceKnockoutMatches }) {
  const [selectedTeamIds, setSelectedTeamIds] = useState([]);
  const [message, setMessage] = useState("");
  const teamMap = useMemo(() => new Map(teams.map((team) => [team.id, team])), [teams]);
  const supportsGroups = tournament.format !== "tournament";
  const supportsKnockout = tournament.format !== "group_league";
  const groupMatches = matches.filter((match) => match.stage === "group");
  const knockoutMatches = matches.filter((match) => match.stage === "knockout");

  const createGroups = async () => {
    const groupCodes = makeGroupCodes(tournament.group_count);
    if (teams.some((team) => !groupCodes.includes(team.group_code))) return setMessage("현재 조 개수에 맞게 팀을 다시 편성해주세요.");
    const undersizedGroups = groupCodes.filter((code) => teams.filter((team) => team.group_code === code).length < 2);
    if (undersizedGroups.length) return setMessage(`${undersizedGroups.join("·")}조에 팀을 2팀 이상 편성해주세요.`);
    const payload = buildGroupRoundRobin(teams, tournament.court_count);
    if (!payload.length) return setMessage("조별 경기표를 만들려면 각 조에 2팀 이상이 필요해요.");
    const result = await onReplaceGroupMatches(payload);
    setMessage(result.ok ? `조별 풀리그 ${payload.length}경기를 만들었어요.` : result.message);
  };
  const createKnockout = async () => {
    if (![2, 4, 8, 16].includes(selectedTeamIds.length)) return setMessage("본선 진출팀은 2·4·8·16팀 중 하나로 선택해주세요.");
    const payload = buildKnockoutRound(selectedTeamIds, tournament.court_count);
    const result = await onReplaceKnockoutMatches(payload);
    setMessage(result.ok ? `${getRoundLabel(selectedTeamIds.length)} ${payload.length}경기를 만들었어요.` : result.message);
  };

  return (
    <div className="space-y-5">
      {canManage ? (
        <section className="baeruri-panel p-5 sm:p-6">
          <div className="grid gap-5 lg:grid-cols-2">
            {supportsGroups ? <ActionBlock eyebrow="조별리그" title="조별 풀리그 경기표" description="각 조 안의 모든 팀이 한 번씩 만납니다." button="조별 경기표 생성" disabled={!canMutate || saving || teams.some((team) => !team.group_code)} onClick={createGroups} /> : null}
            {supportsKnockout ? (
              <div className="rounded-[20px] bg-baeruri-background p-4 sm:p-5">
                <p className="text-xs font-semibold text-baeruri-pink">본선</p><h3 className="mt-1 font-semibold">진출팀 선택</h3>
                <p className="mt-2 text-sm leading-6 text-baeruri-secondary">현재 선택한 팀으로 16강·8강·4강 또는 결승 한 라운드를 만듭니다.</p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">{teams.map((team) => <label key={team.id} className="flex min-h-11 items-center gap-2 rounded-xl bg-white px-3 text-sm"><input type="checkbox" checked={selectedTeamIds.includes(team.id)} onChange={(event) => setSelectedTeamIds((current) => event.target.checked ? [...current, team.id] : current.filter((id) => id !== team.id))} /><span className="truncate">{team.group_code ? `${team.group_code}조 · ` : ""}{team.team_name}</span></label>)}</div>
                <Button className="mt-4 w-full" disabled={!canMutate || saving} onClick={createKnockout}>본선 첫 라운드 생성</Button>
              </div>
            ) : null}
          </div>
          {message ? <p className="mt-4 rounded-2xl bg-baeruri-mint px-4 py-3 text-sm text-baeruri-secondary" role="status">{message}</p> : null}
        </section>
      ) : null}

      {!matches.length ? <EmptyState title="아직 생성된 경기표가 없어요." desc="운영진이 팀과 대회 방식에 맞춰 전체 경기표를 준비합니다." /> : (
        <section className="baeruri-panel overflow-hidden">
          <div className="border-b border-baeruri-border px-5 py-5 sm:px-6"><h2 className="font-baeruri-display text-[20px]">전체 경기표</h2><p className="mt-1 text-sm text-baeruri-secondary">조별 {groupMatches.length}경기 · 본선 {knockoutMatches.length}경기</p></div>
          <div className="hidden grid-cols-[70px_90px_1fr_72px_84px] gap-3 bg-baeruri-background px-5 py-3 text-xs font-semibold text-baeruri-secondary min-[900px]:grid"><span>경기</span><span>구분</span><span>대진</span><span>코트</span><span>상태</span></div>
          <div className="divide-y divide-baeruri-border">{matches.map((match) => <ScheduleRow key={match.id} match={match} teamMap={teamMap} />)}</div>
        </section>
      )}
    </div>
  );
}

function ActionBlock({ eyebrow, title, description, button, disabled, onClick }) { return <div className="rounded-[20px] bg-baeruri-pink-soft p-4 sm:p-5"><p className="text-xs font-semibold text-baeruri-pink">{eyebrow}</p><h3 className="mt-1 font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-baeruri-secondary">{description}</p><Button className="mt-4 w-full" disabled={disabled} onClick={onClick}>{button}</Button></div>; }
function ScheduleRow({ match, teamMap }) { const section = match.stage === "group" ? `${match.group_code}조` : getRoundLabel(2 ** Number(match.round_number || 1)); return <article className="grid gap-2 px-5 py-4 text-sm min-[900px]:grid-cols-[70px_90px_1fr_72px_84px] min-[900px]:items-center min-[900px]:gap-3"><strong>#{match.match_number}</strong><span className="text-baeruri-secondary">{section}</span><p className="font-semibold">{teamMap.get(match.team_a_id)?.team_name || "팀 A"} <span className="px-1 text-baeruri-muted">vs</span> {teamMap.get(match.team_b_id)?.team_name || "팀 B"}</p><span>{match.court_number}코트</span><span className="w-fit rounded-full bg-baeruri-background px-2 py-1 text-xs font-semibold">{MATCH_STATUS_LABELS[match.status] || match.status}</span></article>; }
function getRoundLabel(teamCount) { if (teamCount === 2) return "결승"; return `${teamCount}강`; }
