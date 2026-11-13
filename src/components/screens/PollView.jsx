import React, { useEffect, useRef, useState } from "react";
import { Card, CardContent } from "../ui/Card";
import { Button } from "../ui/Button";
import { Badge } from "../ui/Badge";
import { Icon } from "../ui/Icon";
import { PreferredPartnerField } from "../ui/PreferredPartnerField";
import { setGuestPartnerIntent } from "../../services/guestPartnerIntents";
import { EmptyState } from "../ui/EmptyState";
import { useLocalStorageState } from "../../hooks/useLocalStorage";
import { useToast } from "../../hooks/useToast";
import { getGuestDisplayName } from "../../utils/guest";
import { getBaeruriMemberType, getFeeTypeLabel } from "../../utils/baeruriFees";
import { BAERURI_STORAGE_KEYS } from "../../constants/storage";
import { ATTENDANCE_VOTE, getAttendanceLabel, isActiveApplication } from "../../utils/attendance";
import { getMemberDisplayName, getRealName } from "../../utils/identity";

import { formatMeetingOption, getAvailableMeetings, getSeoulDate, resolveMeetingId } from "../../utils/meetingAvailability";

const MEMBER_SESSION_KEY = "baeruri-current-member-id";

export function PollView({ members, events, votes, setVotes, setPayments, setAttendance, attendanceTypes = {}, viewerMemberId = null, currentMember = null, initialEventId = null, onSubmitAttendance = null, attendanceSaving = false, attendanceErrorMessage = "", attendanceRows = [], onUpdateParticipantLevel = null }) {
  const showToast = useToast();
  const [guestDetails] = useLocalStorageState("funcock-guest-details", {});
  const [notes, setNotes] = useLocalStorageState(BAERURI_STORAGE_KEYS.attendanceNotes, {});
  const [sessionMemberId, setSessionMemberId] = useState(() => {
    try { return sessionStorage.getItem(MEMBER_SESSION_KEY) || ""; } catch { return ""; }
  });
  const pendingInitialEventId = useRef(initialEventId);
  const [today, setToday] = useState(() => getSeoulDate());
  const availableEvents = getAvailableMeetings(events, today);
  const [selectedEventId, setSelectedEventId] = useState(() => resolveMeetingId(availableEvents, initialEventId));
  const [levelDrafts, setLevelDrafts] = useState({});
  const [levelSaving, setLevelSaving] = useState(false);
  const [absenceOpen, setAbsenceOpen] = useState(false);
  const [absenceReason, setAbsenceReason] = useState("");
  const [actionError, setActionError] = useState("");
  const [guestPartnerDrafts, setGuestPartnerDrafts] = useState({});
  const [guestPartnerSaveRevision, setGuestPartnerSaveRevision] = useState(0);
  const [combinedSaving, setCombinedSaving] = useState(false);
  useEffect(() => {
    const refreshDate = () => setToday(getSeoulDate());
    const timer = window.setInterval(refreshDate, 1000);
    window.addEventListener("focus", refreshDate);
    document.addEventListener("visibilitychange", refreshDate);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshDate);
      document.removeEventListener("visibilitychange", refreshDate);
    };
  }, []);
  useEffect(() => {
    pendingInitialEventId.current = initialEventId;
    setSelectedEventId(initialEventId || "");
  }, [initialEventId]);
  useEffect(() => {
    const available = getAvailableMeetings(events, today);
    const pending = available.find((event) => String(event.id) === String(pendingInitialEventId.current));
    setSelectedEventId((current) => resolveMeetingId(available, pending?.id ?? current));
    if (pending) pendingInitialEventId.current = null;
  }, [events, today, initialEventId]);
  const effectiveEventId = resolveMeetingId(availableEvents, selectedEventId);
  useEffect(() => {
    setAbsenceOpen(false);
    setAbsenceReason("");
    setActionError("");
  }, [effectiveEventId]);
  const selectedEvent = availableEvents.find((event) => String(event.id) === String(effectiveEventId)) || null;
  const selectedEventUnavailable = Boolean(initialEventId && !availableEvents.some((event) => String(event.id) === String(initialEventId)));
  const eventVotes = votes[selectedEvent?.id] || {};
  const eligibleMembers = members.filter((member) => member.status !== "탈퇴" && getRealName(member) && getBaeruriMemberType(member) !== "게스트");
  const effectiveViewerMemberId = (viewerMemberId ?? sessionMemberId) || null;
  const isGuestMember = Boolean(currentMember && getBaeruriMemberType(currentMember) === "게스트");
  const displayedMembers = effectiveViewerMemberId == null ? [] : eligibleMembers.filter((member) => String(member.id) === String(effectiveViewerMemberId));

  const savedLevel = (id) => attendanceRows.find((row) => String(row.meeting_id) === String(selectedEvent?.id) && String(row.member_id) === String(id))?.participant_level
    || members.find((member) => String(member.id) === String(id))?.level || "C";
  const chosenLevel = (id) => levelDrafts[`${selectedEvent?.id}:${id}`] || savedLevel(id);
  const saveLevel = async (member) => {
    if (!onUpdateParticipantLevel || levelSaving || attendanceSaving) return;
    setLevelSaving(true); setActionError("");
    try {
      const result = await onUpdateParticipantLevel({ meetingId: selectedEvent.id, memberId: member.id,
        level: chosenLevel(member.id), expectedLevel: savedLevel(member.id) });
      if (!result?.ok) setActionError(result?.message || "참가급수를 저장하지 못했어요.");
      else { setLevelDrafts((current) => { const next = {...current}; delete next[`${selectedEvent.id}:${member.id}`]; return next; }); showToast("이번 정모 참가급수를 저장했어요.", "green"); }
    } finally { setLevelSaving(false); }
  };

  const selectSessionMember = (memberId) => {
    setSessionMemberId(memberId);
    try {
      if (memberId) sessionStorage.setItem(MEMBER_SESSION_KEY, memberId);
      else sessionStorage.removeItem(MEMBER_SESSION_KEY);
    } catch {}
  };

  const voteRows = Object.entries(eventVotes).map(([id, type]) => {
    const member = members.find((m) => String(m.id) === String(id));
    const guest = guestDetails[id];
    return {
      id,
      type,
      name: member ? getMemberDisplayName(member) : (guest?.name || getGuestDisplayName(id, guestDetails)),
      level: savedLevel(id) || guest?.level || "D",
      gender: member?.gender || guest?.gender || "",
      feeType: member ? getBaeruriMemberType(member) : "게스트",
    };
  });

  const activeVoteRows = voteRows.filter((row) => isActiveApplication(row.type) && row.feeType !== "게스트");
  const joinedCount = voteRows.filter((row) => row.type === "참석").length;
  const waitingCount = voteRows.filter((row) => row.type === "대기신청").length;
  const remaining = Math.max((selectedEvent?.capacity || 0) - joinedCount, 0);
  const getRemainingFor = (id) => {
    const currentType = eventVotes[id];
    const adjustedJoined = currentType === "참석" ? joinedCount - 1 : joinedCount;
    return Math.max((selectedEvent?.capacity || 0) - adjustedJoined, 0);
  };

  const removePayment = (id) => {
    const paymentId = `${selectedEvent?.id}-${id}`;
    setPayments((prev) => prev.filter((p) => p.id !== paymentId));
  };

  const removeAttendance = (id) => {
    const attendanceKey = `${selectedEvent?.id}-${id}`;
    setAttendance((prev) => {
      const next = { ...prev };
      delete next[attendanceKey];
      return next;
    });
  };

  const vote = async (member, type, reason = null) => {
    if (!selectedEvent || !getAvailableMeetings([selectedEvent]).length) return;
    if (attendanceSaving || combinedSaving || (type === ATTENDANCE_VOTE.applied && isActiveApplication(eventVotes[member.id]))) return;
    const draftKey = `${selectedEvent.id}:${member.id}`;
    const guestDraft = type === ATTENDANCE_VOTE.applied ? guestPartnerDrafts[draftKey] : null;
    if (guestDraft && (guestDraft.guestName.trim().length < 2 || guestDraft.guestName.trim().length > 60)) {
      setActionError("희망 게스트 이름을 2~60자로 입력하거나 회원 선택으로 변경해주세요.");
      return;
    }
    setActionError("");
    if (onSubmitAttendance) {
      if (guestDraft) setCombinedSaving(true);
      const attendanceType = type === ATTENDANCE_VOTE.applied ? "attending" : type === "absent" ? "absent" : "cancelled";
      let result;
      try {
        result = await onSubmitAttendance({ meetingId: selectedEvent.id, attendanceType, absenceReason: reason, participantLevel: type === ATTENDANCE_VOTE.applied ? chosenLevel(member.id) : null });
      } catch {
        setActionError("참석 신청을 저장하지 못했어요. 다시 시도해주세요.");
        setCombinedSaving(false);
        return;
      }
      if (!result.ok) {
        setActionError(result.message);
        setCombinedSaving(false);
        return;
      }
      // Guest name is saved only AFTER the attendance RPC confirms success.
      // A failed secondary save never turns a successful attendance into a false failure.
      if (guestDraft && attendanceType === "attending") {
        try {
          await setGuestPartnerIntent({
            meetingId: selectedEvent.id,
            guestName: guestDraft.guestName.trim(),
            version: guestDraft.version,
          });
          setGuestPartnerSaveRevision((value) => value + 1);
          setGuestPartnerDrafts((current) => {
            const next = { ...current };
            delete next[draftKey];
            return next;
          });
        } catch {
          setActionError("참석 신청은 완료됐지만 게스트 파트너 요청은 저장되지 않았어요. 위에서 게스트 파트너 요청 저장을 눌러 다시 시도해주세요.");
          showToast("참석 신청 완료 · 게스트 파트너 저장은 실패했어요.", "amber");
          setCombinedSaving(false);
          return;
        }
      }
      setCombinedSaving(false);
      const labels = { attending: result.row?.attendance_type === "waiting" ? "대기 신청" : "참석 신청", absent: "불참", cancelled: "참석 취소" };
      setAbsenceOpen(false);
      setAbsenceReason("");
      showToast(`${getMemberDisplayName(member)} ${labels[attendanceType]} 처리`, result.row?.attendance_type === "waiting" ? "amber" : attendanceType === "attending" ? "green" : "blue");
      return;
    }
    const finalType = type === ATTENDANCE_VOTE.applied && getRemainingFor(member.id) <= 0 ? ATTENDANCE_VOTE.waiting : type;
    setVotes((prev) => ({
      ...prev,
      [selectedEvent.id]: { ...(prev[selectedEvent.id] || {}), [member.id]: finalType },
    }));
    if (finalType !== ATTENDANCE_VOTE.confirmed) {
      removeAttendance(member.id);
    }
    if (finalType === ATTENDANCE_VOTE.cancelled) removePayment(member.id);
    showToast(`${getMemberDisplayName(member)} ${getAttendanceLabel(finalType)} 처리`, finalType === ATTENDANCE_VOTE.applied ? "green" : finalType === ATTENDANCE_VOTE.waiting ? "amber" : "blue");
  };

  const submitAbsence = async (member) => {
    const reason = absenceReason.trim();
    if (!reason) {
      setActionError("불참 사유를 입력해주세요.");
      return;
    }
    if (!onSubmitAttendance) setNote(member.id, reason);
    await vote(member, onSubmitAttendance ? "absent" : ATTENDANCE_VOTE.cancelled, reason);
  };

  const setNote = (memberId, value) => {
    if (!selectedEvent || !getAvailableMeetings([selectedEvent]).length) return;
    setNotes((current) => ({
      ...current,
      [selectedEvent.id]: { ...(current[selectedEvent.id] || {}), [memberId]: value },
    }));
  };

  return (
    <div className="space-y-6">
      <section className="baeruri-panel p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-baeruri-pink">이번 주 정모</p>
            <h1 className="font-baeruri-display mt-1 text-[24px]">정모 참석 신청</h1>
            <p className="mt-2 break-keep text-sm text-baeruri-secondary">실명 회원으로 신청하며 운영진 확인 후 참석이 확정됩니다.</p>
          </div>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-baeruri-pink-soft text-baeruri-pink"><Icon name="calendar" /></span>
        </div>
        {selectedEventUnavailable ? <p className="mt-4 rounded-2xl bg-baeruri-yellow px-4 py-3 text-sm leading-6 text-amber-800" role="status">알림이 가리키는 정모가 없거나 더 이상 열려 있지 않아요. 신청 가능한 정모가 있으면 아래 목록에서 선택해주세요.</p> : null}
        {selectedEvent ? (
          <div className="mt-6 grid grid-cols-4 divide-x divide-baeruri-border rounded-[18px] bg-baeruri-background py-4 text-center">
            <PollMetric label="정원" value={selectedEvent.capacity || 0} />
            <PollMetric label="확정" value={joinedCount} />
            <PollMetric label="대기" value={waitingCount} />
            <PollMetric label="잔여" value={remaining} />
          </div>
        ) : null}
      </section>

      <Card className="rounded-[24px] border-baeruri-border">
        <CardContent className="p-4 md:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-sm font-semibold text-baeruri-pink">참석 신청</p>
              <h2 className="font-baeruri-display text-[22px]">정모 선택</h2>
              <p className="mt-2 text-sm text-baeruri-secondary">정원이 차면 자동으로 대기 처리됩니다.</p>
            </div>
            <select aria-label="정모 일정" value={selectedEvent?.id || ""} onChange={(e) => { pendingInitialEventId.current = null; setSelectedEventId(e.target.value); }} disabled={!availableEvents.length} className="min-h-12 w-full min-w-0 rounded-2xl border border-baeruri-border bg-white px-4 text-sm font-semibold outline-none focus:border-baeruri-pink lg:w-auto">
              {!selectedEvent ? <option value="">신청 가능한 정모 없음</option> : null}
              {availableEvents.map((event) => <option key={event.id} value={event.id}>{formatMeetingOption(event)}</option>)}
            </select>
          </div>
        </CardContent>
      </Card>

      <div>
        <Card className="rounded-[24px] border-baeruri-border">
          <CardContent className="p-4 md:p-6">
            <h3 className="font-baeruri-display mb-4 text-[22px]">회원 신청</h3>
            {!selectedEvent ? (
              <EmptyState title="신청 가능한 정모가 없습니다" desc="오늘 이후 신청이 열려 있는 정모가 생기면 이곳에서 신청할 수 있습니다." />
            ) : (
              <>
                {isGuestMember ? <div className="rounded-2xl bg-baeruri-yellow px-4 py-4 text-sm leading-6 text-amber-800">게스트 회원은 일반 정모 참석 신청 대신 게스트 모집에서 신청해주세요.</div> : null}
                {attendanceErrorMessage ? <p className="mb-4 rounded-2xl bg-baeruri-yellow px-4 py-3 text-sm text-amber-800" role="alert">{attendanceErrorMessage}</p> : null}
                {viewerMemberId == null ? <div className="mb-4 grid gap-2 rounded-2xl bg-baeruri-background p-3 sm:grid-cols-[minmax(0,1fr)_minmax(220px,320px)] sm:items-center"><div><p className="text-sm font-semibold text-baeruri-text">내 회원 정보</p><p className="mt-1 break-keep text-xs leading-5 text-baeruri-secondary">앱에 등록된 실명 회원 ID로 비고를 연결합니다.</p></div><select aria-label="내 회원 정보" value={sessionMemberId} onChange={(event) => selectSessionMember(event.target.value)} className="min-h-12 w-full rounded-2xl border border-baeruri-border bg-white px-4 text-sm font-semibold outline-none focus:border-baeruri-pink"><option value="">내 이름 선택</option>{eligibleMembers.map((member) => <option key={member.id} value={member.id}>{getMemberDisplayName(member)}</option>)}</select></div> : null}
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {!isGuestMember && displayedMembers.map((member) => {
                    const current = eventVotes[member.id] || "미신청";
                    const canonicalType = attendanceTypes[selectedEvent.id]?.[member.id];
                    const isViewer = effectiveViewerMemberId != null && String(member.id) === String(effectiveViewerMemberId);
                    const hasActiveApplication = [ATTENDANCE_VOTE.applied, ATTENDANCE_VOTE.confirmed, ATTENDANCE_VOTE.waiting].includes(current);
                    return (
                      <div key={member.id} className="rounded-2xl border border-baeruri-border p-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <b>{member.name || "실명 미입력"}</b>
                          <Badge tone="blue">{savedLevel(member.id)}</Badge>
                          <Badge tone={member.feeType === "월비" ? "green" : "amber"}>{getFeeTypeLabel(member.feeType)}</Badge>
                          <Badge tone={current === "참석" ? "green" : current === "대기신청" ? "amber" : current === "불참" ? "red" : "slate"}>{canonicalType === "absent" ? "불참" : canonicalType === "cancelled" ? "참석 취소" : getAttendanceLabel(current)}</Badge>
                        </div>
                        <p className="mt-2 text-sm text-baeruri-secondary">{[member.nick, member.gender, member.birth].filter(Boolean).join(" · ")}</p>
                        {isViewer && onSubmitAttendance ? <div className="mt-3">
                          <label className="block text-sm font-semibold">이번 정모 참가급수
                            <select aria-label="이번 정모 참가급수" value={chosenLevel(member.id)} disabled={attendanceSaving || levelSaving}
                              onChange={(event) => setLevelDrafts((current) => ({ ...current, [`${selectedEvent.id}:${member.id}`]: event.target.value }))}
                              className="mt-2 min-h-12 w-full rounded-xl border border-baeruri-border bg-white px-3">
                              {["S","A","B","C","D","E","F"].map((level) => <option key={level} value={level}>{level}</option>)}
                            </select>
                          </label>
                          <p className="mt-1 text-xs text-baeruri-secondary">이번 정모에만 적용되며 프로필 기본 급수는 바뀌지 않아요.</p>
                          {hasActiveApplication ? <Button variant="outline" disabled={attendanceSaving || levelSaving || chosenLevel(member.id) === savedLevel(member.id)} onClick={() => saveLevel(member)} className="mt-2">{levelSaving ? "저장 중" : "참가급수 저장"}</Button> : null}
                        </div> : null}
                        {isViewer ? <PreferredPartnerField
                          meetingId={selectedEvent.id}
                          memberId={member.id}
                          enabled={Boolean(onSubmitAttendance && currentMember?.supabaseMember)}
                          hasApplication={hasActiveApplication}
                          guestSaveRevision={guestPartnerSaveRevision}
                          onGuestDraftChange={(draft) => {
                            const key = `${selectedEvent.id}:${member.id}`;
                            setGuestPartnerDrafts((current) => ({ ...current, [key]: draft }));
                          }}
                        /> : null}
                        {isViewer ? <label className="mt-3 block text-sm font-semibold text-baeruri-text">비고 <span className="font-medium text-baeruri-muted">(운영진 확인 · 선택)</span><textarea aria-label="비고 (운영진 확인)" value={notes[selectedEvent.id]?.[member.id] || ""} onChange={(event) => setNote(member.id, event.target.value)} rows={2} maxLength={200} className="mt-2 w-full resize-none rounded-2xl border border-baeruri-border px-3 py-2 text-sm font-normal outline-none placeholder:text-baeruri-muted focus:border-baeruri-pink" placeholder="파트너 요청·전달사항을 적어주세요." /></label> : null}
                        <div className="mt-4 flex flex-wrap gap-2">
                          {!hasActiveApplication ? <Button disabled={attendanceSaving || combinedSaving} onClick={() => vote(member, ATTENDANCE_VOTE.applied)} className="rounded-full bg-baeruri-pink text-white disabled:opacity-50">{attendanceSaving || combinedSaving ? "저장 중" : remaining <= 0 ? "대기 신청" : "참석 신청"}</Button> : null}
                          <Button disabled={attendanceSaving} onClick={() => { setAbsenceOpen((open) => !open); setActionError(""); }} variant="outline" className="rounded-full">불참</Button>
                          {hasActiveApplication ? <Button disabled={attendanceSaving} onClick={() => vote(member, ATTENDANCE_VOTE.cancelled)} variant="outline" className="rounded-full">참석 취소</Button> : null}
                        </div>
                        {current === ATTENDANCE_VOTE.waiting ? <p className="mt-3 break-keep text-sm leading-6 text-amber-800" role="status">대기 신청이 접수됐어요. 참석 확정은 운영진 처리 후 확인해주세요. 경기 편성 대기열과는 별개예요.</p> : null}
                        {absenceOpen ? <div className="mt-3 rounded-2xl bg-baeruri-background p-3"><label className="block text-sm font-semibold text-baeruri-text">불참 사유 <span className="text-baeruri-pink-strong">*</span><textarea value={absenceReason} onChange={(event) => setAbsenceReason(event.target.value)} rows={2} maxLength={300} className="mt-2 w-full resize-none rounded-2xl border border-baeruri-border bg-white px-3 py-2 text-sm font-normal outline-none focus:border-baeruri-pink" placeholder="불참 사유를 입력해주세요." /></label><button type="button" disabled={attendanceSaving} onClick={() => submitAbsence(member)} className="mt-2 min-h-12 w-full rounded-2xl border border-baeruri-border bg-white px-4 text-sm font-semibold text-baeruri-text outline-none focus-visible:border-baeruri-pink focus-visible:ring-2 focus-visible:ring-baeruri-pink-soft disabled:opacity-50">불참 저장</button></div> : null}
                        {actionError ? <p className="mt-3 text-sm font-semibold text-rose-700" role="alert">{actionError}</p> : null}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </CardContent>
        </Card>

      </div>

      {selectedEvent ? (
        <Card className="rounded-[24px] border-baeruri-border">
          <CardContent className="p-4 md:p-6">
            <h3 className="font-baeruri-display mb-4 text-[22px]">신청 현황</h3>
            {activeVoteRows.length === 0 ? <EmptyState title="아직 참석 신청자가 없습니다" /> : (
              <div className="space-y-2">
                {activeVoteRows.map((row) => (
                  <div key={row.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-baeruri-border p-4 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <b>{row.name}</b>
                      <Badge tone="blue">{row.level}</Badge>
                      {row.gender ? <Badge>{row.gender}</Badge> : null}
                      <Badge tone={row.feeType === "게스트" ? "amber" : row.feeType === "월비" ? "green" : "blue"}>{getFeeTypeLabel(row.feeType)}</Badge>
                    </div>
                    <Badge tone={row.type === "참석" ? "green" : row.type === "대기신청" ? "amber" : "slate"}>{getAttendanceLabel(row.type)}</Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

function PollMetric({ label, value }) {
  return <div className="px-1"><strong className="block text-lg font-bold tabular-nums text-baeruri-text">{value}</strong><span className="mt-1 block text-[11px] font-medium text-baeruri-secondary">{label}</span></div>;
}

