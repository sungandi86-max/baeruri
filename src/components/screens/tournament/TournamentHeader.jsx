import React from "react";
import { TOURNAMENT_STATUS_LABELS } from "../../../utils/tournaments";

export const TEAM_TOURNAMENT_STEPS = Object.freeze([
  ["settings", "설정"], ["entries", "참가자"], ["teams", "팀"], ["groups", "조"], ["schedule", "경기표"], ["operation", "운영"], ["results", "결과"],
]);
export const INDIVIDUAL_TOURNAMENT_STEPS = Object.freeze([
  ["settings", "설정"], ["entries", "참가자"], ["individualSchedule", "경기 구성"], ["operation", "운영"], ["results", "개인 순위"],
]);

export function TournamentHeader({ tournaments, selectedId, onSelect, onCreateNew, tournament, activeStep, onStepChange, availability, canManage, canViewEntries }) {
  const baseSteps = tournament?.competition_type === "individual_points" ? INDIVIDUAL_TOURNAMENT_STEPS : TEAM_TOURNAMENT_STEPS;
  const steps = canViewEntries ? baseSteps : baseSteps.filter(([key]) => key !== "entries");
  return (
    <>
      <header className="flex flex-col gap-4 px-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-baeruri-pink">연 1~2회 별도 행사</p>
          <h1 className="font-baeruri-display mt-1 text-[24px] text-baeruri-text">TEAM BAERURI 자체대회</h1>
          <p className="mt-2 max-w-2xl break-keep text-sm leading-6 text-baeruri-secondary">{tournament?.competition_type === "individual_points" ? "여러 파트너와 치른 경기 결과를 개인 점수로 합산합니다." : "사전 등록한 팀과 전체 경기표로 운영합니다."} 일반 정모의 즉석 자동대진과는 별개예요.</p>
        </div>
        {tournaments.length ? <div className="flex min-w-0 flex-col gap-2 sm:w-72"><label className="text-xs font-semibold text-baeruri-secondary">대회 선택<select className="baeruri-input mt-2" value={selectedId} onChange={(event) => onSelect(event.target.value)}>{tournaments.map((item) => <option key={item.id} value={item.id}>{item.name} · {TOURNAMENT_STATUS_LABELS[item.status] || item.status}</option>)}</select></label>{canManage ? <button type="button" className="min-h-11 rounded-xl border border-baeruri-border bg-white px-4 text-sm font-semibold text-baeruri-secondary" onClick={onCreateNew}>새 자체대회 만들기</button> : null}</div> : null}
      </header>

      <nav className="-mx-4 overflow-x-auto border-y border-baeruri-border bg-white px-4 sm:mx-0 sm:rounded-2xl sm:border" aria-label="자체대회 진행 단계">
        <div className="flex min-w-max sm:min-w-0 sm:justify-between">
          {steps.map(([key, label]) => {
            const enabled = key === "settings" || Boolean(availability[key]);
            return (
              <button key={key} type="button" disabled={!enabled} onClick={() => onStepChange(key)} className={`min-h-12 min-w-[68px] border-b-2 px-3 text-sm font-semibold transition ${activeStep === key ? "border-baeruri-pink text-baeruri-pink" : "border-transparent text-baeruri-secondary"} disabled:cursor-not-allowed disabled:opacity-35`}>
                {label}
              </button>
            );
          })}
        </div>
      </nav>

      {tournament && !canManage ? (
        <p className="rounded-2xl bg-baeruri-sky px-4 py-3 text-sm text-baeruri-secondary">회원에게는 대회 현황과 결과만 표시됩니다.</p>
      ) : null}
    </>
  );
}
