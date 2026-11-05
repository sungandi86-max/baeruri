import React from "react";
import { Card, CardContent } from "../../ui/Card";
import { Button } from "../../ui/Button";
import { Badge } from "../../ui/Badge";
import { EmptyState } from "../../ui/EmptyState";

export function DrawRecommend({ next, activeQueue, currentCourtPlayers, partnerRequests, partnerA, setPartnerA, partnerB, setPartnerB, partnerRequestType, setPartnerRequestType, addPartnerRequest, removePartnerRequest, startGame, displayName, displayTeam, teamScore, getGender, matchType, nextHasUnknownGuestGender, partnerOnly = false, preferredStatuses = [], preferredError = "", saving = false }) {
  return (
    <>
      <Card className="rounded-[24px] border-baeruri-border">
        <CardContent className="p-6">
          <p className="text-sm font-bold text-baeruri-pink">파트너 요청</p>
          <h3 className="font-baeruri-display mb-2 text-[22px]">파트너 조합</h3>
          {preferredError ? <p role="status" className="mb-3 text-sm text-amber-800">{preferredError}</p> : null}
          {preferredStatuses.length ? <section aria-label="희망 파트너 반영 현황" className="mb-4 space-y-2 rounded-2xl bg-baeruri-background p-3">{preferredStatuses.map((row) => {
            const applied = next?.requestedPairApplied && [next.a, next.b].some((team) => team.includes(row.requester_id) && team.includes(row.partner_id));
            const reason = row.reason === "max_reached" ? "최대 3게임 도달" : row.reason === "unavailable" ? "요청 파트너 불참 또는 배정 불가" : applied ? "희망 파트너 반영" : "배정 조건 불충족";
            return <p key={row.requester_id} className="break-words text-sm">{displayName(row.requester_id)} + {displayName(row.partner_id)} · {reason} ({row.games}/3)</p>;
          })}</section> : null}
          <p className="mb-4 break-keep text-sm leading-6 text-baeruri-secondary">한 번 같이 칠 요청과 최대 3게임까지 함께 뛸 대회 대비 조합을 정모 자동대진에 반영합니다.</p>
          <div className="grid gap-3 md:grid-cols-2">
            <select value={partnerA} onChange={(e) => setPartnerA(e.target.value)} className="rounded-2xl border border-baeruri-border bg-white p-3 text-sm outline-none"><option value="">선수 1 선택</option>{activeQueue.map((name) => <option key={name} value={name}>{displayName(name)}</option>)}</select>
            <select value={partnerB} onChange={(e) => setPartnerB(e.target.value)} className="rounded-2xl border border-baeruri-border bg-white p-3 text-sm outline-none"><option value="">선수 2 선택</option>{activeQueue.map((name) => <option key={name} value={name}>{displayName(name)}</option>)}</select>
          </div>
          <fieldset className="mt-3 grid gap-2 sm:grid-cols-2">
            <legend className="sr-only">요청 유형</legend>
            <PartnerTypeOption value="normal" checked={partnerRequestType === "normal"} onChange={setPartnerRequestType} title="한 번 같이 게임" description="한 경기 배정 후 요청 종료" />
            <PartnerTypeOption value="tournament_practice" checked={partnerRequestType === "tournament_practice"} onChange={setPartnerRequestType} title="대회 대비" description="완료 기준 최대 3게임" />
          </fieldset>
          <Button onClick={addPartnerRequest} className="mt-3 w-full rounded-2xl bg-baeruri-pink text-white">파트너 조합 등록</Button>
          {partnerRequests.length === 0 ? (
            <p className="mt-4 text-sm text-baeruri-muted">등록된 파트너 요청이 없습니다.</p>
          ) : (
            <div className="mt-4 space-y-2">
              {partnerRequests.map((request) => {
                const bothInQueue = activeQueue.includes(request.a) && activeQueue.includes(request.b);
                const bothOnCourt = currentCourtPlayers.includes(request.a) && currentCourtPlayers.includes(request.b);
                const isPractice = request.type === "tournament_practice";
                const completedGames = Math.min(Number(request.completedGames) || 0, 3);
                return (
                  <div key={request.id} className="flex items-center justify-between rounded-2xl bg-baeruri-background p-3 text-sm">
                    <div className="min-w-0">
                      <b>{displayName(request.a)} + {displayName(request.b)}</b>
                      <p className="mt-1 text-xs font-semibold text-baeruri-pink">{isPractice ? `대회 대비 · ${completedGames}/3게임 완료` : "일반 요청 · 한 번 같이 게임"}</p>
                      <p className="mt-1 break-keep text-xs text-baeruri-muted">{isPractice && completedGames >= 3 ? "3게임 완료 · 일반 자동대진 대상으로 복귀" : bothInQueue ? "대기열에 둘 다 있음 · 우선 반영" : bothOnCourt ? "현재 경기중 · 완료 후 반영" : "휴식·결석·경기 중이면 다음 기회를 기다림"}</p>
                    </div>
                    <Button onClick={() => removePartnerRequest(request.id)} variant="outline" className="rounded-full">삭제</Button>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {!partnerOnly && <Card className="rounded-[24px] border-baeruri-border">
        <CardContent className="p-6">
          <p className="text-sm font-bold text-baeruri-pink">다음 경기 추천</p>
          <h3 className="font-baeruri-display mb-4 text-[22px]">자동대진</h3>
          {next ? (
            <div className="rounded-2xl bg-baeruri-background p-5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={next.court === "대기" ? "amber" : "green"}>{next.court === "대기" ? "코트 대기" : "추천 가능"}</Badge>
                {next.requestedPairApplied ? <Badge tone="navy">파트너 요청 적용</Badge> : null}
              </div>
              <p className="mt-3 text-sm font-bold text-baeruri-secondary">{next.court}</p>
              <div className="mt-3 grid gap-2 text-xs font-bold text-baeruri-secondary md:grid-cols-3">
                <div className="rounded-xl bg-white p-3">연속 경기 최소화</div>
                <div className="rounded-xl bg-white p-3">최근 파트너 조합 회피</div>
                <div className="rounded-xl bg-white p-3">같은 상대 반복 회피</div>
                <div className="rounded-xl bg-white p-3">급수 밸런스 반영</div>
                <div className="rounded-xl bg-white p-3">게임 수·휴식 균형</div>
                <div className="rounded-xl bg-white p-3">파트너 요청 우선</div>
              </div>
              {matchType !== "성별무관" && nextHasUnknownGuestGender ? (
                <div className="mt-3 rounded-2xl bg-amber-50 p-3 text-xs font-bold text-amber-700">게스트 성별이 비어 있으면 {matchType} 조건을 완전히 판정할 수 없습니다.</div>
              ) : null}
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                <div className="rounded-2xl bg-white p-4"><p className="text-xs font-bold text-baeruri-muted">A팀</p><p className="mt-1 font-bold">{displayTeam(next.a)}</p><p className="text-xs text-baeruri-muted">팀 점수 {teamScore(next.a)} · {next.a.map(getGender).join("/")}</p></div>
                <div className="rounded-2xl bg-white p-4"><p className="text-xs font-bold text-baeruri-muted">B팀</p><p className="mt-1 font-bold">{displayTeam(next.b)}</p><p className="text-xs text-baeruri-muted">팀 점수 {teamScore(next.b)} · {next.b.map(getGender).join("/")}</p></div>
              </div>
              <Button disabled={saving} onClick={startGame} className="mt-4 rounded-full bg-baeruri-pink text-white disabled:cursor-not-allowed disabled:bg-baeruri-border disabled:text-baeruri-muted">{saving ? "경기 저장 중" : "경기 시작"}</Button>
            </div>
          ) : (
            <EmptyState title="추천 가능한 대진이 없습니다" desc="대기열에 4명 이상 필요합니다." />
          )}
        </CardContent>
      </Card>}
    </>
  );
}

function PartnerTypeOption({ value, checked, onChange, title, description }) {
  return (
    <label className={`flex min-h-14 cursor-pointer items-start gap-3 rounded-2xl border p-3 ${checked ? "border-baeruri-pink bg-baeruri-pink-soft" : "border-baeruri-border bg-white"}`}>
      <input type="radio" name="partner-request-type" value={value} checked={checked} onChange={() => onChange(value)} className="mt-1 accent-baeruri-pink" />
      <span><strong className="block text-sm text-baeruri-text">{title}</strong><small className="mt-1 block text-xs text-baeruri-secondary">{description}</small></span>
    </label>
  );
}
