import React, { useRef, useState } from "react";
import { Icon } from "../ui/Icon";
import { MeetingChatRoom } from "../meeting-chat/MeetingChatRoom";
import { BAERURI_FEE_POLICY, getBaeruriMemberType } from "../../utils/baeruriFees";
import { formatAgeGrade } from "../../utils/ageGrade";

const PAYMENT_ACCOUNT = Object.freeze({ bank: "카카오뱅크", number: "3333276224753", holder: "주현희" });

const TABS = [
  { id: "info", label: "운동정보" },
  { id: "chat", label: "채팅" },
  { id: "results", label: "운동결과" },
];

function isOperator(person) {
  const roles = Array.isArray(person.role) ? person.role : [person.role];
  return roles.some((role) => ["운영진", "operator", "representative_operator"].includes(role));
}

export function MeetingOverview({ event, members, votes, participants, resultsContent, currentMember, viewerMemberId, attendanceTypes, onSubmitAttendance, attendanceSaving = false, attendanceManage = null, participantQueue = null, onUpdateParticipantLevel = null, onRefreshMembers = null, canEditLevels = false, onNavigate, onBack, canManage = false }) {
  const [tab, setTab] = useState("info");
  const [filter, setFilter] = useState("all");
  const [actionError, setActionError] = useState("");
  const [copyFeedback, setCopyFeedback] = useState("");
  const [cancelBusy, setCancelBusy] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [draftStatus, setDraftStatus] = useState("approved");
  const [draftLevel, setDraftLevel] = useState("C");
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsMessage, setSettingsMessage] = useState("");
  const swipeStart = useRef(null);
  const confirmed = participants.filter((person) => person.vote === "참석");
  const waiting = participants.filter((person) => person.vote === "대기신청");
  const viewerStatus = attendanceTypes?.[event.id]?.[viewerMemberId];
  const myVote = votes?.[event.id]?.[viewerMemberId];
  const isSignedUp = ["attending", "waiting"].includes(viewerStatus) || (viewerStatus == null && ["참석", "신청", "대기신청"].includes(myVote));
  const isGuest = Boolean(currentMember && getBaeruriMemberType(currentMember) === "게스트");
  const guestCount = confirmed.filter((person) => person.guest).length;
  const memberCount = Math.max(0, confirmed.length - guestCount);
  const shownPeople = filter === "confirmed" ? confirmed : filter === "waiting" ? waiting : [...confirmed, ...waiting];
  // Screen visibility and mutations both require real operator rights, not QA preview permissions.
  const canEditStatus = Boolean(canManage && attendanceManage?.canMutate && attendanceManage?.onChangeParticipantStatus);
  const canEditGrade = Boolean(canManage && canEditLevels && onUpdateParticipantLevel);
  const showSettings = canEditStatus || canEditGrade;
  const openSettings = (person) => {
    if (!showSettings || settingsSaving) return;
    if (editingId === person.id) { setEditingId(null); return; }
    setSettingsMessage("");
    setDraftStatus(person.paused ? "resting" : person.vote === "참석" ? "approved" : "waiting");
    setDraftLevel(person.level || "C");
    setEditingId(person.id);
  };
  const saveSettings = async (person) => {
    if (!showSettings || settingsSaving || String(person.id) !== String(editingId)) return;
    setSettingsSaving(true);
    setSettingsMessage("");
    try {
      const currentStatus = person.paused ? "resting" : person.vote === "참석" ? "approved" : "waiting";
      if (draftStatus !== currentStatus) {
        if (!canEditStatus) throw new Error("참석 상태 변경 권한이 없어요.");
        if (person.guest) throw new Error("게스트 승인·거절은 기존 게스트 모집 관리에서 처리해주세요.");
        if (draftStatus === "rejected" && !window.confirm(`${person.name}님의 이번 정모 신청을 거절할까요?`)) return;
        const attendanceType = draftStatus === "approved" || draftStatus === "resting" ? "attending"
          : draftStatus === "waiting" ? "waiting" : "cancelled";
        const result = await attendanceManage.onChangeParticipantStatus({
          meetingId: event.id, memberId: person.id, attendanceType,
          checkedIn: draftStatus === "resting" || draftStatus === "approved" ? person.attendance === "출석" : false,
        });
        if (!result?.ok) throw new Error(result?.message || "참석 상태 변경에 실패했어요.");
        if (participantQueue?.source === "remote") {
          const queueResult = draftStatus === "resting"
            ? await participantQueue.ensurePaused(person.id)
            : draftStatus === "approved"
              ? await participantQueue.ensureWaiting(person.id)
              : await participantQueue.remove(person.id);
          if (queueResult && !queueResult.ok) {
            setSettingsMessage(`참석 상태는 저장됐지만 대기열 변경은 실패했어요. ${queueResult.message || ""}`);
            return;
          }
        }
      }
      if (draftLevel !== (person.level || "")) {
        if (!canEditGrade) throw new Error("급수 변경 권한이 없어요.");
        const result = await onUpdateParticipantLevel({ meetingId: event.id, memberId: person.id, level: draftLevel, expectedLevel: person.level || null });
        if (!result?.ok) throw new Error(result?.message || "급수 저장에 실패했어요.");
        await onRefreshMembers?.();
      }
      setEditingId(null);
      setSettingsMessage("");
    } catch (error) {
      setSettingsMessage(error?.message || "저장하지 못했어요.");
    } finally {
      setSettingsSaving(false);
    }
  };

  const onTouchStart = (event) => {
    const touch = event.touches[0];
    swipeStart.current = touch && touch.clientX <= 28 ? { x: touch.clientX, y: touch.clientY } : null;
  };
  const onTouchEnd = (event) => {
    const start = swipeStart.current;
    swipeStart.current = null;
    const touch = event.changedTouches[0];
    if (start && touch && touch.clientX - start.x >= 90 && Math.abs(touch.clientY - start.y) <= 55) onBack();
  };
  const copyAccount = async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("clipboard unavailable");
      await navigator.clipboard.writeText(PAYMENT_ACCOUNT.number);
      setCopyFeedback("계좌번호가 복사됐어요.");
    } catch {
      setCopyFeedback("자동 복사를 사용할 수 없어요. 번호를 길게 눌러 복사해주세요.");
    }
  };
  const cancelAttendance = async () => {
    if (!isSignedUp || cancelBusy || attendanceSaving) return;
    if (!window.confirm("이번 정모 참석 신청을 취소할까요? 희망 파트너 요청도 취소될 수 있습니다.")) return;
    if (!onSubmitAttendance) { onNavigate("참석투표"); return; }
    setCancelBusy(true);
    setActionError("");
    try {
      const result = await onSubmitAttendance({ meetingId: event.id, attendanceType: "cancelled" });
      if (!result?.ok) setActionError(result?.message || "참석 취소를 저장하지 못했어요.");
    } catch {
      setActionError("참석 취소를 저장하지 못했어요. 다시 시도해주세요.");
    } finally {
      setCancelBusy(false);
    }
  };

  return (
    <section aria-label="이번 정모정보" className="mx-auto max-w-3xl" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <div className="flex min-h-12 items-center gap-2">
        <button type="button" onClick={onBack} aria-label="홈으로 돌아가기" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink"><Icon name="chevronLeft" size={23} /></button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-baeruri-display text-[20px] text-baeruri-text">{formatMeetingTitle(event)}</h1>
          <p className="mt-0.5 truncate text-xs text-baeruri-secondary">{[formatMeetingTime(event), event.place].filter(Boolean).join(" · ")}</p>
        </div>
      </div>

      <div role="tablist" aria-label="정모정보 탭" className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-baeruri-background p-1">
        {TABS.map((item) => <button type="button" key={item.id} role="tab" aria-selected={tab === item.id} onClick={() => setTab(item.id)} className={`min-h-11 min-w-0 rounded-lg px-1 text-xs font-semibold sm:text-sm ${tab === item.id ? "bg-white text-baeruri-pink shadow-sm" : "text-baeruri-secondary"}`}>{item.label}</button>)}
      </div>

      {tab === "info" ? <div role="tabpanel" className="mt-4 space-y-4">
        <div className="grid grid-cols-2 gap-2">
          <InfoCard label="운동일시" icon="calendar">
            <span className="block font-semibold">{formatDate(event.date)}</span>
            <span className="mt-1 block text-xs">{formatMeetingTime(event)}</span>
          </InfoCard>
          <InfoCard label="입금계좌" icon="wallet">
            <span className="block text-xs font-semibold">{PAYMENT_ACCOUNT.bank} · {PAYMENT_ACCOUNT.holder}</span>
            <span className="mt-1 block break-all text-xs font-semibold tabular-nums">{PAYMENT_ACCOUNT.number}</span>
            <button type="button" onClick={copyAccount} aria-label="계좌번호 복사" title="계좌번호 복사" className="mt-1 inline-flex min-h-9 items-center gap-1 rounded-lg border border-baeruri-border bg-white px-2.5 text-xs font-medium text-baeruri-pink"><Icon name="copy" size={14}/> 복사</button>
            {copyFeedback ? <span role="status" className="mt-1 block text-xs text-baeruri-secondary">{copyFeedback}</span> : null}
          </InfoCard>
          <InfoCard label="신청현황" icon="users">
            <span className="block text-lg font-bold tabular-nums text-baeruri-pink">{confirmed.length} / {event.capacity || "정원 미정"}<span className="ml-0.5 text-xs font-medium text-baeruri-secondary">명</span></span>
            <span className="mt-1 block text-xs">회원 {memberCount} · 게스트 {guestCount}</span>
            {waiting.length ? <span className="block text-xs text-amber-700">대기 {waiting.length}명</span> : null}
          </InfoCard>
          <InfoCard label="회비" icon="wallet">
            <span className="block text-xs">스폰 {BAERURI_FEE_POLICY.sponsor.toLocaleString()}원</span>
            <span className="block text-xs">미스폰 {BAERURI_FEE_POLICY.nonSponsor.toLocaleString()}원</span>
            <span className="block text-xs">게스트 {BAERURI_FEE_POLICY.guest.toLocaleString()}원</span>
          </InfoCard>
        </div>
        <div className="flex items-center gap-2 border-b border-baeruri-border px-1 pb-4 pt-1">
          <Icon name="pin" size={17} className="shrink-0 text-baeruri-pink" />
          <span className="text-sm font-medium text-baeruri-text">{event.place || "장소 확인 중"}</span>
        </div>
        <div>
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-baeruri-display text-lg">참석자 <span className="font-semibold tabular-nums text-baeruri-pink">{confirmed.length}</span></h2>
            <span className="text-xs text-baeruri-secondary">대기 {waiting.length}명</span>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {[["all","전체"],["confirmed","참석 확정"],["waiting","대기"]].map(([key,label]) => <button key={key} type="button" aria-pressed={filter===key} onClick={()=>setFilter(key)} className={`min-h-9 rounded-full px-3 text-xs font-medium ${filter===key ? "bg-baeruri-pink-soft text-baeruri-pink" : "bg-baeruri-background text-baeruri-secondary"}`}>{label}</button>)}
          </div>
          <div className="mt-1 divide-y divide-baeruri-border">
            {shownPeople.length ? shownPeople.map((person) => (
              <div key={person.id}>
                <div className="flex min-h-[58px] items-center gap-2 py-2">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-baeruri-pink-soft text-sm font-bold text-baeruri-pink">
                    {person.profileImage ? <img src={person.profileImage} alt="" className="h-full w-full object-cover"/> : String(person.name || "?").slice(0,1)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <strong className="max-w-full truncate text-sm">{person.name}</strong>
                      {person.guest ? <RoleBadge guest /> : isOperator(person) ? <RoleBadge /> : null}
                    </div>
                    <p className="mt-0.5 text-xs text-baeruri-secondary">{formatAgeGrade(person) || "급수 미정"} · {person.paused ? "휴식" : person.vote === "참석" ? "참석 확정" : "대기"}</p>
                  </div>
                  <span className="w-[105px] shrink-0 text-right text-[10px] leading-[17px] tabular-nums text-baeruri-muted sm:w-auto sm:text-xs">
                    {formatApplicationTime(person.applicationTime)}
                  </span>
                  {showSettings ? <button type="button" onClick={() => openSettings(person)} aria-label={`${person.name} 참석자 설정`} aria-expanded={editingId === person.id}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-baeruri-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">
                    <Icon name="settings" size={19}/>
                  </button> : null}
                </div>
                {showSettings && editingId === person.id ? <div className="mb-3 rounded-xl border border-baeruri-border bg-baeruri-background p-3">
                  <p className="mb-3 text-sm font-semibold">{person.name} · 참석자 설정</p>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block text-xs font-medium text-baeruri-secondary">상태
                      <select value={draftStatus} onChange={(event)=>setDraftStatus(event.target.value)} disabled={!canEditStatus || person.guest || settingsSaving}
                        className="mt-1 min-h-11 w-full rounded-lg border border-baeruri-border bg-white px-2 text-sm text-baeruri-text disabled:opacity-50">
                        <option value="approved">승인</option>
                        <option value="waiting">대기</option>
                        <option value="rejected">거절</option>
                        <option value="resting">휴식</option>
                      </select>
                    </label>
                    <label className="block text-xs font-medium text-baeruri-secondary">참가급수
                      <select value={draftLevel} onChange={(event)=>setDraftLevel(event.target.value)} disabled={!canEditGrade || settingsSaving}
                        className="mt-1 min-h-11 w-full rounded-lg border border-baeruri-border bg-white px-2 text-sm text-baeruri-text disabled:opacity-50">
                        {["S","A","B","C","D","E","F"].map((level)=><option key={level} value={level}>{level}</option>)}
                      </select>
                    </label>
                  </div>
                  {person.guest ? <p className="mt-2 text-xs text-baeruri-secondary">게스트의 승인·대기·거절은 게스트 모집 관리에서 처리해요.</p> : null}
                  {settingsMessage ? <p role="alert" className="mt-2 text-xs text-rose-700">{settingsMessage}</p> : null}
                  <div className="mt-3 flex justify-end gap-2">
                    {person.guest ? <button type="button" onClick={()=>onNavigate("게스트모집")} className="min-h-10 rounded-lg border border-baeruri-border bg-white px-3 text-xs font-semibold">게스트 관리</button> : null}
                    <button type="button" onClick={()=>setEditingId(null)} disabled={settingsSaving} className="min-h-10 rounded-lg border border-baeruri-border bg-white px-3 text-xs font-semibold">닫기</button>
                    <button type="button" onClick={()=>void saveSettings(person)} disabled={settingsSaving || (!canEditGrade && (person.guest || !canEditStatus))}
                      className="min-h-10 rounded-lg bg-baeruri-pink px-4 text-xs font-bold text-white disabled:opacity-50">{settingsSaving ? "저장 중" : "저장"}</button>
                  </div>
                </div> : null}
              </div>
            )) : <p className="py-5 text-center text-sm text-baeruri-secondary">해당하는 참석자가 없습니다.</p>}
          </div>
        </div>
        {actionError ? <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{actionError}</p> : null}
        <div className="grid grid-cols-2 gap-2 pb-3">
          <button type="button" disabled={cancelBusy || attendanceSaving || isGuest} onClick={isSignedUp ? cancelAttendance : () => onNavigate("참석투표")} className="min-h-12 rounded-2xl border border-baeruri-pink bg-white px-2 text-sm font-bold text-baeruri-pink disabled:opacity-50">{cancelBusy || attendanceSaving ? "처리 중" : isGuest ? "게스트 신청 별도" : isSignedUp ? "참석 취소" : "참석 신청"}</button>
          <button type="button" onClick={() => onNavigate("현장모드")} className="min-h-12 rounded-2xl bg-baeruri-pink px-2 text-sm font-bold text-white">게임보드</button>
        </div>
      </div> : null}

      {tab === "chat" ? <div role="tabpanel" className="mt-4">
        {currentMember?.authUserId ? <MeetingChatRoom meetingId={String(event.id)} authUserId={currentMember.authUserId} canManage={canManage} title="채팅" standalone /> : <p className="rounded-xl bg-baeruri-background p-4 text-sm">로그인 후 이용할 수 있어요.</p>}
      </div> : null}

      {tab === "results" ? <div role="tabpanel" className="mt-5">{resultsContent}</div> : null}
    </section>
  );
}

function RoleBadge({ guest = false }) {
  return <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-bold ${guest ? "bg-baeruri-lavender text-baeruri-secondary" : "bg-baeruri-pink-soft text-baeruri-pink"}`}>{guest ? "게스트" : "운영진"}</span>;
}

function InfoCard({ label, icon, children }) {
  return <div className="min-w-0 rounded-xl border border-baeruri-border bg-white p-3">
    <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-baeruri-secondary"><Icon name={icon} size={15} className="shrink-0 text-baeruri-pink" />{label}</div>
    <div className="break-words text-sm text-baeruri-text">{children}</div>
  </div>;
}

function formatMeetingTitle(event) {
  if (!event?.date) return event?.title || "이번 정모";
  const date = new Date(`${event.date}T00:00:00`);
  if (Number.isNaN(date.getTime())) return event?.title || "이번 정모";
  return `${date.getMonth() + 1}월 ${date.getDate()}일(${date.toLocaleDateString("ko-KR", { weekday: "short" })}) 정모`;
}

function formatMeetingTime(event) {
  return `${event?.start || "시간 미정"}–${event?.end || "시간 미정"}`;
}

function formatDate(value) {
  if (!value) return "날짜 확인 중";
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString("ko-KR", { month:"long", day:"numeric", weekday:"short" });
}

function formatApplicationTime(timestamp) {
  if (timestamp == null || !Number.isFinite(Number(timestamp))) return "신청 시각 미기록";
  const date = new Date(Number(timestamp));
  if (Number.isNaN(date.getTime())) return "신청 시각 미기록";
  const parts = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul", year: "numeric", month: "numeric", day: "numeric",
    hour: "numeric", minute: "numeric", hourCycle: "h23",
  }).formatToParts(date);
  const part = (type) => parts.find((item) => item.type === type)?.value || "";
  return <>{part("year")}년 {part("month")}월 {part("day")}일<br className="not-dil" />{part("hour")}시 {part("minute")}분</>;
}

