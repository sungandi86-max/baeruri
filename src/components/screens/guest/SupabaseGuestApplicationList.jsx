import React from "react";
import { ATTENDANCE_VOTE } from "../../../utils/attendance";
import { getBaeruriMemberType } from "../../../utils/baeruriFees";
import { getGuestApplicationLabel } from "../../../services/guestApplications";
import { GuestEmpty, GuestListMessage, GuestNotice } from "./guestRecruitmentShared";

export const GUEST_SEAT_STATUSES = new Set(["selected", "approved", "attended"]);
export const GUEST_UNPAID_STATUSES = new Set(["selected", "approved"]);
export const WAITING_STATUS = "waiting";

const GUEST_PAYMENT_STATUSES = new Set(["selected", "approved", "attended"]);

export function SupabaseGuestAction({ application, saving, onCancel }) {
  if (application) {
    const sharedInvite = application.application_source === "shared_invite";
    const cancellable = ["pending", "waiting"].includes(application.status);
    return (
      <div className="mt-4 rounded-2xl bg-baeruri-background p-4">
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-baeruri-secondary">내 신청 상태</span>
          <strong className="text-sm text-baeruri-text">{getGuestApplicationLabel(application)}</strong>
        </div>
        {cancellable ? <p className="mt-3 break-keep text-sm leading-6 text-baeruri-secondary">{sharedInvite ? "운영진이 소모임 초대 대상 여부를 확인하면 이 정모 참가가 확정돼요." : "대기 신청은 참석 확정이 아닙니다. 운영진 선정·승인 및 입금 안내를 확인해주세요."}</p> : null}
        {cancellable ? <button type="button" disabled={saving} onClick={onCancel} className="mt-3 min-h-12 w-full rounded-2xl border border-baeruri-border bg-white px-4 text-sm font-semibold text-baeruri-secondary disabled:opacity-50">신청 취소</button> : null}
      </div>
    );
  }
  return <GuestNotice>신규 게스트 참가 확인은 운영진에게 받은 정모별 공유 초대 링크에서 요청해주세요.</GuestNotice>;
}

export function SupabaseGuestList({ adminMode, loading, applications, checkedApplicationIds, allWaitingChecked, canManageGuestPayments, canMutateGuestPayments = canManageGuestPayments, guestFees, guestSaving, remaining, selectedApplicationId, selectedOverCapacity, onFinalizeSelection, onPaidChange, onSharedDecision, onRestore, onManualCancel, onStatus, onToggleAllWaiting, onToggleApplication }) {
  if (!adminMode) return <GuestListMessage>내 신청 상태만 확인할 수 있어요. 신청자 정보는 운영진에게만 표시됩니다.</GuestListMessage>;
  if (loading) return <GuestListMessage>신청자 목록을 불러오고 있어요.</GuestListMessage>;
  if (!applications.length) return <GuestEmpty />;
  const waitingCount = applications.filter((application) => application.application_source !== "shared_invite" && application.status === WAITING_STATUS).length;
  const checkedCount = checkedApplicationIds.length;
  return (
    <>
      {waitingCount ? (
        <div className="mt-4 rounded-[18px] border border-baeruri-border bg-white p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <label className="flex min-h-12 items-center gap-3 text-sm font-semibold text-baeruri-text">
              <input type="checkbox" checked={allWaitingChecked} onChange={(event) => onToggleAllWaiting(event.target.checked)} className="h-5 w-5 accent-baeruri-pink" />
              대기 신청 전체 선택
            </label>
            <button type="button" onClick={onFinalizeSelection} disabled={guestSaving || !checkedCount || selectedOverCapacity} className="min-h-12 rounded-2xl bg-baeruri-pink px-5 text-sm font-semibold text-white disabled:bg-baeruri-border disabled:text-baeruri-muted">선정 확정</button>
          </div>
          <p className={`mt-2 break-keep text-xs leading-5 ${selectedOverCapacity ? "text-rose-700" : "text-baeruri-secondary"}`}>선택 {checkedCount}명 · 잔여 {remaining}자리{selectedOverCapacity ? " · 잔여석보다 많아요" : ""}</p>
        </div>
      ) : null}
      <div className="divide-y divide-baeruri-border">
        {applications.map((application) => (
          <SupabaseGuestRow
            key={application.id}
            application={application}
            checked={checkedApplicationIds.includes(String(application.id))}
            selectable={application.application_source !== "shared_invite" && application.status === WAITING_STATUS}
            selected={String(application.id) === String(selectedApplicationId || "")}
            payment={guestFees.paymentFor(application.id)}
            saving={guestSaving}
            feeSaving={guestFees.savingApplicationId === application.id}
            feeLoading={guestFees.loading}
            canManagePayment={canManageGuestPayments}
            canMutatePayment={canMutateGuestPayments}
            onCheckedChange={(checked) => onToggleApplication(application.id, checked)}
            onStatus={(status) => onStatus(application, status)}
            onPaidChange={(paid) => onPaidChange(application, paid)}
            onSharedDecision={(action) => onSharedDecision(application, action)}
            onRestore={() => onRestore(application)}
            onManualCancel={() => onManualCancel(application)}
          />
        ))}
      </div>
      {guestFees.errorMessage ? <GuestNotice error>{guestFees.errorMessage}</GuestNotice> : null}
    </>
  );
}

export function getGuestRowCounts(applications) {
  return applications.reduce((counts, application) => ({
    ...counts,
    seated: counts.seated + Number(GUEST_SEAT_STATUSES.has(application.status)),
    waiting: counts.waiting + Number(application.status === WAITING_STATUS),
  }), { seated: 0, waiting: 0 });
}

export function getSupabaseGuestSeatSummary({ event, votes, members, applications, summary }) {
  const memberById = new Map(members.map((member) => [String(member.id), member]));
  const guestSeatApplications = applications.filter((application) => GUEST_SEAT_STATUSES.has(application.status));
  const guestSeatMemberIds = new Set(guestSeatApplications.map((application) => String(application.member_id)));
  const regularAttendeeCount = Object.entries(votes[event.id] || {}).filter(([memberId, vote]) => {
    if (vote !== ATTENDANCE_VOTE.confirmed || guestSeatMemberIds.has(String(memberId))) return false;
    const member = memberById.get(String(memberId));
    return member ? getBaeruriMemberType(member) !== "게스트" : false;
  }).length;
  return {
    ...summary,
    members: regularAttendeeCount,
    guests: guestSeatApplications.length,
    remaining: Math.max((event.capacity || 0) - regularAttendeeCount - guestSeatApplications.length, 0),
  };
}

function SupabaseGuestRow({ application, payment, saving, feeSaving, feeLoading, canManagePayment, canMutatePayment, onStatus, onPaidChange, onSharedDecision, onRestore, onManualCancel, checked = false, selectable = false, selected = false, onCheckedChange = () => {} }) {
  const member = application.member || {};
  const displayName = member.name || "게스트 회원";
  const appliedAt = application.applied_at ? new Date(application.applied_at).toLocaleString("ko-KR", { dateStyle: "medium", timeStyle: "short" }) : "신청일 미기록";
  const confirmedAt = application.confirmed_at || payment?.paid_at || "";
  const paidAt = confirmedAt ? new Date(confirmedAt).toLocaleString("ko-KR", { dateStyle: "medium", timeStyle: "short" }) : "";
  const statusLabel = getGuestApplicationLabel(application);
  const sharedInvite = application.application_source === "shared_invite";
  const paymentManaged = !sharedInvite && GUEST_PAYMENT_STATUSES.has(application.status);
  const paid = Boolean(application.confirmed_at || payment?.paid);
  const canSetWaiting = application.application_source === "legacy" && ["pending", "rejected", "cancelled"].includes(application.status);
  const canReject = ["pending", "waiting"].includes(application.status);

  return (
    <article aria-current={selected ? "true" : undefined} className={`py-4 ${selected ? "rounded-2xl bg-baeruri-pink-soft px-3" : ""}`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          {selectable ? (
            <label className="flex min-h-12 shrink-0 items-center" aria-label={`${displayName} 선정 선택`}>
              <input type="checkbox" checked={checked} disabled={saving} onChange={(event) => onCheckedChange(event.target.checked)} className="h-5 w-5 accent-baeruri-pink disabled:opacity-40" />
            </label>
          ) : null}
          {application.avatarUrl ? <img src={application.avatarUrl} alt={`${displayName} 프로필`} className="h-12 w-12 shrink-0 rounded-full object-cover" /> : <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-baeruri-pink-soft text-sm font-semibold text-baeruri-pink">{String(displayName).slice(0, 1)}</span>}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <strong className="text-sm">{displayName}</strong>
              {sharedInvite ? <span className="rounded-full bg-baeruri-pink-soft px-2 py-1 text-[10px] font-semibold text-baeruri-pink">공유 초대</span> : null}
              <span className="rounded-full bg-baeruri-lavender px-2 py-1 text-[10px] font-semibold text-baeruri-secondary">{statusLabel}</span>
              {paymentManaged ? <StatusPill paid={paid} loading={feeLoading} /> : null}
            </div>
            <p className="mt-1 break-keep text-xs leading-5 text-baeruri-secondary">{formatGuestProfile(member)} · {appliedAt}</p>
            {application.note ? <p className="mt-1 break-keep text-xs leading-5 text-baeruri-muted">{application.note}</p> : null}
            {sharedInvite ? <p className="mt-1 break-keep text-xs leading-5 text-baeruri-secondary">{["approved", "attended"].includes(application.status) ? "소모임 초대 대상 확인 완료" : "소모임 초대 대상 확인 요청"} · BAERURI 결제 기록 없음</p> : null}
            {paymentManaged ? <p className="mt-1 break-keep text-xs leading-5 text-baeruri-secondary">{payment ? `${Number(payment.amount || 0).toLocaleString("ko-KR")}원 · ${paidAt ? `확인 ${paidAt}` : "입금 확인 전"}` : feeLoading ? "게스트비 상태 확인 중" : "게스트비 내역을 확인할 수 없어요"}</p> : null}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:max-w-sm sm:flex-wrap sm:justify-end">
          {["shared_invite", "manual"].includes(application.application_source) && application.status === "cancelled" ? <button type="button" disabled={saving} onClick={onRestore} className="min-h-12 rounded-full border border-baeruri-pink px-4 text-xs font-semibold text-baeruri-pink disabled:opacity-40">취소 철회·복귀</button> : null}
          {application.application_source === "manual" && ["approved", "attended"].includes(application.status) ? <button type="button" disabled={saving} onClick={onManualCancel} className="min-h-12 rounded-full border border-baeruri-border px-4 text-xs font-semibold text-rose-600 disabled:opacity-40">참가 취소</button> : null}
          {sharedInvite && ["pending", "waiting"].includes(application.status) ? <button type="button" disabled={saving} onClick={() => onSharedDecision("approve")} className="min-h-12 rounded-full bg-baeruri-pink px-4 text-xs font-semibold text-white disabled:opacity-40">초대 대상 확인·승인</button> : null}
          {sharedInvite && ["pending", "waiting"].includes(application.status) ? <button type="button" disabled={saving} onClick={() => onSharedDecision("reject")} className="min-h-12 rounded-full border border-baeruri-border px-4 text-xs font-semibold text-rose-600 disabled:opacity-40">요청 거절</button> : null}
          {sharedInvite && ["approved", "attended"].includes(application.status) ? <button type="button" disabled={saving} onClick={() => onSharedDecision("revoke")} className="min-h-12 rounded-full border border-baeruri-border px-4 text-xs font-semibold text-rose-600 disabled:opacity-40">승인 철회</button> : null}
          {!sharedInvite && canSetWaiting ? <button type="button" disabled={saving || feeSaving} onClick={() => onStatus("waiting")} className="min-h-12 rounded-full border border-baeruri-border px-4 text-xs font-semibold disabled:opacity-40">{application.status === "cancelled" ? "취소 철회·대기 복귀" : "대기 전환"}</button> : null}
          {!sharedInvite && canReject ? <button type="button" disabled={saving || feeSaving} onClick={() => onStatus("rejected")} className="min-h-12 rounded-full border border-baeruri-border px-4 text-xs font-semibold text-rose-600 disabled:opacity-40">미선정</button> : null}
          {paymentManaged && canManagePayment ? <button type="button" disabled={saving || feeSaving || feeLoading || !payment || !canMutatePayment} onClick={() => onPaidChange(!paid)} className="min-h-12 rounded-full border border-baeruri-border px-4 text-xs font-semibold text-baeruri-secondary disabled:opacity-40">{feeSaving ? "처리 중" : paid ? "미입금 전환" : "입금 확인"}</button> : null}
          {paymentManaged && !canManagePayment ? <span className="flex min-h-12 items-center justify-center rounded-full border border-baeruri-border px-4 text-xs font-semibold text-baeruri-muted">입금 권한 없음</span> : null}
        </div>
      </div>
    </article>
  );
}

function StatusPill({ paid, loading }) {
  const label = loading ? "확인 중" : paid ? "입금완료" : "미입금";
  return <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${paid ? "bg-baeruri-mint text-emerald-700" : "bg-baeruri-yellow text-amber-700"}`}>{label}</span>;
}

function formatGuestProfile(member) {
  const gender = member.gender === "female" ? "여성" : member.gender === "male" ? "남성" : "";
  const age = getAgeLabel(member.birth_date, member.birth_year);
  const level = member.level ? `${member.level}` : "급수 미입력";
  return [gender || "성별 미입력", age, level].filter(Boolean).join(" · ");
}

function getAgeLabel(birthDate, birthYear) {
  if (birthDate) {
    const [year, month, day] = String(birthDate).split("-").map(Number);
    if (year && month && day) {
      const today = new Date();
      let age = today.getFullYear() - year;
      const birthdayPassed = today.getMonth() + 1 > month || (today.getMonth() + 1 === month && today.getDate() >= day);
      if (!birthdayPassed) age -= 1;
      return `만 ${age}세`;
    }
  }
  return birthYear ? `${birthYear}년생` : "나이 미입력";
}
