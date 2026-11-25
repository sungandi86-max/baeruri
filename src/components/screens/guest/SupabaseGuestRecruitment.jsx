import { MeetingGuestInviteManager } from "./MeetingGuestInviteManager";
import React, { useEffect, useState } from "react";
import { useLocalStorageState } from "../../../hooks/useLocalStorage";
import { useGuestApplications } from "../../../hooks/useGuestApplications";
import { useGuestFeePayments } from "../../../hooks/useGuestFeePayments";
import { ATTENDANCE_VOTE } from "../../../utils/attendance";
import { getGuestApplicationLabel, registerManualMeetingGuest, restoreCancelledMeetingGuest, cancelManualMeetingGuest } from "../../../services/guestApplications";
import { getGuestRecruitmentPhase } from "../../../utils/guestRecruitmentPhase";
import { Icon } from "../../ui/Icon";
import {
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
  const [feedback, setFeedback] = useState("");
  const [manualOpen, setManualOpen] = useState(false);
  const [manualSaving, setManualSaving] = useState(false);
  const [manualDraft, setManualDraft] = useState({ name: "", gender: "male", level: "C", ageGroup: "40대" });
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

  const saveManualGuest = async (e) => {
    e.preventDefault();
    if (!canManageGuestInvites || !guestData.meeting?.id || manualSaving) return;
    if (!window.confirm(manualDraft.name.trim() + "님을 이번 정모 게스트로 직접 등록할까요?")) return;
    setManualSaving(true);
    try {
      await registerManualMeetingGuest({ meetingId: guestData.meeting.id, ...manualDraft });
      setManualOpen(false);
      setManualDraft({ name: "", gender: "male", level: "C", ageGroup: "40대" });
      setFeedback("게스트를 등록했어요. 출석자와 대진 명단에 반영됩니다.");
      await Promise.all([guestData.refresh(), onGuestApplicationsChanged?.()]);
    } catch (error) {
      const message = String(error?.message || "");
      setFeedback(message.includes("CAPACITY") ? "정원이 가득 차 등록할 수 없어요." : "게스트 등록에 실패했어요. 입력값과 운영진 권한을 확인해주세요.");
    } finally { setManualSaving(false); }
  };

  const restoreApplication = async (application) => {
    if (!canManageGuestInvites || guestData.saving) return;
    try {
      await restoreCancelledMeetingGuest({ applicationId: application.id, expectedVersion: application.request_version });
      setFeedback(application.application_source === "manual" ? "게스트를 참석 상태로 복귀했어요." : "취소를 철회하고 승인 대기 상태로 되돌렸어요.");
      await Promise.all([guestData.refresh(), onGuestApplicationsChanged?.()]);
    } catch (error) {
      const message = String(error?.message || "");
      setFeedback(message.includes("CAPACITY") ? "정원이 가득 차 복귀할 수 없어요." : message.includes("VERSION") ? "신청 상태가 변경됐어요. 새로고침 후 다시 시도해주세요." : "취소 철회에 실패했어요. 정모 상태를 확인해주세요.");
    }
  };

  const cancelManualApplication = async (application) => {
    if (!canManageGuestInvites || guestData.saving) return;
    if (!window.confirm((application.member?.name || "게스트") + "님의 참석을 취소할까요?")) return;
    try {
      await cancelManualMeetingGuest({ applicationId: application.id, expectedVersion: application.request_version });
      setFeedback("게스트 참가를 취소했어요.");
      await Promise.all([guestData.refresh(), onGuestApplicationsChanged?.()]);
    } catch (error) {
      const message = String(error?.message || "");
      setFeedback(message.includes("ACTIVE_PLAYER") ? "예정되거나 진행 중인 경기를 먼저 정리해주세요." : message.includes("VERSION") ? "상태가 변경됐어요. 새로고침 후 다시 시도해주세요." : "게스트 취소에 실패했어요. 정모 상태를 확인해주세요.");
    }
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
      {canManageGuestInvites ? <>
        <MeetingGuestInviteManager key={guestData.meeting?.id || "none"} meetingId={guestData.meeting?.id} />
        <section className="rounded-[22px] border border-baeruri-border bg-white p-4">
          <button type="button" className="min-h-12 w-full rounded-2xl border border-baeruri-pink px-4 font-semibold text-baeruri-pink" onClick={() => setManualOpen((open) => !open)}>
            + 게스트 추가
          </button>
          {manualOpen ? <div className="fixed inset-0 z-[75] flex items-end justify-center bg-black/50"
            onMouseDown={(event) => { if (event.target === event.currentTarget && !manualSaving) setManualOpen(false); }}>
            <section role="dialog" aria-modal="true" aria-labelledby="operator-guest-add-title"
              className="w-full max-w-lg rounded-t-[28px] bg-white px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 shadow-xl">
              <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-baeruri-border" aria-hidden="true" />
              <div className="flex items-center justify-between gap-3">
                <h2 id="operator-guest-add-title" className="font-baeruri-display text-xl">게스트 추가</h2>
                <button type="button" disabled={manualSaving} onClick={() => setManualOpen(false)}
                  className="min-h-11 rounded-xl border border-baeruri-border px-3 text-sm font-semibold">닫기</button>
              </div>
              <p className="mt-2 break-keep text-xs text-baeruri-secondary">이 정모에만 참가하는 게스트를 직접 등록합니다.</p>
              <form onSubmit={saveManualGuest} className="mt-4 space-y-4">
                <label className="block text-sm font-semibold">이름
                  <input required minLength={2} maxLength={40} value={manualDraft.name}
                    onChange={(e) => setManualDraft((d) => ({...d, name:e.target.value}))}
                    placeholder="이름을 입력하세요." className="mt-2 min-h-12 w-full rounded-xl border border-baeruri-border px-3 text-base" />
                </label>
                <fieldset>
                  <legend className="text-sm font-semibold">성별</legend>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {[["male","남성"],["female","여성"]].map(([value,label])=>
                      <label key={value} className={`flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border text-sm font-semibold ${manualDraft.gender === value ? "border-baeruri-pink bg-baeruri-pink-soft text-baeruri-pink" : "border-baeruri-border"}`}>
                        <input type="radio" name="manual-guest-gender" value={value} checked={manualDraft.gender===value}
                          onChange={() => setManualDraft((d) => ({...d,gender:value}))} className="sr-only" />{label}
                      </label>)}
                  </div>
                </fieldset>
                <fieldset>
                  <legend className="text-sm font-semibold">급수</legend>
                  <div className="mt-2 grid grid-cols-7 gap-1.5">
                    {["S","A","B","C","D","E","F"].map((value)=>
                      <label key={value} className={`flex min-h-12 cursor-pointer items-center justify-center rounded-xl border text-sm font-bold ${manualDraft.level===value ? "border-baeruri-pink bg-baeruri-pink-soft text-baeruri-pink" : "border-baeruri-border"}`}>
                        <input type="radio" name="manual-guest-level" value={value} checked={manualDraft.level===value}
                          onChange={() => setManualDraft((d) => ({...d,level:value}))} className="sr-only" />{value}
                      </label>)}
                  </div>
                </fieldset>
                <label className="block text-sm font-semibold">연령대
                  <select value={manualDraft.ageGroup} onChange={(e) => setManualDraft((d) => ({...d, ageGroup:e.target.value}))}
                    className="mt-2 min-h-12 w-full rounded-xl border border-baeruri-border bg-white px-3 text-base">
                    {["10대","20대","30대","40대","50대","60대","70대 이상"].map((age) => <option key={age}>{age}</option>)}
                  </select>
                </label>
                <div className="grid grid-cols-2 gap-2 pt-2">
                  <button type="button" disabled={manualSaving} onClick={() => setManualOpen(false)}
                    className="min-h-12 rounded-xl border border-baeruri-border bg-white text-sm font-bold">취소</button>
                  <button type="submit" disabled={manualSaving || !guestData.meeting || seatSummary.remaining <= 0}
                    className="min-h-12 rounded-xl bg-baeruri-pink px-3 text-sm font-bold text-white disabled:opacity-40">
                    {manualSaving ? "등록 중…" : "완료"}
                  </button>
                </div>
                <p className="text-xs leading-5 text-baeruri-secondary">운영진 전용 · 정원 확인 후 등록 · 입금 기록은 자동 생성하지 않음</p>
              </form>
            </section>
          </div> : null}
        </section>
      </> : null}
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
              <span className="block break-keep">운영진이 소모임 초대 대상인지 확인하고 승인하면 참가가 확정돼요.</span>
              <span className="block break-keep">공유 초대 요청은 BAERURI 결제 장부를 변경하지 않아요.</span>
            </p>
            {guestData.loading ? <GuestNotice>게스트 참가 확인 상태를 불러오고 있어요.</GuestNotice> : guestData.errorMessage ? <GuestNotice error>{guestData.errorMessage}</GuestNotice> : !guestData.meeting ? <GuestNotice>이 정모의 서버 연결을 확인하고 있어요.</GuestNotice> : guestData.ownApplication ? <SupabaseGuestAction application={guestData.ownApplication} saving={guestData.saving} onCancel={cancelApplication} /> : <GuestNotice>신규 게스트 참가 확인은 운영진에게 받은 정모별 공유 초대 링크에서 요청해주세요.</GuestNotice>}
            {feedback ? <p className="mt-3 break-keep text-center text-xs leading-5 text-baeruri-secondary" role="status">{feedback}</p> : null}
          </div>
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
            onRestore={restoreApplication}
            onManualCancel={cancelManualApplication}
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
