import React from "react";
import { Icon } from "../ui/Icon";

export function TournamentComingSoon() {
  const preparationSteps = [
    { title: "대회 설정", desc: "종목 · 방식 · 코트 · 점수" },
    { title: "팀 등록", desc: "사전에 확정된 파트너" },
    { title: "조 편성", desc: "A조 · B조 · C조" },
    { title: "전체 경기표", desc: "등록 팀 기준 전체 생성" },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="px-1">
        <p className="text-sm font-semibold text-baeruri-pink">연 1~2회 별도 행사</p>
        <h1 className="font-baeruri-display mt-1 text-[24px] text-baeruri-text">TEAM BAERURI 자체대회</h1>
        <p className="mt-2 max-w-2xl break-keep text-sm leading-6 text-baeruri-secondary">별도 체육관에서 사전 등록한 팀과 경기표로 운영합니다. 일반 정모의 파트너 요청이나 즉석 자동대진은 사용하지 않습니다.</p>
      </header>

      <section className="baeruri-panel overflow-hidden" aria-labelledby="tournament-setup-title">
        <div className="flex items-center gap-3 border-b border-baeruri-border px-5 py-5 sm:px-6">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-baeruri-lavender text-baeruri-secondary"><Icon name="trophy" size={24} /></span>
          <div>
            <h2 id="tournament-setup-title" className="font-baeruri-display text-[20px]">대회 준비</h2>
            <p className="mt-1 break-keep text-sm text-baeruri-secondary">대회 전에 전체 운영 구조를 확정합니다.</p>
          </div>
        </div>
        <ol className="grid divide-y divide-baeruri-border sm:grid-cols-2 sm:divide-x sm:divide-y-0 min-[1200px]:grid-cols-4">
          {preparationSteps.map((step, index) => (
            <li key={step.title} className="px-5 py-5 sm:px-6">
              <p className="text-xs font-semibold text-baeruri-pink">{index + 1}단계</p>
              <p className="mt-2 font-semibold text-baeruri-text">{step.title}</p>
              <p className="mt-1 text-xs leading-5 text-baeruri-secondary">{step.desc}</p>
            </li>
          ))}
        </ol>
      </section>

      <div className="grid gap-6 min-[1200px]:grid-cols-2">
        <section className="baeruri-panel p-5 sm:p-6" aria-labelledby="tournament-live-title">
          <p className="text-xs font-semibold text-baeruri-pink">대회 당일</p>
          <h2 id="tournament-live-title" className="font-baeruri-display mt-1 text-[20px]">코트 운영</h2>
          <ul className="mt-4 divide-y divide-baeruri-border text-sm text-baeruri-text">
            {["현재 코트별 경기", "다음 경기와 코트 배정", "점수 입력과 종료 처리"].map((item) => <li key={item} className="py-3 first:pt-0 last:pb-0">{item}</li>)}
          </ul>
        </section>
        <section className="baeruri-panel p-5 sm:p-6" aria-labelledby="tournament-result-title">
          <p className="text-xs font-semibold text-baeruri-pink">경기 이후</p>
          <h2 id="tournament-result-title" className="font-baeruri-display mt-1 text-[20px]">결과와 순위</h2>
          <ul className="mt-4 divide-y divide-baeruri-border text-sm text-baeruri-text">
            {["경기 결과 확인", "승수 · 득실차 · 득점 순위", "필요 시 본선 진행"].map((item) => <li key={item} className="py-3 first:pt-0 last:pb-0">{item}</li>)}
          </ul>
        </section>
      </div>

      <section className="rounded-[20px] bg-baeruri-sky px-5 py-5 sm:px-6" aria-label="자체대회 경기표 안내">
        <p className="font-semibold text-baeruri-text">전체 경기표는 3게임으로 제한하지 않습니다.</p>
        <p className="mt-2 break-keep text-sm leading-6 text-baeruri-secondary">대회 설정의 팀 수, 방식과 코트 수를 기준으로 필요한 전체 경기를 구성합니다. 현재는 운영 구조만 제공하며 실제 생성 알고리즘은 다음 단계에서 연결합니다.</p>
      </section>
    </div>
  );
}
