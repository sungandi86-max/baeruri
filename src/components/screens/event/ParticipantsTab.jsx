import React from "react";
import { Avatar } from "../../ui/Avatar";
import { formatAgeGrade } from "../../../utils/ageGrade";

const avatarTones = ["bg-baeruri-pink-soft", "bg-baeruri-lavender", "bg-baeruri-sky", "bg-baeruri-mint", "bg-baeruri-yellow"];
const PARTICIPANT_STATUS = Object.freeze({ playing: "playing", resting: "resting", cancelled: "cancelled" });
const participantStatusOptions = [
  { value: PARTICIPANT_STATUS.playing, label: "진행" },
  { value: PARTICIPANT_STATUS.resting, label: "휴식" },
  { value: PARTICIPANT_STATUS.cancelled, label: "취소" },
];

export function ParticipantsTab({ event, participants, onNavigate, canManage, attendanceManage, participantQueue, statusMessage, setStatusMessage }) {
  const attending = participants.filter((person) => person.vote === "참석").length;
  const checkedIn = participants.filter((person) => person.attendance === "출석").length;
  const resting = participants.filter((person) => person.paused).length;
  const canManageStatus = Boolean(canManage && attendanceManage?.canManage && attendanceManage?.onChangeParticipantStatus && participantQueue.source === "remote");
  const statusSaving = Boolean(attendanceManage?.saving || participantQueue.saving || participantQueue.loading);
  const statusErrorMessage = statusMessage || participantQueue.writeErrorMessage || participantQueue.errorMessage;
  const changeParticipantStatus = async (person, status) => {
    if (!canManageStatus || getParticipantStatus(person) === status) return;
    setStatusMessage("");
    if (!isUuid(person.id)) {
      setStatusMessage("Supabase 회원 ID가 연결된 참가자만 상태를 변경할 수 있어요.");
      return;
    }
    const request = buildParticipantStatusChange({ event, person, status });
    const attendanceResult = await attendanceManage.onChangeParticipantStatus({
      meetingId: request.meetingId,
      memberId: request.memberId,
      attendanceType: request.attendanceType,
      checkedIn: request.checkedIn,
    });
    if (!attendanceResult?.ok) {
      setStatusMessage(attendanceResult?.message || "참석 상태를 변경하지 못했어요. 운영진 권한과 연결 상태를 확인해주세요.");
      return;
    }
    const queueResult = await applyParticipantQueueStatus({ participantQueue, request });
    if (!queueResult.ok) setStatusMessage(`${getParticipantStatusLabel(status)} 처리는 저장됐지만 대기열 변경은 실패했어요. ${queueResult.message}`);
  };
  return (
    <section aria-labelledby="participants-title">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-baeruri-text pb-4">
        <div>
          <p className="text-sm font-semibold text-baeruri-pink">{canManage ? "참석 관리" : "참석 현황"}</p>
          <h2 id="participants-title" className="font-baeruri-display mt-1 text-[23px]">참가자 {attending}명</h2>
          <p className="mt-1 text-xs text-baeruri-secondary">출석 {checkedIn} · 휴식 {resting} · 정원 {event.capacity || "미정"}</p>
        </div>
        {canManage ? <div className="flex gap-2">
          <button type="button" onClick={() => onNavigate("참석투표")} className="min-h-12 rounded-2xl border border-baeruri-border bg-white px-4 text-sm font-semibold text-baeruri-text">참석 신청</button>
          <button type="button" onClick={() => onNavigate("참석관리")} className="min-h-12 rounded-2xl bg-baeruri-pink px-4 text-sm font-semibold text-white">정모 참석자 관리</button>
        </div> : null}
      </div>
      {statusErrorMessage ? <p className="mt-3 rounded-2xl bg-baeruri-yellow px-4 py-3 text-sm font-semibold text-amber-800" role="status">{statusErrorMessage}</p> : null}
      {participants.length ? (
        <div className="divide-y divide-baeruri-border">
          {participants.map((person, index) => <ParticipantRow key={person.id} person={person} index={index} canManageStatus={canManageStatus} statusSaving={statusSaving} onStatusChange={changeParticipantStatus} />)}
        </div>
      ) : (
        <div className="flex items-center gap-5 py-8">
          <img src="/brand/baeruri-bear.png" alt="TEAM BAERURI 곰돌이 캐릭터" width="800" height="800" className="h-20 w-20 object-contain" />
          <div><p className="font-baeruri-display text-xl">아직 참가자가 없어요</p><p className="mt-1 text-sm text-baeruri-secondary">참석 신청을 받으면 이곳에 표시됩니다.</p></div>
        </div>
      )}
    </section>
  );
}

function ParticipantRow({ person, index, canManageStatus, statusSaving, onStatusChange }) {
  const status = getParticipantStatus(person);
  return (
    <article className="flex min-h-[76px] items-center gap-3 py-3">
      <Avatar person={person} fallbackClassName={`text-baeruri-secondary ${avatarTones[index % avatarTones.length]}`} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <strong className="truncate text-sm">{person.name}</strong>
          {person.guest ? <StatusBadge tone="lavender">게스트</StatusBadge> : (Array.isArray(person.role) ? person.role : [person.role]).some((role) => ["운영진", "operator", "representative_operator"].includes(role)) ? <StatusBadge tone="pink">운영진</StatusBadge> : null}
          {person.paused && <StatusBadge tone="yellow">휴식</StatusBadge>}
        </div>
        <p className="mt-1 text-xs text-baeruri-secondary">{formatAgeGrade(person) || "급수 미정"} · {person.attendance === "출석" ? "현장 출석" : person.vote === "참석" ? "참석 확정" : person.vote === "대기신청" ? "대기" : "상태 확인"}</p>
      </div>
      {canManageStatus ? (
        <label className="shrink-0">
          <span className="sr-only">{person.name} 참가 상태</span>
          <select
            value={status}
            onChange={(event) => { void onStatusChange(person, event.target.value); }}
            disabled={statusSaving}
            className="min-h-12 rounded-2xl border border-baeruri-border bg-white px-3 text-xs font-semibold text-baeruri-text outline-none focus:border-baeruri-pink focus:ring-2 focus:ring-baeruri-pink-soft disabled:opacity-40"
          >
            {participantStatusOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
      ) : (
        <ParticipantStatusText status={status} />
      )}
    </article>
  );
}

function StatusBadge({ children, tone }) {
  const tones = { pink: "bg-baeruri-pink-soft text-baeruri-pink", lavender: "bg-baeruri-lavender text-baeruri-secondary", yellow: "bg-baeruri-yellow text-amber-700" };
  return <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${tones[tone]}`}>{children}</span>;
}
function ParticipantStatusText({ status }) {
  const label = participantStatusOptions.find((option) => option.value === status)?.label || "진행";
  return <span className="shrink-0 rounded-full bg-baeruri-background px-3 py-2 text-xs font-semibold text-baeruri-secondary">{label}</span>;
}
function getParticipantStatus(person) { return person.paused ? PARTICIPANT_STATUS.resting : PARTICIPANT_STATUS.playing; }
function getParticipantStatusLabel(status) { return participantStatusOptions.find((option) => option.value === status)?.label || "진행"; }
async function applyParticipantQueueStatus({ participantQueue, request }) {
  if (request.status === PARTICIPANT_STATUS.cancelled) return participantQueue.remove(request.memberId);
  if (request.status === PARTICIPANT_STATUS.resting) return participantQueue.ensurePaused(request.memberId);
  return participantQueue.ensureWaiting(request.memberId);
}
function buildParticipantStatusChange({ event, person, status }) {
  const attendanceType = status === PARTICIPANT_STATUS.cancelled ? "cancelled" : "attending";
  const queueAction = status === PARTICIPANT_STATUS.resting ? "pause" : status === PARTICIPANT_STATUS.cancelled ? "remove" : "resume";
  return {
    event,
    eventId: event?.id,
    meetingId: event?.meetingId || event?.id,
    memberId: person.id,
    participant: person,
    status,
    attendanceType,
    queueAction,
    queueStatus: status === PARTICIPANT_STATUS.resting ? "paused" : status === PARTICIPANT_STATUS.playing ? "waiting" : null,
    checkedIn: status === PARTICIPANT_STATUS.playing && person.attendance === "출석",
  };
}
function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || ""));
}
