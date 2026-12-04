import React from "react";
import { useMeetingPartners } from "../../../hooks/useMeetingPartners";
import { getBaeruriMemberType } from "../../../utils/baeruriFees";
import { Icon } from "../../ui/Icon";
import { Avatar } from "../../ui/Avatar";
import { TOURNAMENT_EVENT_OPTIONS } from "../../../utils/tournaments";
import { formatMeetingDate, formatMeetingDateLong, getDday, getHomeAttendanceLabel, getHomeGuestStatus } from "./homeUtils";

const TOURNAMENT_EVENT_LABELS = new Map(TOURNAMENT_EVENT_OPTIONS);

export function OpenTournamentCard({ tournament, onApply, desktop = false }) {
  const heldOn = formatTournamentDate(tournament.held_on);
  const competitionLabel = tournament.competition_type === "individual_points" ? "개인 점수전" : "팀 대회";
  const eventLabel = TOURNAMENT_EVENT_LABELS.get(tournament.event_type) || "자체대회";

  return (
    <section className={desktop ? "mt-8" : "mt-6 border-t border-baeruri-border pt-5"} aria-labelledby={`open-tournament-title-${desktop ? "desktop" : "mobile"}`}>
      <div className={desktop ? "flex items-center justify-between border-b border-baeruri-text pb-3" : "flex items-center justify-between gap-3 px-1"}>
        <h2 id={`open-tournament-title-${desktop ? "desktop" : "mobile"}`} className={`font-baeruri-display ${desktop ? "text-[23px]" : "text-[19px]"}`}>자체대회 참가 신청</h2>
        <span className="rounded-full bg-baeruri-pink-soft px-3 py-1.5 text-xs font-bold text-baeruri-pink">접수 중</span>
      </div>
      <article className={`${desktop ? "mt-4" : "mt-3"} rounded-[20px] border border-baeruri-border bg-white p-4`}>
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-baeruri-pink-soft text-baeruri-pink"><Icon name="trophy" size={21} /></span>
          <div className="min-w-0 flex-1">
            <h3 className="font-baeruri-display break-keep text-lg text-baeruri-text">{tournament.name}</h3>
            <p className="mt-1 text-sm font-medium tabular-nums text-baeruri-secondary">{heldOn}</p>
            <p className="mt-1 text-xs text-baeruri-muted">{competitionLabel} · {eventLabel}</p>
          </div>
        </div>
        <button type="button" onClick={onApply} className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-baeruri-pink px-4 text-sm font-bold text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink focus-visible:ring-offset-2">
          참가 신청 <Icon name="chevronRight" size={17} />
        </button>
      </article>
    </section>
  );
}

function formatTournamentDate(value) {
  if (!value) return "개최일 확인 중";
  const [year, month, day] = String(value).split("-").map(Number);
  if (!year || !month || !day) return String(value);
  return new Date(year, month - 1, day).toLocaleDateString("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit" });
}

export function MobileWeeklyMeeting({ event, members = [], summary, viewerKnown, viewerVote, viewerOnsiteStatus, viewerAttendanceType, viewerMember, onOpenEvent, onQuickAttendance, onEditPreferences = null, quickAttendanceBusy = false, quickAttendanceMessage = "", quickAttendanceEnabled = false, isGuestMember = false, weekLabel = "이번 주", operatorDesign = false, referenceDesign = false, onOpenGuest = null }) {
  const directory = useMeetingPartners({meetingId:event.id, enabled:Boolean(operatorDesign && quickAttendanceEnabled && viewerMember?.id && !isGuestMember)});
  const [actionsExpanded, setActionsExpanded] = React.useState(false);
  const ownRequest = directory.requests.find(row => String(row.requester_id) === String(viewerMember?.id));
  const partnerName = directory.participants.find(person => String(person.id) === String(ownRequest?.partner_id))?.name;
  const actualPartnerStatus = directory.ready ? (ownRequest?.partner_id ? partnerName || "신청함" : "신청 안함") : directory.error ? "확인 필요" : "확인 중";
  const attendanceLabel = viewerKnown ? getHomeAttendanceLabel(viewerVote, viewerOnsiteStatus, viewerAttendanceType) : null;
  const total = summary.joinedIds.length;
  const guests = Math.min(summary.guests, total);
  const memberCount = total - guests;
  const progress = Number(event.capacity) > 0 ? Math.min(100, Math.round(total / Number(event.capacity) * 100)) : 0;
  const activeApplication = ["attending", "waiting"].includes(viewerAttendanceType)
    || (!viewerAttendanceType && ["참석", "신청", "대기신청"].includes(viewerVote));
  const waiting = viewerAttendanceType === "waiting" || viewerVote === "대기신청";
  const buttonLabel = quickAttendanceBusy ? "처리 중..." : isGuestMember ? "게스트 신청 확인"
    : activeApplication ? (waiting ? "대기 취소" : "참석 취소") : "참석";
  const openDetail = () => onOpenEvent(event.id, "운동정보");
  const quickAction = () => onQuickAttendance?.();
  if (referenceDesign) {
    const localToday = new Date();
    const todayKey = [localToday.getFullYear(), String(localToday.getMonth() + 1).padStart(2, "0"), String(localToday.getDate()).padStart(2, "0")].join("-");
    const isClosed = event.status === "closed" || event.closed === true || event.isClosed === true || Boolean(event.date && String(event.date) < todayKey);
    return (
      <section aria-label={`${event.title || weekLabel} 정모 요약`} className="relative mt-2 rounded-[20px] border border-[#E7E7E7] bg-white px-3.5 pb-3 pt-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
        <button type="button" aria-label={`${event.title || weekLabel} 상세 보기`} onClick={openDetail}
          className="absolute inset-0 z-0 rounded-[20px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6375]" />
        <div className="pointer-events-none relative z-10">
          <div className="flex min-w-0 items-start justify-between gap-2">
            <h3 className="min-w-0 break-keep text-[17px] font-semibold leading-6 tracking-[-0.4px] text-[#434343]">
              {event.title || formatMeetingDateLong(event) + " 정모"}
            </h3>
            {isClosed ? <span className="shrink-0 rounded-full bg-[#F3F4F6] px-2.5 py-1 text-xs font-semibold text-[#777]">마감</span> :
              attendanceLabel && attendanceLabel !== "미신청" ? <span className="shrink-0 rounded-full bg-[#FFF1F4] px-2.5 py-1 text-xs font-semibold text-[#FF6375]">{attendanceLabel}</span> : null}
          </div>
          <dl className="mt-2 space-y-1 text-[12px] leading-[18px]">
            <div className="flex gap-3"><dt className="w-7 shrink-0 text-[#929090]">일시</dt><dd className="min-w-0 text-[#626262]">{formatMeetingDate(event)} {event.start || "시간 확인 중"}{event.end ? ` ~ ${event.end}` : ""}</dd></div>
            {event.place ? <div className="flex gap-3"><dt className="w-7 shrink-0 text-[#929090]">장소</dt><dd className="min-w-0 break-words text-[#626262]">{event.place}</dd></div> : null}
            <div className="flex gap-3"><dt className="w-7 shrink-0 text-[#929090]">비고</dt><dd className="min-w-0 break-words text-[#626262]">{event.memo || "없음"}</dd></div>
            <div className="flex gap-3"><dt className="w-7 shrink-0 text-[#929090]">참석</dt><dd className="text-[#626262]">{total}명 참석중 {event.capacity ? `(${total}/${event.capacity})` : ""}</dd></div>
          </dl>
          <div className="mt-2.5 flex items-center gap-1 overflow-hidden" aria-label="참석 회원 프로필">
            {(summary.joinedIds || []).slice(0, 7).map((id) => {
              const person = members.find((item) => String(item.id) === String(id));
              return person
                ? <Avatar key={id} person={person} name={person.name} width={29} height={29} className="h-[29px] w-[29px] rounded-full" fallbackClassName="bg-[#A7A7A7] text-white" />
                : <span key={id} className="h-[29px] w-[29px] shrink-0 rounded-full bg-[#A7A7A7]" />;
            })}
            {(summary.joinedIds || []).length > 7 ? <span className="flex h-[29px] w-[29px] shrink-0 items-center justify-center rounded-full bg-[#777] text-[10px] font-semibold text-white">+{summary.joinedIds.length - 7}</span> : null}
            {!total ? <span className="text-xs text-[#929090]">아직 참석 신청한 회원이 없어요.</span> : null}
          </div>
          {!isClosed ? <div className="pointer-events-auto relative z-20 mt-2.5">
            <button type="button" onClick={() => setActionsExpanded((value) => !value)} aria-expanded={actionsExpanded}
              className="flex min-h-9 w-full items-center justify-center gap-1 rounded-lg bg-[#F8F8F8] text-[11px] font-medium text-[#777] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6375]">
              {actionsExpanded ? "참석 관리 접기" : "참석·파트너 관리"}
              <Icon name={actionsExpanded ? "chevronLeft" : "chevronRight"} size={14} />
            </button>
            {actionsExpanded ? <div className="mt-3 space-y-2">
              {Number(event.capacity) > 0 ? <div role="progressbar" aria-label="정모 참석 신청 비율" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} className="h-1.5 w-full overflow-hidden rounded-full bg-[#FFCCD3]"><div className="h-full rounded-full bg-[#FF6375]" style={{ width: `${progress}%` }} /></div> : null}
              <button type="button" onClick={quickAction} disabled={quickAttendanceBusy} className={`min-h-11 w-full rounded-xl border border-[#FF6375] px-3 text-sm font-semibold disabled:opacity-50 ${activeApplication && !isGuestMember ? "bg-white text-[#FF6375]" : "bg-[#FF6375] text-white"}`}>{buttonLabel}</button>
              {quickAttendanceMessage ? <p role="status" className="text-xs text-[#626262]">{quickAttendanceMessage}</p> : null}
              <div className="grid grid-cols-2 gap-2">
                {[[ "회원", memberCount ], [ "게스트", guests ]].map(([label, count]) => <button key={label} type="button" onClick={() => label === "게스트" && onOpenGuest ? onOpenGuest(event.id) : onOpenEvent(event.id, "참가자")} className="flex min-h-12 flex-col items-center justify-center rounded-lg bg-[#F7F7F7] text-xs text-[#626262]">{label}<strong className="text-base text-[#434343]">{count}명</strong></button>)}
              </div>
              {!isGuestMember ? <div className="flex items-center justify-end gap-2 text-xs"><button type="button" onClick={activeApplication ? onEditPreferences : quickAction} disabled={quickAttendanceBusy} className="min-h-9 text-[#FF6375] underline disabled:opacity-50">파트너 요청</button><span className="font-semibold text-[#6B7280]">{actualPartnerStatus}</span></div> : null}
            </div> : null}
          </div> : null}
        </div>
      </section>
    );
  }
  if (operatorDesign) return (
    <section className="relative mt-3 rounded-[24px] border border-[#E2E2E2] bg-white px-5 pb-5 pt-5 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
      <button type="button" aria-label={(event.title || weekLabel) + " 상세 보기"} onClick={openDetail} className="absolute inset-0 z-0 rounded-[24px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink" />
      <div className="pointer-events-none relative z-10">
        <div className="flex items-start justify-between gap-3">
          <h3 className="min-w-0 break-keep pt-1 text-[21px] font-semibold leading-[1.35] tracking-[-0.5px] text-[#434343]">{event.title || formatMeetingDateLong(event) + " 정모"}</h3>
          {event.isClosed || event.closed === true || event.status === "closed" ? <span className="shrink-0 rounded-full bg-[#FFF1F4] px-4 py-2 text-sm font-semibold text-[#FF6375]">마감</span> : attendanceLabel && attendanceLabel !== "미신청" ? <span className="shrink-0 rounded-full bg-[#FFF1F4] px-4 py-2 text-sm font-semibold text-[#FF6375]">{attendanceLabel}</span> : null}
        </div>
        <div className="mt-4 space-y-3 text-[15px] leading-6">
          <div className="flex gap-4"><span className="w-10 shrink-0 text-[#929090]">일시</span><span className="text-[#4F4F4F]">{formatMeetingDate(event)} {event.start || "시간 확인 중"}{event.end ? " ~ " + event.end : ""}</span></div>
          <div className="flex gap-4"><span className="w-10 shrink-0 text-[#929090]">비고</span><span className="break-words text-[#4F4F4F]">{event.memo || "없음"}</span></div>
          <div className="flex gap-4"><span className="w-10 shrink-0 text-[#929090]">참석</span><span className="text-[#4F4F4F]">{total}명 참석중{event.capacity ? " (" + total + "/" + event.capacity + ")" : ""}</span></div>
        </div>
        <div className="mt-5 flex items-center gap-2.5 overflow-hidden" aria-label="참석 회원 프로필">
          {(summary.joinedIds || []).slice(0, 7).map((id) => {
            const person = members.find((member) => String(member.id) === String(id));
            return person ? <Avatar key={id} person={person} name={person.name} alt="" width={58} height={58} className="h-[58px] w-[58px] rounded-full" fallbackClassName="bg-[#A7A7A7] text-white" /> : <span key={id} className="h-[58px] w-[58px] shrink-0 rounded-full bg-[#A7A7A7]" />;
          })}
          {(summary.joinedIds || []).length > 7 ? <span className="flex h-[58px] w-[58px] shrink-0 items-center justify-center rounded-full bg-[#777777]/80 text-sm font-semibold text-white">+{summary.joinedIds.length - 7}</span> : null}
          {!(summary.joinedIds || []).length ? <span className="py-2 text-sm text-baeruri-secondary">아직 참석 확정 회원이 없어요.</span> : null}
        </div>
        {Number(event.capacity) > 0 ? <div role="progressbar" aria-label="정모 참석 신청 비율" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-[#FFCCD3]"><div className="h-full rounded-full bg-[#FF6375]" style={{ width: `${progress}%` }} /></div> : null}
        <button type="button" onClick={quickAction} disabled={quickAttendanceBusy} className={`pointer-events-auto relative z-20 mt-4 min-h-12 w-full rounded-xl border border-[#FF6375] px-4 text-base disabled:opacity-50 ${activeApplication && !isGuestMember ? "bg-white text-[#FF6375]" : "bg-[#FF6375] text-white"}`}>{buttonLabel}</button>
        {quickAttendanceMessage ? <p role="status" className="mt-2 text-sm text-baeruri-secondary">{quickAttendanceMessage}</p> : null}
        <div className="pointer-events-auto relative z-20 mt-4">
          <h4 className="mb-2 text-sm font-semibold text-[#434343]">회원 현황</h4>
          <div className="grid grid-cols-2 gap-2">{[["회원", memberCount], ["게스트", guests]].map(([label, count]) => <button key={label} type="button" onClick={() => label === "게스트" && onOpenGuest ? onOpenGuest(event.id) : onOpenEvent(event.id, "참가자")} className="flex min-h-[62px] flex-col items-center justify-center rounded-xl bg-[#F8F8F8] p-2 text-center"><span className="text-xs text-[#6B7280]">{label}</span><strong className="mt-1 text-lg text-[#434343]">{count}명</strong></button>)}</div>
        </div>
        {!isGuestMember ? <div className="pointer-events-auto relative z-20 mt-3 flex items-center justify-end gap-2 text-sm"><button type="button" disabled={quickAttendanceBusy} onClick={activeApplication ? onEditPreferences : quickAction} className="min-h-9 text-[#FF6375] underline disabled:opacity-50">파트너 요청</button><span className="font-semibold text-[#6B7280]">{actualPartnerStatus}</span></div> : null}
      </div>
    </section>
  );
  return (
    <section aria-labelledby={`featured-meeting-heading-${event.id}`} className="relative mt-2 rounded-[22px] border border-rose-200 bg-rose-50/50 p-3.5 sm:mt-3 sm:p-4">
      <button type="button" aria-label={`${event.title || "이번 정모"} 상세 보기`} onClick={openDetail} className="absolute inset-0 z-0 rounded-[22px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink" />
      <div className="pointer-events-none relative z-10">
        <div className="flex min-h-9 items-center justify-between gap-3 sm:min-h-11">
          <span className="font-semibold text-baeruri-pink">{weekLabel} 정모</span>
          <Icon name="chevronRight" size={18} className="text-baeruri-pink" />
        </div>
        <h3 id={`featured-meeting-heading-${event.id}`} className="mt-1.5 font-baeruri-display break-keep text-[19px] leading-snug sm:mt-2 sm:text-xl">{event.title || formatMeetingDateLong(event) + " 정모"}</h3>
        <p className="mt-2 flex items-center gap-2 text-sm text-baeruri-secondary sm:mt-3"><Icon name="clock" size={16}/>{event.start || "시간 확인 중"} ~ {event.end || "시간 확인 중"}</p>
        <p className="mt-2 flex items-center gap-2 text-sm text-baeruri-secondary"><Icon name="pin" size={16}/>{event.place || "장소 확인 중"}</p>
        <div className="mt-3 flex items-center justify-between gap-2 sm:mt-4">
          <p className="text-sm tabular-nums text-baeruri-secondary">참석 {total}명 {event.capacity ? `/ 정원 ${event.capacity}명` : ""}</p>
          {attendanceLabel && attendanceLabel !== "미신청" ? <span className="shrink-0 rounded-full bg-baeruri-pink-soft px-3 py-1 text-xs font-semibold text-baeruri-pink">{attendanceLabel}</span> : null}
        </div>
        {Number(event.capacity) > 0 ? <div role="progressbar" aria-label="정모 참석 신청 비율" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-rose-200 sm:mt-3"><div className="h-full rounded-full bg-baeruri-pink" style={{ width: `${progress}%` }}/></div> : null}
        <button type="button" onClick={quickAction} disabled={quickAttendanceBusy} className={`pointer-events-auto relative z-20 mt-3 min-h-12 w-full rounded-xl px-4 text-center text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink focus-visible:ring-offset-2 disabled:opacity-50 ${activeApplication && !isGuestMember ? "border border-baeruri-pink bg-white text-baeruri-pink" : "bg-baeruri-pink text-white"}`}>{buttonLabel}</button>
        {activeApplication && !isGuestMember && onEditPreferences ? <button type="button" onClick={onEditPreferences} disabled={quickAttendanceBusy} className="pointer-events-auto relative z-20 mt-2 min-h-10 w-full rounded-xl border border-baeruri-pink bg-white px-3 text-xs font-semibold text-baeruri-pink disabled:opacity-50">급수·파트너 수정</button> : null}
        {quickAttendanceMessage ? <p role="status" className="mt-2 break-keep text-xs font-semibold text-baeruri-secondary">{quickAttendanceMessage}</p> : null}
        {!quickAttendanceEnabled && !isGuestMember ? <p className="mt-2 text-xs text-baeruri-secondary">참석 버튼을 누르면 정모 상세에서 신청할 수 있어요.</p> : null}
        <h4 className="mt-3.5 font-baeruri-display text-base sm:mt-5">회원 현황</h4>
        <div className="mt-2 grid grid-cols-2 gap-2" aria-label="이번 정모 참석 회원 유형별 인원">
          <div className="rounded-xl bg-white px-3 py-2.5 text-center sm:p-3"><p className="text-xs text-baeruri-secondary">회원</p><strong className="mt-1 block text-xl tabular-nums text-baeruri-text">{members}명</strong></div>
          <div className="rounded-xl bg-white px-3 py-2.5 text-center sm:p-3"><p className="text-xs text-baeruri-secondary">게스트</p><strong className="mt-1 block text-xl tabular-nums text-baeruri-text">{guests}명</strong></div>
        </div>
      </div>
    </section>
  );
}

export function NextMeeting({ event, summary, onOpenEvent }) {
  const isMixedMeeting = event.meetingType === "mixed";
  return (
    <section className="mt-7 border-t border-baeruri-border pt-5" aria-labelledby="next-meeting-title">
      <h2 id="next-meeting-title" className="font-baeruri-display px-1 text-[19px]">다음 일정</h2>
      <button type="button" onClick={() => onOpenEvent(event.id, "참가자")} className="mt-3 flex min-h-16 w-full items-center justify-between gap-4 border-b border-baeruri-border px-1 pb-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">
        <span className="min-w-0">
          <span className="flex min-w-0 flex-wrap items-center gap-2">
            <strong className="truncate text-sm">{formatMeetingDateLong(event)} · {event.start || "시간 확인 중"}</strong>
            {isMixedMeeting ? <MixedMeetingBadge /> : null}
          </span>
          <span className="mt-1 block truncate text-xs text-baeruri-secondary">{event.place || "장소 확인 중"}</span>
          <span className="mt-1 block text-xs font-semibold tabular-nums text-baeruri-text">{summary.joinedIds.length}명 참석중{event.capacity ? ` / ${event.capacity}명` : ""}</span>
        </span>
        <Icon name="chevronRight" size={18} className="shrink-0 text-baeruri-muted" />
      </button>
    </section>
  );
}

export function MobileOperatorSummary({ event, summary, unpaidCount, onNavigate, onOpenGuest }) {
  const metrics = [
    ["참석", `${summary.joinedIds.length}명`],
    ["게스트", `${summary.guests}명`],
    ["대기", `${summary.waiting}명`],
    ["미입금", `${unpaidCount}건`],
  ];
  return (
    <section className="mt-6 border-t border-baeruri-border pt-5" aria-labelledby="mobile-operator-summary-title">
      <div className="flex items-center justify-between gap-3 px-1">
        <div><p className="text-xs font-semibold text-baeruri-pink">오늘의 운영</p><h2 id="mobile-operator-summary-title" className="font-baeruri-display mt-1 text-[20px]">정모 운영 요약</h2></div>
        <button type="button" onClick={() => onNavigate("일정등록")} className="min-h-12 px-2 text-sm font-semibold text-baeruri-secondary">일정 수정</button>
      </div>
      <dl className="mt-3 grid grid-cols-4 divide-x divide-baeruri-border rounded-[18px] bg-baeruri-background px-2 py-3 text-center">
        {metrics.map(([label, value]) => <div key={label} className="min-w-0 px-1"><dt className="text-[11px] text-baeruri-muted">{label}</dt><dd className="mt-1 text-sm font-bold tabular-nums text-baeruri-text">{value}</dd></div>)}
      </dl>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <OperatorAction icon="users" label="참가자 관리" onClick={() => onNavigate("참석관리")} />
        <OperatorAction icon="check" label="초대 확인" onClick={() => onOpenGuest(event.id)} />
        <OperatorAction icon="activity" label="게임 운영" primary onClick={() => onNavigate("현장모드")} />
      </div>
    </section>
  );
}

function OperatorAction({ icon, label, onClick, primary = false }) {
  return <button type="button" onClick={onClick} className={`flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-2xl border px-1 text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink ${primary ? "border-baeruri-pink-soft bg-baeruri-pink-soft text-baeruri-pink" : "border-baeruri-border bg-white text-baeruri-secondary"}`}><Icon name={icon} size={18} /><span className="whitespace-nowrap">{label}</span></button>;
}

export function MeetingLoading() {
  return <p className="mt-3 rounded-[22px] border border-baeruri-border bg-white px-5 py-6 text-sm text-baeruri-secondary" role="status">Supabase 정모 일정을 불러오고 있어요.</p>;
}

export function MyStatus({ event, member, vote, onsiteStatus, attendanceType, partnerRequestCount, guestDetail, guestApplication, supabaseGuest = false }) {
  const isGuestMember = getBaeruriMemberType(member) === "게스트";
  const attendanceLabel = event ? getHomeAttendanceLabel(vote, onsiteStatus, attendanceType) : "확인할 정모 없음";
  const guestStatus = event ? getHomeGuestStatus(guestDetail, event.id, vote, guestApplication, supabaseGuest) : "모집 일정 확인 중";
  return (
    <section className="mt-7 border-t border-baeruri-border pt-5" aria-labelledby="my-status-title">
      <h2 id="my-status-title" className="font-baeruri-display px-1 text-[19px]">내 상태</h2>
      <dl className="mt-2 divide-y divide-baeruri-border px-1 text-sm">
        {!isGuestMember ? <StatusRow label="내 참석" value={attendanceLabel} emphasize={["참석중", "현장 출석"].includes(attendanceLabel)} /> : null}
        {isGuestMember ? <StatusRow label="게스트 신청" value={guestStatus} emphasize={guestStatus === "승인"} /> : null}
        <StatusRow label="파트너 요청" value={partnerRequestCount ? `${partnerRequestCount}건` : "없음"} />
      </dl>
    </section>
  );
}

export function ProfileCompletionNotice({ onNavigate }) {
  return <button type="button" onClick={() => onNavigate("내정보")} className="mt-5 flex min-h-14 w-full items-center justify-between gap-4 rounded-2xl bg-baeruri-sky px-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink"><span><strong className="block text-sm text-baeruri-text">프로필 정보를 보완해주세요</strong><span className="mt-1 block break-keep text-xs text-baeruri-secondary">생년월일과 성별은 혼복데이 대진에 사용됩니다.</span></span><Icon name="chevronRight" size={18} className="shrink-0 text-baeruri-secondary" /></button>;
}

function StatusRow({ label, value, emphasize = false }) {
  return <div className="flex min-h-12 items-center justify-between gap-4"><dt className="text-baeruri-secondary">{label}</dt><dd className={`font-semibold ${emphasize ? "text-baeruri-pink" : "text-baeruri-text"}`}>{value}</dd></div>;
}

export function DesktopEventRow({ event, summary, onOpenEvent, onOpenGuest, adminMode, viewerMember }) {
  const canOpenGuest = adminMode;
  const isMixedMeeting = event.meetingType === "mixed";
  return (
    <article className="grid grid-cols-[72px_minmax(0,1fr)_auto] items-center gap-5 border-b border-baeruri-border py-5">
      <span className="rounded-full bg-baeruri-pink-soft px-3 py-2 text-center text-xs font-bold tabular-nums text-baeruri-pink">{getDday(event.date)}</span>
      <div className="min-w-0">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h3 className="font-baeruri-display break-keep text-xl">{event.title || "배루리 정모"}</h3>
          {isMixedMeeting ? <MixedMeetingBadge /> : null}
        </div>
        <p className="mt-1 break-keep text-sm leading-6 text-baeruri-secondary">{formatMeetingDate(event)} · {event.start}–{event.end} · {event.place || "장소 확인 중"}</p>
        <p className="mt-1 text-xs text-baeruri-muted">비용 {event.cost || "없음"} · {summary.joinedIds.length}명 참석중{event.capacity ? ` / ${event.capacity}명` : ""}</p>
      </div>
      <div className="flex items-center gap-2 min-[1440px]:gap-5">
        <span className="hidden text-sm text-baeruri-secondary min-[1440px]:inline"><strong className="mr-1 tabular-nums text-baeruri-text">{summary.joinedIds.length}</strong>참석</span>
        <span className="hidden text-xs font-semibold text-baeruri-pink min-[1440px]:inline">{summary.recruitment.label}</span>
        {canOpenGuest ? <button type="button" onClick={() => onOpenGuest(event.id)} className="min-h-12 px-2 text-sm font-semibold text-baeruri-secondary">초대 관리</button> : null}
        <button type="button" onClick={() => onOpenEvent(event.id, "참가자")} className="flex min-h-12 items-center gap-1 px-2 text-sm font-semibold text-baeruri-text">{adminMode ? "운영 열기" : "정모 보기"} <Icon name="chevronRight" size={17} /></button>
      </div>
    </article>
  );
}

function EventAction({ icon, label, onClick, primary = false, disabled = false }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={`flex min-h-12 items-center justify-center gap-2 rounded-2xl border text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink disabled:cursor-not-allowed disabled:bg-baeruri-background disabled:text-baeruri-muted ${primary ? "border-baeruri-pink-soft bg-baeruri-pink-soft text-baeruri-pink" : "border-baeruri-border bg-white text-baeruri-secondary hover:text-baeruri-text"}`}>
      <Icon name={icon} size={19} />{label}
    </button>
  );
}

function MixedMeetingBadge() {
  return <span className="shrink-0 rounded-full bg-baeruri-pink-soft px-2.5 py-1 text-[11px] font-bold text-baeruri-pink">혼복데이</span>;
}

export function EmptyMeeting({ onNavigate, canManageSchedule = false, desktop = false }) {
  return (
    <div className={`flex min-h-14 items-center justify-between gap-3 px-1 ${desktop ? "border-b border-baeruri-border" : "border-y border-baeruri-border"}`}>
      <span className="flex min-w-0 items-center gap-2 text-sm font-medium text-baeruri-secondary">
        <Icon name="calendar" size={18} className="shrink-0 text-baeruri-pink" />
        <span className="break-keep">이번 주 예정된 정모가 없어요</span>
      </span>
      {canManageSchedule ? (
        <button type="button" onClick={() => onNavigate("일정등록")} className="flex min-h-12 shrink-0 items-center gap-1 rounded-xl px-2 text-xs font-semibold text-baeruri-pink transition-colors hover:bg-baeruri-pink-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">
          <Icon name="plus" size={15} />정모 만들기
        </button>
      ) : null}
    </div>
  );
}

export function DesktopMenuRow({ menu, onNavigate }) {
  return (
    <button type="button" onClick={() => onNavigate(menu.tab)} className="flex min-h-16 items-center gap-3 px-4 text-left text-sm font-semibold text-baeruri-secondary transition-colors hover:bg-white hover:text-baeruri-pink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">
      <Icon name={menu.icon} size={19} />
      <span>{menu.title}</span>
    </button>
  );
}

export function DashboardRow({ label, value, onClick }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-14 w-full items-center justify-between text-left text-sm hover:text-baeruri-pink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">
      <span className="text-baeruri-secondary">{label}</span>
      <span className="flex items-center gap-2 font-semibold text-baeruri-text">{value}<Icon name="chevronRight" size={17} className="text-baeruri-muted" /></span>
    </button>
  );
}
