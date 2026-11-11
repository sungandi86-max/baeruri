import { MeetingGuestInviteManager } from "./MeetingGuestInviteManager";
import React, { useEffect, useState } from "react";
import { useLocalStorageState } from "../../../hooks/useLocalStorage";
import { useGuestApplications } from "../../../hooks/useGuestApplications";
import { useGuestFeePayments } from "../../../hooks/useGuestFeePayments";
import { BAERURI_FEE_POLICY } from "../../../utils/baeruriFees";
import { ATTENDANCE_VOTE } from "../../../utils/attendance";
import { getGuestApplicationLabel } from "../../../services/guestApplications";
import { getGuestRecruitmentPhase } from "../../../utils/guestRecruitmentPhase";
import { Icon } from "../../ui/Icon";
import {
  GuestConditions,
  GuestHeader,
  GuestMetric,
  GuestNoMeeting,
  GuestNotice,
  getGuestSummary,
  pickEvent,
} from "./guestRecruitmentShared";
import {
  SupabaseGuestAction,
  SupabaseGuestList,
  WAITING_STATUS,
  getGuestRowCounts,
  getSupabaseGuestSeatSummary,
} from "./SupabaseGuestApplicationList";

export function SupabaseGuestRecruitment({ events, eventId, votes, setVotes, payments, members, currentMember, adminMode, canViewGuestPayments = null, canMutateGuestPayments = null, onGuestApplicationsChanged, selectedGuestApplicationId = null, selectedApplicationId = selectedGuestApplicationId }) {
  const [guestDetails, setGuestDetails] = useLocalStorageState("funcock-guest-details", {});
  const [feePolicy] = useLocalStorageState("baeruri-fee-policy", BAERURI_FEE_POLICY);
  const [feedback, setFeedback] = useState("");
  const [checkedApplicationIds, setCheckedApplicationIds] = useState([]);
  const event = events.find((item) => String(item.id) === String(eventId)) || pickEvent(events);
  const guestData = useGuestApplications({ event, currentMember });
  const actualGuestPaymentPermission = Boolean(currentMember?.permissions?.guestPaymentManage);
  const canManageGuestPayments = canViewGuestPayments ?? actualGuestPaymentPermission;
  const canWriteGuestPayments = canMutateGuestPayments ?? actualGuestPaymentPermission;
  const guestFees = useGuestFeePayments({ meetingId: guestData.meeting?.id, enabled: adminMode && canWriteGuestPayments });

  useEffect(() => {
    if (!event || !guestData.applications.length) return;
    setVotes((current) => {
      const eventVotes = current[event.id] || {};
      let changed = false;
      const nextVotes = { ...eventVotes };
      guestData.applications.forEach((application) => {
        const nextVote = getSupabaseGuestAttendanceVote(application);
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
        const status = getGuestApplicationLabel(application);
        const previous = current[id] || {};
        if (previous.applications?.[event.id]?.supabaseApplicationId === application.id && previous.applications?.[event.id]?.status === status) return;
        next[id] = {
          ...previous,
          name: member.name || previous.name || "게스트 회원",
          gender: member.gender || previous.gender || "",
          level: member.level || previous.level || "",
          memberType: "게스트",
          applicationStatus: status,
          applications: {
            ...(previous.applications || {}),
            [event.id]: {
              ...(previous.applications?.[event.id] || {}),
              status,
              appliedAt: application.applied_at,
              supabaseApplicationId: application.id,
            },
          },
        };
        changed = true;
      });
      return changed ? next : current;
    });
  }, [event, guestData.applications, setGuestDetails, setVotes]);

  useEffect(() => {
    const waitingIds = new Set(guestData.applications.filter((application) => application.application_source !== "shared_invite" && application.status === WAITING_STATUS).map((application) => String(application.id)));
    setCheckedApplicationIds((current) => current.filter((id) => waitingIds.has(String(id))));
  }, [guestData.applications, guestData.meeting?.id]);

  if (!event) return <GuestNoMeeting />;

  const summary = getGuestSummary(event, votes, guestDetails, payments, members);
  const seatSummary = getSupabaseGuestSeatSummary({ event, votes, members, applications: guestData.applications, summary });
  const applicationEvent = guestData.meeting ? {
    ...event, date: guestData.meeting.meeting_date, status: guestData.meeting.status,
    start: guestData.meeting.start_time?.slice(0, 5) || '',
    end: guestData.meeting.end_time?.slice(0, 5) || '',
  } : event;
  const phase = getGuestRecruitmentPhase(applicationEvent, seatSummary.remaining);
  const guestFee = Number(guestData.feeSetting?.guest_fee ?? feePolicy.guest ?? BAERURI_FEE_POLICY.guest);
  const displayedApplications = prioritizeSelectedApplication(guestData.applications, selectedApplicationId);
  const rowCounts = getGuestRowCounts(guestData.applications);
  const waitingIds = displayedApplications.filter((application) => application.application_source !== "shared_invite" && application.status === WAITING_STATUS).map((application) => String(application.id));
  const checkedWaitingIds = checkedApplicationIds.filter((id) => waitingIds.includes(String(id)));
  const allWaitingChecked = waitingIds.length > 0 && waitingIds.every((id) => checkedWaitingIds.includes(String(id)));
  const selectedOverCapacity = checkedWaitingIds.length > seatSummary.remaining;
  const canManageGuestInvites = adminMode
    && currentMember?.supabaseMember?.approval_status === "approved"
    && currentMember?.supabaseMember?.status === "active"
    && ["operator", "representative_operator"].includes(currentMember?.supabaseMember?.role);

  const submitApplication = async () => {
    if (!getGuestRecruitmentPhase(applicationEvent, seatSummary.remaining).canApply) return setFeedback("지금은 이 정모에 게스트 신청을 할 수 없어요.");
    const result = await guestData.apply();
    return setFeedback(result.message);
  };

  const cancelApplication = async () => {
    const result = await guestData.cancel();
    setFeedback(result.message);
  };

  const changeStatus = async (application, status) => {
    const result = await guestData.changeStatus(application.id, status);
    if (result.ok) await onGuestApplicationsChanged?.();
    setFeedback(result.message);
  };

  const decideSharedApplication = async (application, action) => {
    const result = await guestData.decideShared(application, action);
    if (result.ok) await onGuestApplicationsChanged?.();
    setFeedback(result.message);
  };

  const finalizeSelection = async () => {
    if (!checkedWaitingIds.length) return setFeedback("선정할 대기 신청을 선택해주세요.");
    if (selectedOverCapacity) return setFeedback("잔여석보다 많은 게스트를 선정할 수 없어요.");
    const result = await guestData.finalizeSelection(checkedWaitingIds);
    if (result.ok) {
      setCheckedApplicationIds([]);
      await Promise.all([onGuestApplicationsChanged?.(), guestFees.refresh()]);
    }
    return setFeedback(result.message);
  };

  const changeGuestFee = async (application, paid) => {
    if (!canWriteGuestPayments) return setFeedback("실제 게스트 입금관리 권한이 필요한 작업이에요.");
    const result = await guestFees.updatePaid({ applicationId: application.id, paid });
    if (result.ok) await Promise.all([guestData.refresh(), onGuestApplicationsChanged?.()]);
    return setFeedback(result.message);
  };

  const toggleApplication = (applicationId, checked) => {
    const id = String(applicationId);
    setCheckedApplicationIds((current) => checked ? [...new Set([...current, id])] : current.filter((item) => item !== id));
  };

  const toggleAllWaiting = (checked) => {
    setCheckedApplicationIds((current) => checked ? [...new Set([...current, ...waitingIds])] : current.filter((id) => !waitingIds.includes(String(id))));
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <GuestHeader event={event} />
      {canManageGuestInvites ? <MeetingGuestInviteManager key={guestData.meeting?.id || "none"} meetingId={guestData.meeting?.id} /> : null}
      <div className="grid gap-6 min-[1200px]:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <section className="space-y-5" aria-labelledby="guest-status-title">
          <div className="rounded-[22px] border border-baeruri-border bg-white p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="rounded-full bg-baeruri-pink-soft px-3 py-1.5 text-xs font-semibold text-baeruri-pink">{phase.label}</span>
                <h2 id="guest-status-title" className="font-baeruri-display mt-4 text-[23px]">잔여 {seatSummary.remaining}자리</h2>
                <p className="mt-2 break-keep text-xs leading-5 text-baeruri-secondary">현재 정모 · {formatCurrentMeeting(guestData.meeting, event)}</p>
              </div>
              <Icon name="users" className="text-baeruri-pink" />
            </div>
            <dl className="mt-5 grid grid-cols-3 divide-x divide-baeruri-border text-center">
              <GuestMetric label="회원 참석" value={seatSummary.members} />
              <GuestMetric label="게스트 선정" value={rowCounts.seated} />
              <GuestMetric label="대기" value={rowCounts.waiting} />
            </dl>
            <p className="mt-5 rounded-2xl bg-baeruri-background p-4 text-sm leading-6 text-baeruri-secondary">
              <span className="block break-keep">신규 게스트는 운영진이 전달한 정모별 공유 초대 링크로 참가 확인을 요청해요.</span>
              <span className="block break-keep">소모임에서 확인된 초대 대상만 운영진 승인 한 번으로 참가가 확정돼요.</span>
              <span className="block break-keep">공유 초대 요청은 BAERURI 결제 장부를 변경하지 않아요.</span>
            </p>
            {guestData.loading ? <GuestNotice>게스트 참가 확인 상태를 불러오고 있어요.</GuestNotice> : guestData.errorMessage ? <GuestNotice error>{guestData.errorMessage}</GuestNotice> : !guestData.meeting ? <GuestNotice>이 정모의 서버 연결을 확인하고 있어요.</GuestNotice> : guestData.ownApplication ? <SupabaseGuestAction phase={phase} application={guestData.ownApplication} saving={guestData.saving} onApply={submitApplication} onCancel={cancelApplication} /> : <GuestNotice>신규 게스트 참가 확인은 운영진에게 받은 정모별 공유 초대 링크에서 요청해주세요.</GuestNotice>}
            {feedback ? <p className="mt-3 break-keep text-center text-xs leading-5 text-baeruri-secondary" role="status">{feedback}</p> : null}
          </div>
          <GuestConditions guestFee={guestFee} />
        </section>
        <section aria-labelledby="guest-list-title">
          <div className="flex min-h-12 items-center justify-between border-b border-baeruri-text pb-3">
            <h2 id="guest-list-title" className="font-baeruri-display text-[22px]">게스트 신청 현황</h2>
            {adminMode ? <button type="button" onClick={guestData.refresh} disabled={guestData.loading} className="min-h-12 px-2 text-sm font-semibold text-baeruri-pink disabled:opacity-50">새로고침</button> : null}
          </div>
          {!canWriteGuestPayments && canManageGuestPayments ? <p className="mb-3 rounded-2xl bg-baeruri-lavender px-4 py-3 text-xs leading-5 text-baeruri-secondary">QA 화면 미리보기입니다. 실제 게스트 입금관리 권한이 없어 입금 변경은 비활성화됩니다.</p> : null}
          <SupabaseGuestList
            adminMode={adminMode}
            loading={guestData.loading}
            applications={displayedApplications}
            checkedApplicationIds={checkedWaitingIds}
            allWaitingChecked={allWaitingChecked}
            canManageGuestPayments={canManageGuestPayments}
            canMutateGuestPayments={canWriteGuestPayments}
            guestFees={guestFees}
            guestSaving={guestData.saving}
            remaining={seatSummary.remaining}
            selectedApplicationId={selectedApplicationId}
            selectedOverCapacity={selectedOverCapacity}
            onFinalizeSelection={finalizeSelection}
            onPaidChange={changeGuestFee}
            onSharedDecision={decideSharedApplication}
            onStatus={changeStatus}
            onToggleAllWaiting={toggleAllWaiting}
            onToggleApplication={toggleApplication}
          />
        </section>
      </div>
    </div>
  );
}

export function prioritizeSelectedApplication(applications, selectedApplicationId) {
  if (!selectedApplicationId) return applications;
  return [...applications].sort((left, right) => Number(String(right.id) === String(selectedApplicationId)) - Number(String(left.id) === String(selectedApplicationId)));
}

export function getSupabaseGuestAttendanceVote(application) {
  if (application.status === "selected") {
    return application.confirmed_at ? ATTENDANCE_VOTE.confirmed : ATTENDANCE_VOTE.applied;
  }
  const voteByStatus = {
    approved: ATTENDANCE_VOTE.confirmed,
    attended: ATTENDANCE_VOTE.confirmed,
    cancelled: ATTENDANCE_VOTE.cancelled,
    pending: ATTENDANCE_VOTE.waiting,
    rejected: ATTENDANCE_VOTE.cancelled,
    waiting: ATTENDANCE_VOTE.waiting,
  };
  return voteByStatus[application.status];
}

function formatCurrentMeeting(meeting, event) {
  if (!meeting) return event.title || "정모 연결 확인 중";
  return `${meeting.meeting_date || event.date || "날짜 확인 중"} · ${meeting.title || event.title || "TEAM BAERURI 정모"}`;
}
