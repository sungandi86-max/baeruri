import React, { useMemo, useState } from "react";
import { Button } from "../../ui/Button";
import { assignBalancedGroups, makeGroupCodes } from "../../../utils/tournaments";

export function TournamentGroups({ tournament, teams, canManage, canMutate, saving, onUpdateGroups }) {
  const [message, setMessage] = useState("");
  const codes = useMemo(() => makeGroupCodes(tournament.group_count), [tournament.group_count]);
  const groups = useMemo(() => codes.map((code) => ({ code, teams: teams.filter((team) => team.group_code === code) })), [codes, teams]);
  const outOfRangeTeams = teams.filter((team) => !codes.includes(team.group_code));

  const saveAutoGroups = async () => {
    const result = await onUpdateGroups(assignBalancedGroups(teams, tournament.group_count));
    setMessage(result.ok ? "팀 수와 시드를 고려해 조를 균등 편성했어요." : result.message);
  };
  const changeGroup = async (team, groupCode) => {
    const result = await onUpdateGroups([{ ...team, group_code: groupCode }]);
    setMessage(result.ok ? `${team.team_name} 팀을 ${groupCode}조로 옮겼어요.` : result.message);
  };

  return (
    <section className="space-y-5">
      <div className="baeruri-panel flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div><p className="text-xs font-semibold text-baeruri-pink">{tournament.group_count}개 조</p><h2 className="font-baeruri-display mt-1 text-[20px]">조 편성</h2><p className="mt-2 text-sm text-baeruri-secondary">팀 수 차이를 1팀 이하로 맞추고 같은 시드가 몰리지 않도록 배치합니다.</p></div>
        {canManage ? <Button disabled={!canMutate || saving || teams.length < 2} onClick={saveAutoGroups}>자동 균등 편성</Button> : null}
      </div>
      {message ? <p className="rounded-2xl bg-baeruri-mint px-4 py-3 text-sm text-baeruri-secondary" role="status">{message}</p> : null}
      {outOfRangeTeams.length ? <p className="rounded-2xl bg-baeruri-yellow px-4 py-3 text-sm text-baeruri-secondary">현재 조 개수에 맞지 않는 팀이 {outOfRangeTeams.length}팀 있어요. 자동 균등 편성으로 다시 배정해주세요.</p> : null}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {groups.map((group) => (
          <article key={group.code} className="baeruri-panel p-5">
            <div className="flex items-center justify-between"><h3 className="font-baeruri-display text-[19px]">{group.code}조</h3><span className="rounded-full bg-baeruri-pink-soft px-3 py-1 text-xs font-semibold text-baeruri-pink-strong">{group.teams.length}팀</span></div>
            <div className="mt-4 divide-y divide-baeruri-border">{group.teams.length ? group.teams.map((team) => <div key={team.id} className="flex min-h-14 items-center justify-between gap-3 py-2"><div className="min-w-0"><p className="truncate text-sm font-semibold">{team.team_name}</p><p className="truncate text-xs text-baeruri-secondary">{team.player1} · {team.player2}</p></div>{canManage ? <select aria-label={`${team.team_name} 조 변경`} className="min-h-11 rounded-xl border border-baeruri-border bg-white px-2 text-sm" value={team.group_code || ""} disabled={!canMutate || saving} onChange={(event) => void changeGroup(team, event.target.value)}>{codes.map((code) => <option key={code} value={code}>{code}조</option>)}</select> : null}</div>) : <p className="py-6 text-center text-sm text-baeruri-muted">배정된 팀이 없어요.</p>}</div>
          </article>
        ))}
      </div>
    </section>
  );
}
