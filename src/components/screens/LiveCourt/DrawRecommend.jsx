import React from "react";
import { Card, CardContent } from "../../ui/Card";
import { Button } from "../../ui/Button";
import { Badge } from "../../ui/Badge";
import { EmptyState } from "../../ui/EmptyState";

export function DrawRecommend({ next, activeQueue, currentCourtPlayers, partnerRequests, partnerA, setPartnerA, partnerB, setPartnerB, addPartnerRequest, removePartnerRequest, startGame, displayName, displayTeam, teamScore, getGender, matchType, supportBeginner, nextHasUnknownGuestGender }) {
  return (
    <>
      <Card className="rounded-3xl border-slate-100 shadow-sm">
        <CardContent className="p-6">
          <p className="text-sm font-bold text-sky-700">파트너 요청</p>
          <h3 className="mb-4 text-xl font-black">대회 준비 조합 고정</h3>
          <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto]">
            <select value={partnerA} onChange={(e) => setPartnerA(e.target.value)} className="rounded-2xl border border-slate-200 bg-white p-3 text-sm outline-none"><option value="">선수 1 선택</option>{activeQueue.map((name) => <option key={name} value={name}>{displayName(name)}</option>)}</select>
            <select value={partnerB} onChange={(e) => setPartnerB(e.target.value)} className="rounded-2xl border border-slate-200 bg-white p-3 text-sm outline-none"><option value="">선수 2 선택</option>{activeQueue.map((name) => <option key={name} value={name}>{displayName(name)}</option>)}</select>
            <Button onClick={addPartnerRequest} className="rounded-2xl bg-slate-950 text-white">요청 등록</Button>
          </div>
          {partnerRequests.length === 0 ? (
            <p className="mt-4 text-sm text-slate-400">등록된 파트너 요청이 없습니다.</p>
          ) : (
            <div className="mt-4 space-y-2">
              {partnerRequests.map((request) => {
                const bothInQueue = activeQueue.includes(request.a) && activeQueue.includes(request.b);
                const bothOnCourt = currentCourtPlayers.includes(request.a) && currentCourtPlayers.includes(request.b);
                return (
                  <div key={request.id} className="flex items-center justify-between rounded-2xl bg-slate-50 p-3 text-sm">
                    <div>
                      <b>{displayName(request.a)} + {displayName(request.b)}</b>
                      <p className="text-xs text-slate-400">{bothInQueue ? "대기열에 둘 다 있음 · 우선 반영" : bothOnCourt ? "현재 경기중 · 필요 없으면 삭제 가능" : "둘 중 한 명이 대기열에 없으면 미적용"}</p>
                    </div>
                    <Button onClick={() => removePartnerRequest(request.id)} variant="outline" className="rounded-full">삭제</Button>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="rounded-3xl border-slate-100 shadow-sm">
        <CardContent className="p-6">
          <p className="text-sm font-bold text-sky-700">다음 경기 추천</p>
          <h3 className="mb-4 text-xl font-black">자동대진</h3>
          {next ? (
            <div className="rounded-2xl bg-slate-50 p-5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={next.court === "대기" ? "amber" : "green"}>{next.court === "대기" ? "코트 대기" : "추천 가능"}</Badge>
                {next.requestedPairApplied ? <Badge tone="navy">파트너 요청 적용</Badge> : null}
              </div>
              <p className="mt-3 text-sm font-bold text-slate-500">{next.court}</p>
              <div className="mt-3 grid gap-2 text-xs font-bold text-slate-500 md:grid-cols-3">
                <div className="rounded-xl bg-white p-3">연속 경기 최소화</div>
                <div className="rounded-xl bg-white p-3">최근 파트너 조합 회피</div>
                <div className="rounded-xl bg-white p-3">같은 상대 반복 회피</div>
                <div className="rounded-xl bg-white p-3">급수 밸런스 반영</div>
                <div className="rounded-xl bg-white p-3">초보 배려 {supportBeginner ? "ON" : "OFF"}</div>
                <div className="rounded-xl bg-white p-3">파트너 요청 우선</div>
              </div>
              {matchType !== "성별무관" && nextHasUnknownGuestGender ? (
                <div className="mt-3 rounded-2xl bg-amber-50 p-3 text-xs font-bold text-amber-700">게스트 성별이 비어 있으면 {matchType} 조건을 완전히 판정할 수 없습니다.</div>
              ) : null}
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                <div className="rounded-2xl bg-white p-4"><p className="text-xs font-bold text-slate-400">A팀</p><p className="mt-1 font-black">{displayTeam(next.a)}</p><p className="text-xs text-slate-400">팀 점수 {teamScore(next.a)} · {next.a.map(getGender).join("/")}</p></div>
                <div className="rounded-2xl bg-white p-4"><p className="text-xs font-bold text-slate-400">B팀</p><p className="mt-1 font-black">{displayTeam(next.b)}</p><p className="text-xs text-slate-400">팀 점수 {teamScore(next.b)} · {next.b.map(getGender).join("/")}</p></div>
              </div>
              <Button onClick={startGame} className="mt-4 rounded-full bg-slate-950 text-white">경기 시작</Button>
            </div>
          ) : (
            <EmptyState title="추천 가능한 대진이 없습니다" desc="대기열에 4명 이상 필요합니다." />
          )}
        </CardContent>
      </Card>
    </>
  );
}
