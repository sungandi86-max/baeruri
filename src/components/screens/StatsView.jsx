import React from "react";
import { EmptyState } from "../ui/EmptyState";
import { Icon } from "../ui/Icon";
import { useLocalStorageState } from "../../hooks/useLocalStorage";
import { BAERURI_FEE_POLICY, formatWon, getBaeruriMemberType, getDefaultBillingMonth, getMemberFee, getMemberFeeRecord, getMonthLabel } from "../../utils/baeruriFees";
import { BAERURI_LEVELS } from "../../constants/levels";
import { useCourtMatchHistory } from "../../hooks/useCourtMatchHistory";
import { buildLegacyCourtMatchReadModels, buildServerCourtMatchReadModels, selectCompletedCourtMatchHistory, selectCourtMatchSource, summarizeCourtMatchHistory } from "../../services/courtMatchHistoryModel";

export function StatsView({ members, events, payments, votes, currentMember = null }) {
  const [policy] = useLocalStorageState("baeruri-fee-policy", BAERURI_FEE_POLICY);
  const [memberPayments] = useLocalStorageState("baeruri-member-fee-payments", []);
  const [gameResults] = useLocalStorageState("funcock-game-results", []);
  const gameDirectory = useCourtMatchHistory({ events, enabled: Boolean(currentMember?.supabaseMember) });
  const serverHistory = selectCompletedCourtMatchHistory(buildServerCourtMatchReadModels(gameDirectory.matches, { meetingIds: events.map((event) => event.id) }));
  const legacyHistory = buildLegacyCourtMatchReadModels(gameResults);
  const matchHistory = selectCourtMatchSource({ source: gameDirectory.source, serverMatches: serverHistory, legacyMatches: legacyHistory });
  const matchSummary = summarizeCourtMatchHistory(matchHistory);
  const billingMonth = getDefaultBillingMonth();
  const activeMembers = members.filter((member) => member.status !== "탈퇴");
  const formalMembers = activeMembers.filter((member) => getBaeruriMemberType(member) !== "게스트");
  const sponsorCount = formalMembers.filter((member) => getBaeruriMemberType(member) === "스폰").length;
  const guestMemberCount = activeMembers.length - formalMembers.length;
  const levelCounts = Object.fromEntries(BAERURI_LEVELS.map((level) => [level, formalMembers.filter((member) => member.level === level).length]));
  const expected = formalMembers.reduce((sum, member) => {
    return sum + getMemberFee(member, policy);
  }, 0);
  const paidAmount = formalMembers.reduce((sum, member) => {
    const record = getMemberFeeRecord(memberPayments, billingMonth, member.id);
    return record?.status === "입금 완료" ? sum + getMemberFee(member, policy) : sum;
  }, 0);
  const guestPayments = payments.filter((payment) => payment.category === "게스트");
  const guestTotal = guestPayments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
  const guestPaid = guestPayments.filter((payment) => payment.paid).reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
  const today = new Date().toISOString().slice(0, 10);
  const completedEvents = events.filter((event) => event.date && event.date <= today);
  const attendanceCounts = completedEvents.map((event) => Object.values(votes?.[event.id] || {}).filter((value) => value === "참석").length);
  const averageAttendance = attendanceCounts.length ? attendanceCounts.reduce((sum, count) => sum + count, 0) / attendanceCounts.length : 0;
  const recentEvent = [...completedEvents].sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")))[0];

  if (activeMembers.length === 0 && events.length === 0 && payments.length === 0) return <EmptyState title="아직 기록할 데이터가 없어요" desc="회원과 정모 정보가 쌓이면 활동과 회비 통계를 확인할 수 있어요." />;

  return <div className="space-y-6">
    <section className="baeruri-panel p-5 sm:p-6"><p className="text-sm font-semibold text-baeruri-pink">운영 기록</p><h1 className="font-baeruri-display mt-1 text-[24px]">기록 · 통계</h1><p className="mt-2 break-keep text-sm text-baeruri-secondary">회원, 정모 경기, 회비를 실제 저장 데이터 기준으로 확인합니다.</p></section>
    <div className="grid gap-6 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <section className="baeruri-panel p-5 sm:p-6"><SectionTitle icon="users" eyebrow="회원" title="회원 구성" /><div className="mt-5 rounded-[18px] bg-baeruri-background px-4"><MetricRow label="정식 회원" value={`${formalMembers.length}명`} /><MetricRow label="스폰 회원" value={`${sponsorCount}명`} /><MetricRow label="미스폰 회원" value={`${formalMembers.length - sponsorCount}명`} /><MetricRow label="게스트 회원" value={`${guestMemberCount}명`} /></div><div className="mt-6"><h3 className="text-sm font-semibold">정식 회원 급수 분포</h3><div className="mt-3 space-y-2">{BAERURI_LEVELS.map((level) => <LevelBar key={level} level={level} count={levelCounts[level]} total={formalMembers.length} />)}</div></div></section>
      <section className="baeruri-panel p-5 sm:p-6"><SectionTitle icon="calendar" eyebrow="정모 · 경기" title="활동 기록" /><MatchDirectoryState directory={gameDirectory} serverMode={Boolean(currentMember?.supabaseMember)} />{!gameDirectory.loading && !gameDirectory.errorMessage && completedEvents.length === 0 && matchHistory.length === 0 ? <div className="mt-5"><EmptyState title="아직 정모 기록이 없어요" desc="정모를 진행하고 경기를 종료하면 기록이 표시돼요." /></div> : !gameDirectory.loading && !gameDirectory.errorMessage ? <div className="mt-5 divide-y divide-baeruri-border"><MetricRow label="진행한 정모" value={`${completedEvents.length}회`} /><MetricRow label="저장된 경기" value={`${matchSummary.games}게임`} /><MetricRow label="승패 기록" value={`${matchSummary.decidedGames}게임`} /><MetricRow label="선수 승리 합계" value={`${matchSummary.wins}승`} /><MetricRow label="선수 패배 합계" value={`${matchSummary.losses}패`} /><MetricRow label="무기록·결과 미기록" value={`${matchSummary.noRecordGames}게임`} /><MetricRow label="평균 참석" value={completedEvents.length ? `${averageAttendance.toFixed(1)}명` : "—"} /><MetricRow label="최근 정모" value={recentEvent ? `${recentEvent.date || "날짜 미정"} · ${recentEvent.title || "정모"}` : "—"} /></div> : null}</section>
    </div>
    <section className="baeruri-panel p-5 sm:p-6"><SectionTitle icon="wallet" eyebrow="회비" title={getMonthLabel(billingMonth)} /><div className="mt-5 grid gap-6 lg:grid-cols-2"><div><h3 className="text-sm font-semibold">회원 월회비</h3><div className="mt-3 rounded-[18px] bg-baeruri-background px-4"><MetricRow label="예정 회비" value={formatWon(expected)} /><MetricRow label="입금 완료" value={formatWon(paidAmount)} /><MetricRow label="미입금" value={formatWon(expected - paidAmount)} /><MetricRow label="입금률" value={expected ? `${Math.round((paidAmount / expected) * 100)}%` : "0%"} /></div></div><div><h3 className="text-sm font-semibold">게스트 정산</h3><div className="mt-3 rounded-[18px] bg-baeruri-mint px-4"><MetricRow label="정산 대상" value={`${guestPayments.length}건`} /><MetricRow label="예정 금액" value={formatWon(guestTotal)} /><MetricRow label="입금 완료" value={formatWon(guestPaid)} /><MetricRow label="미입금" value={formatWon(guestTotal - guestPaid)} /></div><p className="mt-3 text-xs text-baeruri-secondary">회원 월회비와 합산하지 않은 정모별 게스트비입니다.</p></div></div></section>
  </div>;
}

function MatchDirectoryState({ directory, serverMode }) {
  if (!serverMode) return null;
  if (directory.loading) return <p className="mt-5 rounded-2xl bg-baeruri-background px-4 py-3 text-sm text-baeruri-secondary" role="status">경기 통계를 불러오고 있어요.</p>;
  if (directory.errorMessage) return <div className="mt-5 rounded-2xl bg-baeruri-yellow px-4 py-3 text-sm text-amber-900" role="alert"><p>{directory.errorMessage}</p><button type="button" onClick={directory.refresh} className="mt-3 min-h-12 rounded-full border border-amber-300 bg-white px-4 font-semibold">다시 시도</button></div>;
  if (directory.realtimeStatus === "error") return <div className="mt-5 rounded-2xl bg-baeruri-yellow px-4 py-3 text-sm text-amber-900" role="status"><p>실시간 연결이 끊겼어요. 다시 시도하면 최신 통계를 확인할 수 있어요.</p><button type="button" onClick={directory.refresh} className="mt-3 min-h-12 rounded-full border border-amber-300 bg-white px-4 font-semibold">다시 시도</button></div>;
  return null;
}

function SectionTitle({ icon, eyebrow, title }) { return <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-baeruri-pink-soft text-baeruri-pink"><Icon name={icon} size={20} /></span><div><p className="text-xs font-semibold text-baeruri-pink">{eyebrow}</p><h2 className="font-baeruri-display text-[21px]">{title}</h2></div></div>; }
function MetricRow({ label, value }) { return <div className="flex min-h-12 items-center justify-between gap-4 border-b border-baeruri-border py-3 last:border-0"><span className="text-sm text-baeruri-secondary">{label}</span><strong className="text-right text-sm tabular-nums">{value}</strong></div>; }
function LevelBar({ level, count, total }) { const width = total ? Math.max((count / total) * 100, count ? 5 : 0) : 0; return <div className="grid grid-cols-[24px_minmax(0,1fr)_28px] items-center gap-3 text-sm"><strong>{level}</strong><div className="h-2 overflow-hidden rounded-full bg-baeruri-background"><div className="h-full rounded-full bg-baeruri-pink" style={{ width: `${width}%` }} /></div><span className="text-right tabular-nums text-baeruri-secondary">{count}</span></div>; }
