import React, { useEffect, useMemo, useRef, useState } from "react";
import { Card, CardContent } from "../ui/Card";
import { Button } from "../ui/Button";
import { Badge } from "../ui/Badge";
import { getBaeruriMemberType, getFeeTypeLabel } from "../../utils/baeruriFees";
import { PreferredPartnerRequestList } from "../ui/PreferredPartnerRequests";
import { PendingGuestPartnerRequests } from "../ui/PendingGuestPartnerRequests";
import { OperatorPartnerOptionsButton, OperatorPreferredPartnerDialog } from "../ui/OperatorPreferredPartnerDialog";
import { EmptyState } from "../ui/EmptyState";
import { useLocalStorageState } from "../../hooks/useLocalStorage";
import { useToast } from "../../hooks/useToast";
import { getGuestDisplayName } from "../../utils/guest";
import { BAERURI_STORAGE_KEYS } from "../../constants/storage";
import { ATTENDANCE_VOTE, getAttendanceLabel } from "../../utils/attendance";
import { getMemberDisplayName } from "../../utils/identity";
import { useOperatorMeetingPartners } from "../../hooks/useOperatorMeetingPartners";
import { OperatorMeetingSelector } from "../ui/OperatorMeetingSelector";
import { OperatorMemberAddSheet } from "./guest/OperatorMemberAddSheet";
import { isPastOperatorMeeting, resolveOperatorMeetingId } from "../../utils/operatorMeetingSelection";

export function AttendanceManage({ members, events, votes, setVotes, attendance, setAttendance, absenceReasons = {}, attendanceTypes = {}, attendanceRows = [], canManage = false, canMutate = canManage, onManageAttendance = null, onUndoCheckIn = null, onRestoreCancelledMember = null, attendanceSaving = false, partnerRequestsEnabled = false, operatorPartnerApi = undefined, guestPartnerApi = undefined, eventId = "", onEventChange = null, onOpenGuest = null }) {
  const showToast = useToast();
  const [guestDetails] = useLocalStorageState("funcock-guest-details", {});
  const [notes] = useLocalStorageState(BAERURI_STORAGE_KEYS.attendanceNotes, {});
  const [filter, setFilter] = useState("전체");
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [localEventId, setLocalEventId] = useState(() => resolveOperatorMeetingId(events, eventId));
  const selectedEventId = eventId || localEventId;
  const setSelectedEventId = (nextId) => onEventChange ? onEventChange(nextId) : setLocalEventId(nextId);
  const selectedEvent = events.find((event) => String(event.id) === String(selectedEventId));
  const canMutateSelectedEvent = Boolean(canMutate && selectedEvent && !isPastOperatorMeeting(selectedEvent));
  useEffect(() => {
    if (eventId || selectedEvent) return;
    const resolved = resolveOperatorMeetingId(events, localEventId);
    if (resolved) setLocalEventId(resolved);
  }, [eventId, events, localEventId, selectedEvent]);
  const eventVotes = votes[selectedEvent?.id] || {};
  const operatorPartnersEnabled = Boolean(partnerRequestsEnabled && canMutateSelectedEvent && selectedEvent?.id);
  const operatorPartnerDirectory = useOperatorMeetingPartners({ meetingId: selectedEvent?.id || null, enabled: operatorPartnersEnabled }, operatorPartnerApi);
  const [activePartnerRequesterId, setActivePartnerRequesterId] = useState(null);
  const [operatorPartnerError, setOperatorPartnerError] = useState("");
  const [operatorPartnerSuccess, setOperatorPartnerSuccess] = useState("");
  const partnerTriggerRef = useRef(null);
  const operatorParticipantById = useMemo(() => new Map(
    operatorPartnerDirectory.participants.map((participant) => [String(participant.id), participant]),
  ), [operatorPartnerDirectory.participants]);
  const operatorRequestById = useMemo(() => new Map(
    operatorPartnerDirectory.requests.map((request) => [String(request.requester_id), request]),
  ), [operatorPartnerDirectory.requests]);
  const activePartnerRequester = activePartnerRequesterId ? operatorParticipantById.get(String(activePartnerRequesterId)) || null : null;
  const activePartnerRequest = activePartnerRequester ? operatorRequestById.get(String(activePartnerRequester.id)) || null : null;

  const openPartnerEditor = async (participant, trigger) => {
    partnerTriggerRef.current = trigger;
    setOperatorPartnerError("");
    setOperatorPartnerSuccess("");
    const context = await operatorPartnerDirectory.refresh();
    const refreshedParticipant = context?.participants?.find((item) => String(item.id) === String(participant.id));
    if (!refreshedParticipant) {
      showToast("최신 참가자 정보를 확인하지 못했습니다. 다시 시도해주세요.", "amber");
      return;
    }
    setActivePartnerRequesterId(refreshedParticipant.id);
  };

  const closePartnerEditor = () => {
    if (operatorPartnerDirectory.saving) return;
    setActivePartnerRequesterId(null);
    setOperatorPartnerError("");
    setOperatorPartnerSuccess("");
  };

  const saveOperatorPartner = async ({ requesterId, partnerId, version }) => {
    if (!activePartnerRequester || String(activePartnerRequester.id) !== String(requesterId)) {
      setOperatorPartnerSuccess("");
      setOperatorPartnerError("참가자 정보가 변경됐습니다. 창을 닫고 다시 선택해주세요.");
      return;
    }
    setOperatorPartnerError("");
    setOperatorPartnerSuccess("");
    const result = await operatorPartnerDirectory.saveForMember({ requesterId, partnerId, version });
    if (result?.ignored) return;
    if (result.ok) setOperatorPartnerSuccess(result.message);
    else setOperatorPartnerError(result.message);
  };

  const rows = Object.entries(eventVotes).map(([id, type]) => {
      const member = members.find((m) => String(m.id) === String(id));
      const guest = guestDetails[id];
      const memberType = member ? getBaeruriMemberType(member) : "게스트";
      return {
        id,
        type,
        member,
        name: member ? getMemberDisplayName(member) : (guest?.name || getGuestDisplayName(id, guestDetails)),
        level: attendanceRows.find((row) => String(row.meeting_id) === String(selectedEventId) && String(row.member_id) === String(id))?.participant_level || member?.level || guest?.level || "D",
        gender: member?.gender || guest?.gender || "",
        feeType: member ? getBaeruriMemberType(member) : "게스트",
        participantType: memberType === "게스트" || !member ? "게스트 참가자" : "회원 참가자",
        note: typeof notes[selectedEvent?.id]?.[id] === "string" ? notes[selectedEvent.id][id] : "",
        absenceReason: typeof absenceReasons[selectedEvent?.id]?.[id] === "string" ? absenceReasons[selectedEvent.id][id] : "",
        canonicalType: attendanceTypes[selectedEvent?.id]?.[id] || "",
      };
    });

  const keyOf = (row) => `${selectedEvent?.id}-${row.id}`;
  const setStatus = async (row, status) => {
    if (!canMutateSelectedEvent) return showToast("지난 정모는 조회만 할 수 있어요.", "amber");
    if (onManageAttendance && row.member) {
      const result = await onManageAttendance({ meetingId: selectedEvent.id, memberId: row.id, attendanceType: "attending", checkedIn: status === "출석" });
      showToast(result.ok ? `${row.name} ${status} 처리` : result.message, result.ok ? "green" : "amber");
      return;
    }
    setAttendance((prev) => ({ ...prev, [keyOf(row)]: status }));
    showToast(`${row.name} ${status} 처리`, status === "출석" ? "green" : status === "노쇼" ? "red" : "amber");
  };

  const undoCheckIn = async (row) => {
    if (!canMutateSelectedEvent || attendanceSaving) return;
    if (!window.confirm(`${row.name}님의 현장 출석을 취소할까요? 참가 신청은 유지되고 경기 대기열에서는 제외됩니다.`)) return;
    if (onUndoCheckIn && row.member) {
      const result = await onUndoCheckIn({ meetingId: selectedEvent.id, memberId: row.id });
      showToast(result.ok ? `${row.name}님 현장 출석을 취소했어요.` : result.message, result.ok ? "green" : "amber");
      return;
    }
    if (onManageAttendance && row.member) {
      showToast("서버 출석 취소 기능을 사용할 수 없어요. 최신 버전으로 다시 접속해주세요.", "amber");
      return;
    }
    setAttendance((current) => ({ ...current, [keyOf(row)]: null }));
    showToast(`${row.name}님 현장 출석을 취소했어요.`, "green");
  };

  const setApplicationStatus = async (row, vote) => {
    if (!canMutateSelectedEvent) return showToast("지난 정모는 조회만 할 수 있어요.", "amber");
    if (row.canonicalType === "cancelled" && vote === ATTENDANCE_VOTE.confirmed && onManageAttendance) {
      if (!onRestoreCancelledMember) return showToast("취소 철회 기능을 사용할 수 없어요. 다시 접속해주세요.", "amber");
      const result = await onRestoreCancelledMember({ meetingId: selectedEvent.id, memberId: row.id });
      showToast(result.ok ? (result.row?.attendance_type === "waiting" ? row.name + "님이 대기로 복귀했어요. 정원이 가득 찼어요." : row.name + "님이 참석 상태로 복귀했어요.") : result.message, result.ok ? "green" : "amber");
      return;
    }
    if (onManageAttendance && row.member && row.participantType === "회원 참가자") {
      const attendanceType = vote === ATTENDANCE_VOTE.confirmed ? "attending" : vote === ATTENDANCE_VOTE.waiting ? "waiting" : "cancelled";
      const result = await onManageAttendance({ meetingId: selectedEvent.id, memberId: row.id, attendanceType, checkedIn: false });
      showToast(result.ok ? `${row.name} ${getAttendanceLabel(vote)} 처리` : result.message, result.ok ? (vote === ATTENDANCE_VOTE.confirmed ? "green" : vote === ATTENDANCE_VOTE.waiting ? "amber" : "blue") : "amber");
      return;
    }
    setVotes((current) => ({ ...current, [selectedEvent.id]: { ...(current[selectedEvent.id] || {}), [row.id]: vote } }));
    if (vote !== ATTENDANCE_VOTE.confirmed) {
      setAttendance((current) => {
        const next = { ...current };
        delete next[keyOf(row)];
        return next;
      });
    }
    showToast(`${row.name} ${getAttendanceLabel(vote)} 처리`, vote === ATTENDANCE_VOTE.confirmed ? "green" : vote === ATTENDANCE_VOTE.waiting ? "amber" : "blue");
  };

  const addMembersToMeeting = async (memberIds) => {
    if (!canMutateSelectedEvent || !onManageAttendance || !selectedEvent?.id) {
      return { ok: false, failedIds: memberIds, message: "운영진 출석 관리 권한이 필요해요." };
    }
    const failedIds = [];
    for (const memberId of memberIds) {
      const result = await onManageAttendance({
        meetingId: selectedEvent.id, memberId, attendanceType: "attending", checkedIn: false,
      });
      if (!result?.ok) failedIds.push(memberId);
    }
    const completed = memberIds.length - failedIds.length;
    if (completed) showToast(`${completed}명 정모 참석 등록 완료`, "green");
    if (failedIds.length) return { ok: false, failedIds,
      message: `${completed}명 등록 완료, ${failedIds.length}명은 등록하지 못했어요. 정모 상태와 회원 승인 여부를 확인해주세요.` };
    return { ok: true };
  };

  const markAllPresent = async () => {
    if (!canMutateSelectedEvent) return showToast("지난 정모는 조회만 할 수 있어요.", "amber");
    const confirmedRows = rows.filter((row) => row.type === ATTENDANCE_VOTE.confirmed);
    if (confirmedRows.length === 0) {
      showToast("처리할 신청자가 없습니다", "amber");
      return;
    }
    if (onManageAttendance) {
      const canonicalRows = confirmedRows.filter((row) => row.member);
      const results = await Promise.all(canonicalRows.map((row) => onManageAttendance({ meetingId: selectedEvent.id, memberId: row.id, attendanceType: "attending", checkedIn: true })));
      if (results.some((result) => !result.ok)) {
        showToast("일부 출석 상태를 저장하지 못했어요", "amber");
        return;
      }
      setAttendance((current) => {
        const next = { ...current };
        confirmedRows.filter((row) => !row.member).forEach((row) => { next[keyOf(row)] = "출석"; });
        return next;
      });
      showToast("참석 확정자를 현장 출석 처리했습니다", "green");
      return;
    }
    setAttendance((prev) => {
      const next = { ...prev };
      confirmedRows.forEach((row) => { next[keyOf(row)] = "출석"; });
      return next;
    });
    showToast("참석 확정자를 현장 출석 처리했습니다", "green");
  };

  const presentCount = rows.filter((row) => attendance[keyOf(row)] === "출석").length;
  const waitingCount = rows.filter((row) => row.type === "대기신청").length;
  const absenceCount = rows.filter((row) => row.canonicalType === "absent").length;
  const cancelledCount = rows.filter((row) => row.type === "불참" && row.canonicalType !== "absent").length;
  const noteCount = rows.filter((row) => row.note.trim()).length;
  const noteRows = rows.filter((row) => row.note.trim());
  const filteredRows = rows.filter((row) => filter === "전체" || row.participantType === filter || (filter === "대기자" && row.type === "대기신청") || (filter === "불참자" && row.canonicalType === "absent") || (filter === "취소자" && row.type === "불참" && row.canonicalType !== "absent"));

  return (
    <div className="space-y-6">
      <section className="baeruri-panel p-5 sm:p-6">
        <p className="text-sm font-semibold text-baeruri-pink">운영진</p>
        <div className="mt-1"><h1 className="font-baeruri-display text-[24px]">정모 참석자 관리</h1><p className="mt-2 break-keep text-sm text-baeruri-secondary">신청 상태와 현장 출석을 실명 기준으로 확인합니다.</p></div>
        <div className="mt-5"><OperatorMeetingSelector meetings={events} selectedMeetingId={selectedEventId} onChange={setSelectedEventId} /></div>
        <dl className="mt-5 flex flex-wrap gap-x-5 gap-y-2 rounded-2xl bg-baeruri-background px-4 py-3 text-sm"><Summary label="전체 신청자" value={rows.length} /><Summary label="회원" value={rows.filter((row) => row.participantType === "회원 참가자" && row.type !== "불참").length} /><Summary label="게스트" value={rows.filter((row) => row.participantType === "게스트 참가자" && row.type !== "불참").length} /><Summary label="대기" value={waitingCount} /><Summary label="불참" value={absenceCount} /><Summary label="취소" value={cancelledCount} /><Summary label="현장 출석" value={presentCount} /></dl>
      </section>

      <Card className="rounded-[24px] border-baeruri-border shadow-sm">
        <CardContent className="p-6">
          {!canMutateSelectedEvent && canManage ? <p className="mb-4 rounded-2xl bg-baeruri-lavender px-4 py-3 text-xs leading-5 text-baeruri-secondary">{selectedEvent && isPastOperatorMeeting(selectedEvent) ? "지난 정모는 조회 전용입니다." : "QA 화면 미리보기입니다. 실제 출석관리 권한이 없어 저장 작업은 비활성화됩니다."}</p> : null}
          {canManage && onManageAttendance ? <div className="mb-4 grid grid-cols-2 gap-2">
            <button type="button" disabled={!canMutateSelectedEvent || attendanceSaving}
              onClick={() => setAddMemberOpen(true)}
              className="min-h-12 rounded-xl border border-baeruri-pink bg-baeruri-pink-soft px-3 text-sm font-bold text-baeruri-pink disabled:opacity-40">+ 모임원 추가</button>
            <button type="button" disabled={!canMutateSelectedEvent || attendanceSaving || !onOpenGuest}
              onClick={() => onOpenGuest?.(selectedEvent.id)}
              className="min-h-12 rounded-xl border border-baeruri-border bg-white px-3 text-sm font-bold text-baeruri-secondary disabled:opacity-40">+ 게스트 추가</button>
          </div> : null}
          <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap gap-2">{["전체", "회원 참가자", "게스트 참가자", "대기자", "불참자", "취소자"].map((item) => <Button key={item} onClick={() => setFilter(item)} variant="outline" className={`rounded-full ${filter === item ? "border-baeruri-pink bg-baeruri-pink-soft text-baeruri-pink" : ""}`}>{item}</Button>)}</div>{canManage ? <Button disabled={attendanceSaving || !canMutateSelectedEvent} onClick={markAllPresent} className="rounded-full bg-baeruri-pink text-white disabled:opacity-50">{attendanceSaving ? "저장 중" : "확정자 전체 출석"}</Button> : null}</div>

          {operatorPartnersEnabled ? <PreferredPartnerRequestList directory={operatorPartnerDirectory} /> : null}
          {operatorPartnersEnabled ? <PendingGuestPartnerRequests meetingId={selectedEvent?.id} enabled={operatorPartnersEnabled} participants={operatorPartnerDirectory.participants} requests={operatorPartnerDirectory.requests} onLinked={operatorPartnerDirectory.refresh} guestPartnerApi={guestPartnerApi} /> : null}
          <details className="mt-4 rounded-2xl border border-baeruri-border bg-white">
            <summary className="flex min-h-14 cursor-pointer items-center justify-between gap-3 px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">요청 / 비고 {noteCount}건 <span className="shrink-0 text-xs text-baeruri-pink">{noteCount ? "모아보기" : "등록 없음"}</span></summary>
            <div className="border-t border-baeruri-border p-3">
              {noteRows.length ? <div className="divide-y divide-baeruri-border">{noteRows.map((row) => <div key={row.id} className="py-3 first:pt-0 last:pb-0"><div className="flex flex-wrap items-center gap-2"><b className="text-sm">{row.name}</b><Badge tone={row.participantType === "게스트 참가자" ? "amber" : "blue"}>{row.participantType}</Badge></div><p className="mt-2 break-keep text-sm leading-6 text-baeruri-secondary">{row.note}</p></div>)}</div> : <p className="py-2 text-sm text-baeruri-muted">등록된 요청이나 비고가 없습니다.</p>}
            </div>
          </details>

          <div className="mt-6 space-y-3">
            {filteredRows.length === 0 ? <EmptyState title="해당 참석자가 없습니다" desc="정모 참석 신청이 들어오면 이 목록에 표시됩니다." /> : filteredRows.map((row) => {
              const status = attendance[keyOf(row)] || "미처리";
              const operatorParticipant = operatorPartnersEnabled && operatorPartnerDirectory.ready
                ? operatorParticipantById.get(String(row.id)) || null
                : null;
              const partnerRequest = operatorParticipant ? operatorRequestById.get(String(operatorParticipant.id)) || null : null;
              const partnerName = partnerRequest?.partner_id ? operatorParticipantById.get(String(partnerRequest.partner_id))?.name : null;
              return (
                <div key={row.id} className="rounded-2xl border border-slate-100 p-4">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <b>{row.name}</b>
                        <Badge tone={row.type === "참석" ? "green" : row.type === "대기신청" ? "amber" : row.type === "불참" ? "red" : "slate"}>{row.canonicalType === "absent" ? "불참" : row.canonicalType === "cancelled" ? "참석 취소" : getAttendanceLabel(row.type, status)}</Badge>
                        <Badge>{row.participantType}</Badge>
                        <Badge tone="blue">{row.level}</Badge>
                        {row.gender ? <Badge>{row.gender}</Badge> : null}
                        <Badge tone={row.feeType === "게스트" ? "amber" : row.feeType === "월비" ? "green" : "blue"}>{getFeeTypeLabel(row.feeType)}</Badge>
                        <Badge tone={status === "출석" ? "green" : status === "노쇼" ? "red" : status === "취소" ? "amber" : "slate"}>{status}</Badge>
                        {row.note ? <Badge tone="amber">비고 있음</Badge> : null}
                      </div>
                      {row.absenceReason ? <p className="mt-2 break-keep text-sm leading-6 text-baeruri-secondary"><span className="font-semibold text-baeruri-text">불참 사유</span> · {row.absenceReason}</p> : null}
                      {partnerName ? <p className="mt-2 break-keep text-sm leading-6 text-baeruri-secondary"><span className="font-semibold text-baeruri-text">희망 파트너</span> · {partnerName} · 함께 {partnerRequest.games || 0}게임</p> : null}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {canManage && row.participantType === "회원 참가자" ? <>
                        <Button disabled={attendanceSaving || !canMutateSelectedEvent} onClick={() => setApplicationStatus(row, ATTENDANCE_VOTE.confirmed)} variant="outline" className="rounded-full">{row.canonicalType === "cancelled" ? "취소 철회·복귀" : "확정"}</Button>
                        <Button disabled={attendanceSaving || !canMutateSelectedEvent} onClick={() => setApplicationStatus(row, ATTENDANCE_VOTE.waiting)} variant="outline" className="rounded-full">대기</Button>
                        <Button disabled={attendanceSaving || !canMutateSelectedEvent} onClick={() => setApplicationStatus(row, ATTENDANCE_VOTE.cancelled)} variant="outline" className="rounded-full">취소</Button>
                      </> : <span className="flex min-h-10 items-center text-xs text-baeruri-muted">{canManage ? "신청 상태는 게스트 모집에서 관리" : "조회 전용"}</span>}
                      {canManage && status === "출석" ? <Button onClick={() => undoCheckIn(row)} disabled={attendanceSaving || !canMutateSelectedEvent} variant="outline" className="rounded-full border-rose-200 text-rose-700 disabled:opacity-40">출석 취소</Button> : canManage ? <Button onClick={() => setStatus(row, "출석")} disabled={attendanceSaving || !canMutateSelectedEvent || row.type !== ATTENDANCE_VOTE.confirmed} className="rounded-full bg-baeruri-pink text-white disabled:opacity-40">현장 출석</Button> : null}
                      {operatorParticipant ? <OperatorPartnerOptionsButton
                        disabled={operatorPartnerDirectory.saving}
                        label={`${operatorParticipant.name} 희망 파트너 옵션 열기`}
                        onClick={(event) => openPartnerEditor(operatorParticipant, event.currentTarget)}
                      /> : null}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
      {addMemberOpen && canMutateSelectedEvent && selectedEvent && onManageAttendance ? <OperatorMemberAddSheet
        key={selectedEvent.id} meeting={selectedEvent} members={members}
        votes={votes} attendanceTypes={attendanceTypes} saving={attendanceSaving}
        onSave={addMembersToMeeting} onClose={() => setAddMemberOpen(false)}
      /> : null}
      <OperatorPreferredPartnerDialog
        open={Boolean(activePartnerRequester)}
        requester={activePartnerRequester}
        participants={operatorPartnerDirectory.participants}
        request={activePartnerRequest}
        saving={operatorPartnerDirectory.savingRequesterId === activePartnerRequester?.id}
        error={operatorPartnerError}
        success={operatorPartnerSuccess}
        onSave={saveOperatorPartner}
        onClose={closePartnerEditor}
        returnFocusRef={partnerTriggerRef}
      />
    </div>
  );
}

function Summary({ label, value }) { return <div className="flex items-center gap-1.5"><dt className="text-baeruri-secondary">{label}</dt><dd className="font-bold tabular-nums text-baeruri-text">{value}명</dd></div>; }

