import React, { useEffect, useState } from "react";
import { useLocalStorageState } from "../../../hooks/useLocalStorage";
import { useGuestApplications } from "../../../hooks/useGuestApplications";
import { useGuestFeePayments } from "../../../hooks/useGuestFeePayments";
import { BAERURI_FEE_POLICY } from "../../../utils/baeruriFees";
import { ATTENDANCE_VOTE } from "../../../utils/attendance";
import { GUEST_APPLICATION_LABELS } from "../../../services/guestApplications";
import { getGuestRecruitmentPhase } from "../../../utils/guestRecruitmentPhase";
import { Icon } from "../../ui/Icon";
import {
  GuestConditions,
  GuestEmpty,
  GuestHeader,
  GuestListMessage,
  GuestMetric,
  GuestNoMeeting,
  GuestNotice,
  getGuestSummary,
  pickEvent,
} from "./guestRecruitmentShared";

export function SupabaseGuestRecruitment({ events, eventId, votes, setVotes, payments, members, currentMember, adminMode, onGuestApplicationsChanged, selectedGuestApplicationId = null, selectedApplicationId = selectedGuestApplicationId }) {
  const [guestDetails, setGuestDetails] = useLocalStorageState("funcock-guest-details", {});
  const [feePolicy] = useLocalStorageState("baeruri-fee-policy", BAERURI_FEE_POLICY);
  const [feedback, setFeedback] = useState("");
  const event = events.find((item) => String(item.id) === String(eventId)) || pickEvent(events);
  const guestData = useGuestApplications({ event, currentMember });
  const guestFees = useGuestFeePayments({ meetingId: guestData.meeting?.id, enabled: adminMode });

  useEffect(() => {
    if (!event || !guestData.applications.length) return;
    const voteByStatus = { approved: ATTENDANCE_VOTE.confirmed, waiting: ATTENDANCE_VOTE.waiting, rejected: ATTENDANCE_VOTE.cancelled, cancelled: ATTENDANCE_VOTE.cancelled, pending: ATTENDANCE_VOTE.applied };
    setVotes((current) => {
      const eventVotes = current[event.id] || {};
      let changed = false;
      const nextVotes = { ...eventVotes };
      guestData.applications.forEach((application) => {
        const nextVote = voteByStatus[application.status];
        if (nextVote && nextVotes[application.member_id] !== nextVote) {
          nextVotes[application.member_id] = nextVote;
          changed = true;
        }
      });
      return changed ? { ...current, [event.id]: nextVotes } : current;
    });
    setGuestDetails((current) => {
      let changed = false;
      const next = { ...current };
      guestData.applications.forEach((application) => {
        const member = application.member || {};
        const id = String(application.member_id);
        const status = GUEST_APPLICATION_LABELS[application.status] || application.status;
        const previous = current[id] || {};
        if (previous.applications?.[event.id]?.supabaseApplicationId === application.id && previous.applications?.[event.id]?.status === status) return;
        next[id] = { ...previous, name: member.name || previous.name || "게스트 회원", level: member.level || previous.level || "", memberType: "게스트", applicationStatus: status, applications: { ...(previous.applications || {}), [event.id]: { ...(previous.applications?.[event.id] || {}), status, appliedAt: application.applied_at, supabaseApplicationId: application.id } } };
        changed = true;
      });
      return changed ? next : current;
    });
  }, [event, guestData.applications, setGuestDetails, setVotes]);

  if (!event) return <GuestNoMeeting />;

  const summary = getGuestSummary(event, votes, guestDetails, payments, members);
  const phase = getGuestRecruitmentPhase(event, summary.remaining);
  const guestFee = Number(guestData.feeSetting?.guest_fee ?? feePolicy.guest ?? BAERURI_FEE_POLICY.guest);
  const rowCounts = guestData.applications.reduce((counts, application) => ({ ...counts, [application.status]: (counts[application.status] || 0) + 1 }), { pending: 0, waiting: 0, approved: 0 });
  const displayedApplications = prioritizeSelectedApplication(guestData.applications, selectedApplicationId);
  const canApplyAsGuest = currentMember.approvalStatus === "approved" && currentMember.supabaseMember?.status === "active" && currentMember.supabaseMember?.member_type === "guest";
  const submitApplication = async () => {
    if (!phase.canApply) return setFeedback("현재는 게스트 신청 기간이 아닙니다.");
    const result = await guestData.apply();
    setFeedback(result.message);
  };
  const cancelApplication = async () => {
    const result = await guestData.cancel();
    setFeedback(result.message);
  };
  const changeStatus = async (application, status) => {
    const alreadyOccupiesSeat = ["pending", "approved"].includes(application.status);
    if (status === "approved" && summary.remaining <= 0 && !alreadyOccupiesSeat) return setFeedback("잔여석이 없어 승인할 수 없습니다.");
    const result = await guestData.changeStatus(application.id, status);
    if (result.ok) await Promise.all([onGuestApplicationsChanged?.(), guestFees.refresh()]);
    setFeedback(result.message);
  };
  const changeGuestFee = async (application, paid) => {
    const result = await guestFees.updatePaid({ applicationId: application.id, paid });
    setFeedback(result.message);
  };

  return <div className="mx-auto max-w-6xl space-y-6"><GuestHeader event={event} /><div className="grid gap-6 min-[1200px]:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]"><section className="space-y-5" aria-labelledby="guest-status-title"><div className="rounded-[22px] border border-baeruri-border bg-white p-5"><div className="flex items-start justify-between gap-4"><div><span className="rounded-full bg-baeruri-pink-soft px-3 py-1.5 text-xs font-semibold text-baeruri-pink">{phase.label}</span><h2 id="guest-status-title" className="font-baeruri-display mt-4 text-[23px]">잔여 {summary.remaining}자리</h2></div><Icon name="users" className="text-baeruri-pink" /></div><dl className="mt-5 grid grid-cols-3 divide-x divide-baeruri-border text-center"><GuestMetric label="참가 확정" value={rowCounts.approved} /><GuestMetric label="신청 확인" value={rowCounts.pending} /><GuestMetric label="대기" value={rowCounts.waiting} /></dl><p className="mt-5 rounded-2xl bg-baeruri-background p-4 text-sm leading-6 text-baeruri-secondary"><span className="block break-keep">회원 신청 · 목요일 13:00 마감</span><span className="block break-keep">잔여석 확인 후 게스트 모집 시작</span><span className="block break-keep">게스트 신청 · 금요일 18:00 마감</span></p>{guestData.loading ? <GuestNotice>게스트 신청 상태를 확인하고 있어요.</GuestNotice> : guestData.errorMessage ? <GuestNotice error>{guestData.errorMessage}</GuestNotice> : !guestData.meeting ? <GuestNotice>이 정모의 Supabase 연결을 준비하고 있어요. 운영진이 정모 연결을 완료하면 신청할 수 있습니다.</GuestNotice> : canApplyAsGuest ? <SupabaseGuestAction phase={phase} application={guestData.ownApplication} saving={guestData.saving} onApply={submitApplication} onCancel={cancelApplication} /> : <GuestNotice>게스트 회원으로 승인된 사용자만 게스트 모집에 신청할 수 있어요.</GuestNotice>}{feedback ? <p className="mt-3 break-keep text-center text-xs leading-5 text-baeruri-secondary" role="status">{feedback}</p> : null}</div><GuestConditions guestFee={guestFee} /></section><section aria-labelledby="guest-list-title"><div className="flex min-h-12 items-center justify-between border-b border-baeruri-text pb-3"><h2 id="guest-list-title" className="font-baeruri-display text-[22px]">게스트 신청 현황</h2>{adminMode ? <button type="button" onClick={guestData.refresh} disabled={guestData.loading} className="min-h-12 px-2 text-sm font-semibold text-baeruri-pink disabled:opacity-50">새로고침</button> : null}</div><SupabaseGuestList adminMode={adminMode} loading={guestData.loading} applications={displayedApplications} guestFees={guestFees} guestSaving={guestData.saving} remaining={summary.remaining} selectedApplicationId={selectedApplicationId} onStatus={changeStatus} onPaidChange={changeGuestFee} /></section></div></div>;
}

export function SupabaseGuestAction({ phase, application, saving, onApply, onCancel }) {
  if (application) {
    const cancellable = ["pending", "waiting"].includes(application.status);
    const canReapply = ["cancelled", "rejected"].includes(application.status) && phase.canApply;
    return <div className="mt-4 rounded-2xl bg-baeruri-background p-4"><div className="flex items-center justify-between gap-3"><span className="text-sm text-baeruri-secondary">내 신청 상태</span><strong className="text-sm text-baeruri-text">{GUEST_APPLICATION_LABELS[application.status] || application.status}</strong></div>{cancellable ? <button type="button" disabled={saving} onClick={onCancel} className="mt-3 min-h-12 w-full rounded-2xl border border-baeruri-border bg-white px-4 text-sm font-semibold text-baeruri-secondary disabled:opacity-50">신청 취소</button> : null}{canReapply ? <button type="button" disabled={saving} onClick={onApply} className="mt-3 min-h-12 w-full rounded-2xl bg-baeruri-pink px-4 text-sm font-semibold text-white disabled:opacity-50">{saving ? "다시 신청 중" : "다시 신청하기"}</button> : null}</div>;
  }
  return <button type="button" disabled={!phase.canApply || saving} onClick={onApply} className="mt-4 min-h-12 w-full rounded-2xl bg-baeruri-pink px-4 text-sm font-semibold text-white disabled:bg-baeruri-border disabled:text-baeruri-muted">{saving ? "신청 저장 중" : phase.actionLabel}</button>;
}

export function SupabaseGuestList({ adminMode, loading, applications, guestFees, guestSaving, remaining, selectedApplicationId, onStatus, onPaidChange }) {
  if (!adminMode) return <GuestListMessage>내 신청 상태만 확인할 수 있어요. 신청자 정보는 운영진에게만 표시됩니다.</GuestListMessage>;
  if (loading) return <GuestListMessage>신청자 목록을 불러오고 있어요.</GuestListMessage>;
  if (!applications.length) return <GuestEmpty />;
  return <><div className="divide-y divide-baeruri-border">{applications.map((application) => <SupabaseGuestRow key={application.id} application={application} selected={String(application.id) === String(selectedApplicationId || "")} payment={guestFees.paymentFor(application.id)} saving={guestSaving} feeSaving={guestFees.savingApplicationId === application.id} feeLoading={guestFees.loading} canApprove={["pending", "approved"].includes(application.status) || remaining > 0} onStatus={(status) => onStatus(application, status)} onPaidChange={(paid) => onPaidChange(application, paid)} />)}</div>{guestFees.errorMessage ? <GuestNotice error>{guestFees.errorMessage}</GuestNotice> : null}</>;
}

export function SupabaseGuestRow({ application, payment, saving, feeSaving, feeLoading, canApprove, onStatus, onPaidChange, selected = false }) {
  const member = application.member || {};
  const appliedAt = application.applied_at ? new Date(application.applied_at).toLocaleString("ko-KR", { dateStyle: "medium", timeStyle: "short" }) : "신청일 미기록";
  const paidAt = payment?.paid_at ? new Date(payment.paid_at).toLocaleString("ko-KR", { dateStyle: "medium", timeStyle: "short" }) : "";
  return <article aria-current={selected ? "true" : undefined} className={`py-4 ${selected ? "rounded-2xl bg-baeruri-pink-soft px-3" : ""}`}><div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div className="flex min-w-0 items-start gap-3">{application.avatarUrl ? <img src={application.avatarUrl} alt={`${member.name || "게스트"} 프로필`} className="h-12 w-12 shrink-0 rounded-full object-cover" /> : <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-baeruri-pink-soft text-sm font-semibold text-baeruri-pink">{String(member.name || "게").slice(0, 1)}</span>}<div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><strong className="text-sm">{member.name || "게스트 회원"}</strong><span className="rounded-full bg-baeruri-lavender px-2 py-1 text-[10px] font-semibold text-baeruri-secondary">{GUEST_APPLICATION_LABELS[application.status] || application.status}</span>{application.status === "approved" ? <StatusPill paid={Boolean(payment?.paid)} loading={feeLoading} /> : null}</div><p className="mt-1 break-keep text-xs leading-5 text-baeruri-secondary">{member.birth_date || member.birth_year || "생년월일 미입력"} · {member.gender === "female" ? "여성" : member.gender === "male" ? "남성" : "성별 미입력"} · {member.level || "급수 미입력"} · {appliedAt}</p>{application.note ? <p className="mt-1 break-keep text-xs leading-5 text-baeruri-muted">{application.note}</p> : null}{application.status === "approved" ? <p className="mt-1 break-keep text-xs leading-5 text-baeruri-secondary">{payment ? `${Number(payment.amount || 0).toLocaleString("ko-KR")}원 · ${paidAt ? `확인 ${paidAt}` : "입금 확인 전"}` : feeLoading ? "게스트비 상태 확인 중" : "게스트비 내역을 확인할 수 없어요"}</p> : null}</div></div><div className="grid grid-cols-2 gap-2 sm:flex sm:max-w-sm sm:flex-wrap sm:justify-end"><button type="button" disabled={saving || feeSaving || !canApprove} onClick={() => onStatus("approved")} className="min-h-12 rounded-full bg-baeruri-pink-soft px-4 text-xs font-semibold text-baeruri-pink disabled:opacity-40">승인</button><button type="button" disabled={saving || feeSaving} onClick={() => onStatus("waiting")} className="min-h-12 rounded-full border border-baeruri-border px-4 text-xs font-semibold disabled:opacity-40">대기</button><button type="button" disabled={saving || feeSaving} onClick={() => onStatus("rejected")} className="min-h-12 rounded-full border border-baeruri-border px-4 text-xs font-semibold text-rose-600 disabled:opacity-40">거절</button>{application.status === "approved" ? <button type="button" disabled={saving || feeSaving || feeLoading || !payment} onClick={() => onPaidChange(!payment?.paid)} className="min-h-12 rounded-full border border-baeruri-border px-4 text-xs font-semibold text-baeruri-secondary disabled:opacity-40">{feeSaving ? "처리 중" : payment?.paid ? "미입금 전환" : "입금 확인"}</button> : null}</div></div></article>;
}

export function prioritizeSelectedApplication(applications, selectedApplicationId) {
  if (!selectedApplicationId) return applications;
  return [...applications].sort((left, right) => Number(String(right.id) === String(selectedApplicationId)) - Number(String(left.id) === String(selectedApplicationId)));
}

function StatusPill({ paid, loading }) {
  const label = loading ? "확인 중" : paid ? "입금 확인" : "미입금";
  return <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${paid ? "bg-baeruri-mint text-emerald-700" : "bg-baeruri-yellow text-amber-700"}`}>{label}</span>;
}
