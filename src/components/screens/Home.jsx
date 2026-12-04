import React, { useRef, useState } from "react";
import { useLocalStorageState } from "../../hooks/useLocalStorage";
import { getBaeruriMemberType } from "../../utils/baeruriFees";
import { isActiveApplication } from "../../utils/attendance";
import { isActivePartnerRequest } from "../../utils/partnerRequests";
import { useGuestApplications } from "../../hooks/useGuestApplications";
import { Icon } from "../ui/Icon";
import { useMeetingGuestPayments } from "../../hooks/useMeetingGuestPayments";
import { useOpenTournament } from "../../hooks/useOpenTournament";
import { buildTournamentApplicationUrl } from "../../services/tournamentEntries";
import { PinnedAnnouncementCard } from "../announcements/PinnedAnnouncementCard";
import { HomeMeetingPreferencesSheet } from "./home/HomeMeetingPreferencesSheet";
import { DashboardRow, DesktopEventRow, DesktopMenuRow, EmptyMeeting, MeetingLoading, MobileOperatorSummary, MobileWeeklyMeeting, MyStatus, NextMeeting, OpenTournamentCard, ProfileCompletionNotice } from "./home/HomeSections";
import { getDday, getEventSummary, getHomeEvents, getMobileSchedule, getSessionViewerMemberId, getThreeWeekMeetingSlots, isViewerInPartnerRequest } from "./home/homeUtils";

const quickMenus = [
  { title: "정모", tab: "현장모드", icon: "calendar" },
  { title: "자체대회", tab: "대회", icon: "trophy" },
  { title: "회비", tab: "회비관리", icon: "wallet" },
  { title: "회원", tab: "회원", icon: "users" },
];

const GUEST_SEAT_STATUSES = new Set(["selected", "approved", "attended"]);
const GUEST_UNPAID_STATUSES = new Set(["selected", "approved"]);

export function Home({ members, events, eventsLoading = false, eventsErrorMessage = "", votes, attendance, attendanceTypes = {}, attendanceRows = [], onSubmitAttendance = null, onUpdateParticipantLevel = null, attendanceSaving = false, payments, onNavigate, onOpenEvent, onOpenChat, onOpenGuest, onOpenAnnouncement, onCreateAnnouncement, pinnedAnnouncement = null, adminMode, viewerMemberId = null, currentMember = null, visibleTabs = [], memberManagement = null }) {
  const [homeActionBusy, setHomeActionBusy] = useState(false);
  const [preferencesEvent, setPreferencesEvent] = useState(null);
  const [homeActionMessage, setHomeActionMessage] = useState({});
  const [scheduleIndex, setScheduleIndex] = useState(0);
  const [memberSearch, setMemberSearch] = useState("");
  const [rosterManageOpen, setRosterManageOpen] = useState(false);
  const [rosterActionMessage, setRosterActionMessage] = useState("");
  const scheduleScroller = useRef(null);
  const meetingSlots = getThreeWeekMeetingSlots(events);
  const scrollScheduleTo = (index) => {
    const target = Math.min(Math.max(index, 0), meetingSlots.length - 1);
    const element = scheduleScroller.current;
    if (element) element.scrollTo({ left: (element.firstElementChild?.getBoundingClientRect().width || element.clientWidth) * target + (element.firstElementChild ? 12 * target : 0), behavior: "smooth" });
    setScheduleIndex(target);
  };
  const [guestDetails] = useLocalStorageState("funcock-guest-details", {});
  const [partnerRequests] = useLocalStorageState("funcock-partner-requests", []);
  const homeEvents = getHomeEvents(events);
  const { weeklyEvent, nextEvent } = getMobileSchedule(events);
  const weeklySummary = weeklyEvent ? getEventSummary(weeklyEvent, votes, guestDetails, members) : null;
  const nextSummary = nextEvent ? getEventSummary(nextEvent, votes, guestDetails, members) : null;
  const featuredSummary = homeEvents[0] ? getEventSummary(homeEvents[0], votes, guestDetails, members) : { joinedIds: [], waiting: 0, guests: 0 };
  const unpaid = payments.filter((payment) => !payment.paid);
  const activeMembers = members.filter((member) => !member.status || member.status === "활동중");
  const effectiveViewerMemberId = getSessionViewerMemberId(viewerMemberId);
  const viewerMember = effectiveViewerMemberId == null
    ? null
    : members.find((member) => String(member.id) === String(effectiveViewerMemberId)) || null;
  const viewerStatusEvent = weeklyEvent || nextEvent;
  const isSupabaseGuest = Boolean(currentMember?.supabaseMember && getBaeruriMemberType(currentMember) === "게스트");
  const homeGuestApplications = useGuestApplications({ event: viewerStatusEvent, currentMember, enabled: Boolean(currentMember?.supabaseMember && (isSupabaseGuest || adminMode)) });
  const meetingGuestPayments = useMeetingGuestPayments({ meetingId: weeklyEvent?.id, enabled: Boolean(adminMode && currentMember?.supabaseMember && weeklyEvent) });
  const openTournament = useOpenTournament(Boolean(currentMember?.supabaseMember));
  const openTournamentApplication = () => {
    if (!openTournament) return;
    window.location.assign(buildTournamentApplicationUrl(openTournament));
  };
  const viewerVote = viewerStatusEvent && viewerMember ? votes[viewerStatusEvent.id]?.[viewerMember.id] : null;
  const viewerOnsiteStatus = viewerStatusEvent && viewerMember ? attendance?.[`${viewerStatusEvent.id}-${viewerMember.id}`] : null;
  const viewerAttendanceType = viewerStatusEvent && viewerMember ? attendanceTypes?.[viewerStatusEvent.id]?.[viewerMember.id] : null;
  const viewerPartnerRequestCount = viewerStatusEvent && viewerMember
    ? (Array.isArray(partnerRequests) ? partnerRequests : []).filter((request) => isActivePartnerRequest(request)
      && (!request.eventId || String(request.eventId) === String(viewerStatusEvent.id))
      && isViewerInPartnerRequest(request, viewerMember, members)).length
    : 0;
  const visibleTabNames = visibleTabs.map((tab) => tab.name);
  const roster = members.filter((member) => {
    const record = member.supabaseMember;
    const rawStatus = String(record?.status || member.status || "").toLowerCase();
    return getBaeruriMemberType(member) !== "게스트"
      && !["inactive", "withdrawn", "탈퇴"].includes(rawStatus)
      && record?.approval_status !== "pending"
      && record?.approval_status !== "rejected";
  }).sort((a, b) => {
    const rank = (member) => {
      if (String(member.id) === String(effectiveViewerMemberId)) return 0;
      const roles = [member.supabaseMember?.role, ...(Array.isArray(member.role) ? member.role : [member.role])];
      if (member.isRepresentativeOperator || roles.includes("representative_operator") || roles.includes("대표운영진")) return 1;
      if (roles.includes("operator") || roles.includes("운영진")) return 2;
      return 3;
    };
    return rank(a) - rank(b)
      || String(b.supabaseMember?.created_at || "").localeCompare(String(a.supabaseMember?.created_at || ""))
      || String(a.name || "").localeCompare(String(b.name || ""), "ko");
  });
  const searchedRoster = roster.filter((member) => [member.name, member.nick, member.level]
    .some((value) => String(value || "").toLocaleLowerCase().includes(memberSearch.trim().toLocaleLowerCase())));
  const managementEnabled = Boolean(adminMode && memberManagement?.canManage);
  const updateRosterRole = async (member, isOperator) => {
    if (!managementEnabled || String(member.id) === String(memberManagement.memberId)) return;
    const nextRole = isOperator ? "회원" : "운영진";
    if (!window.confirm(`${member.name}님의 권한을 ${nextRole}(으)로 변경할까요?`)) return;
    setRosterActionMessage("");
    const result = await memberManagement.updateRole(member.id, nextRole);
    setRosterActionMessage(result ? `${member.name}님의 권한을 변경했어요.` : "권한 변경에 실패했어요. 잠시 후 다시 확인해주세요.");
  };
  const expelRosterMember = async (member) => {
    if (!managementEnabled || String(member.id) === String(memberManagement.memberId)) return;
    if (!window.confirm(`${member.name}님을 모임에서 강퇴할까요?\n참석·경기·회비 기록은 보존하고 앱 접근 권한을 회수합니다.`)) return;
    setRosterActionMessage("");
    const ok = await memberManagement.expel(member.id);
    setRosterActionMessage(ok ? `${member.name}님을 강퇴 처리했어요.` : "강퇴하지 못했어요. 아래 안내를 확인해주세요.");
  };
  const canManageSchedule = visibleTabNames.includes("일정등록");
  const supabaseGuestApplications = adminMode && currentMember?.supabaseMember ? homeGuestApplications.applications : [];
  const operatorWeeklySummary = weeklySummary && adminMode && currentMember?.supabaseMember ? {
    ...weeklySummary,
    guests: supabaseGuestApplications.filter((application) => GUEST_SEAT_STATUSES.has(application.status)).length,
    waiting: weeklySummary.waitingIds.filter((id) => getBaeruriMemberType(members.find((member) => String(member.id) === String(id))) !== "게스트").length
      + supabaseGuestApplications.filter((application) => ["pending", "waiting"].includes(application.status)).length,
  } : weeklySummary;
  const legacyWeeklyPayments = weeklyEvent ? payments.filter((payment) => String(payment.eventId || payment.meetingId || payment.meeting_id || "") === String(weeklyEvent.id)) : [];
  const weeklyPaymentRows = adminMode && currentMember?.supabaseMember && !meetingGuestPayments.errorMessage ? meetingGuestPayments.payments : legacyWeeklyPayments;
  const weeklyUnpaid = adminMode && currentMember?.supabaseMember && !meetingGuestPayments.errorMessage
    ? supabaseGuestApplications.filter((application) => GUEST_UNPAID_STATUSES.has(application.status)
      && !weeklyPaymentRows.some((payment) => String(payment.member_id) === String(application.member_id) && payment.paid)).length
    : weeklyPaymentRows.filter((payment) => !payment.paid).length;
  const desktopMenus = quickMenus.filter((menu) => visibleTabNames.includes(menu.tab) || (!adminMode && menu.title === "정모"));
  const handleQuickAttendance = async (targetEvent) => {
    if (!targetEvent || homeActionBusy || attendanceSaving) return;
    if (!currentMember?.supabaseMember || !viewerMember || !onSubmitAttendance) {
      onOpenEvent(targetEvent.id, "참가자");
      return;
    }
    if (getBaeruriMemberType(viewerMember) === "게스트") {
      onOpenGuest(targetEvent.id);
      return;
    }
    const targetAttendanceType = attendanceTypes?.[targetEvent.id]?.[viewerMember.id] || null;
    const targetVote = votes?.[targetEvent.id]?.[viewerMember.id] || null;
    const active = ["attending", "waiting"].includes(targetAttendanceType)
      || (!targetAttendanceType && isActiveApplication(targetVote));
    if (!active) {
      setPreferencesEvent(targetEvent);
      return;
    }
    const nextType = "cancelled";
    // A check-in is a separate on-site operation; do not reset it from Home.
    if (active && attendance[`${targetEvent.id}-${viewerMember.id}`] === "출석") {
      setHomeActionMessage((current) => ({ ...current, [targetEvent.id]: "현장 출석 중에는 홈에서 취소할 수 없어요. 운영진에게 문의해주세요." }));
      return;
    }
    setHomeActionBusy(true);
    setHomeActionMessage((current) => ({ ...current, [targetEvent.id]: "" }));
    try {
      const result = await onSubmitAttendance({
        meetingId: targetEvent.id,
        attendanceType: nextType,
        participantLevel: nextType === "attending" ? (viewerMember.level || "C") : null,
      });
      if (!result?.ok) {
        setHomeActionMessage((current) => ({ ...current, [targetEvent.id]: result?.message || "참석 상태를 저장하지 못했어요." }));
      } else {
        setHomeActionMessage((current) => ({ ...current, [targetEvent.id]: nextType === "cancelled" ? "참석을 취소했어요."
          : result.row?.attendance_type === "waiting" ? "정원이 가득 차 대기로 신청됐어요."
          : "참석 신청이 완료됐어요." }));
      }
    } finally {
      setHomeActionBusy(false);
    }
  };

  return (
    <>
      <div className="min-[1200px]:hidden">
        <PinnedAnnouncementCard operatorDesign={true} referenceDesign={adminMode} announcement={pinnedAnnouncement} canManage={adminMode} onOpen={onOpenAnnouncement || (() => onNavigate("공지사항"))} onCreate={onCreateAnnouncement} onViewAll={() => onNavigate("공지사항")} />
        <section aria-labelledby="weekly-meeting-title">
          <h2 id="weekly-meeting-title" className={adminMode ? "mt-5 text-[16px] font-semibold leading-6 text-[#737373]" : "mt-[18px] text-lg font-semibold leading-6"}>정기모임</h2>
          {eventsErrorMessage ? <p className="mt-3 rounded-2xl bg-baeruri-yellow px-4 py-3 text-sm leading-6 text-amber-800" role="alert">{eventsErrorMessage}</p> : null}
          <div ref={scheduleScroller} onScroll={(event) => {
            const element = event.currentTarget;
            if (element.clientWidth) {
              const slideWidth = element.firstElementChild?.getBoundingClientRect().width || element.clientWidth;
              setScheduleIndex(Math.max(0, Math.min(meetingSlots.length - 1, Math.round(element.scrollLeft / (slideWidth + 12)))));
            }
          }} className="baeruri-meeting-carousel flex gap-3 snap-x snap-mandatory overflow-x-auto overscroll-x-contain scroll-smooth" aria-label="이번 주부터 다다음 주까지 정모 일정">
            {meetingSlots.map(({ label, event }, index) => (
              <div key={label} className="w-full min-w-0 shrink-0 snap-start">
                {event ? <MobileWeeklyMeeting
                  event={event}
                  members={members}
                  weekLabel={label}
                  operatorDesign={true}
                  referenceDesign={adminMode}
                  onOpenGuest={adminMode ? onOpenGuest : null}
                  summary={getEventSummary(event, votes, guestDetails, members)}
                  viewerKnown={Boolean(viewerMember)}
                  viewerVote={effectiveViewerMemberId == null ? null : votes[event.id]?.[effectiveViewerMemberId]}
                  viewerOnsiteStatus={effectiveViewerMemberId == null ? null : attendance?.[`${event.id}-${effectiveViewerMemberId}`]}
                  viewerAttendanceType={effectiveViewerMemberId == null ? null : attendanceTypes?.[event.id]?.[effectiveViewerMemberId]}
                  viewerMember={viewerMember}
                  onOpenEvent={onOpenEvent}
                  onQuickAttendance={() => handleQuickAttendance(event)}
                  onEditPreferences={() => setPreferencesEvent(event)}
                  quickAttendanceBusy={homeActionBusy || attendanceSaving}
                  quickAttendanceMessage={homeActionMessage[event.id] || ""}
                  quickAttendanceEnabled={Boolean(currentMember?.supabaseMember && viewerMember && onSubmitAttendance)}
                  isGuestMember={Boolean(viewerMember && getBaeruriMemberType(viewerMember) === "게스트")}
                /> : <div className="mt-3 flex min-h-72 flex-col justify-center rounded-[22px] border border-baeruri-border bg-white p-6 text-center">
                  <h3 className="font-baeruri-display text-lg">{label} 정모</h3>
                  <p className="mt-3 text-sm text-baeruri-secondary">{eventsLoading ? "정모 일정 확인 중…" : "아직 개설되지 않은 정모예요."}</p>
                  {canManageSchedule && !eventsLoading ? <button type="button" onClick={() => onNavigate("일정등록")} className="mt-4 min-h-12 rounded-xl bg-baeruri-pink px-4 text-sm font-bold text-white">정모 미리 개설하기</button> : null}
                </div>}
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-center gap-2 sm:mt-3" role="group" aria-label="정모 주차 선택">
            {meetingSlots.map(({ label }, index) => <button key={label} type="button" onClick={() => scrollScheduleTo(index)} aria-label={`${label} 정모 보기`} aria-current={scheduleIndex === index ? "true" : undefined} className={`h-2 rounded-full transition-all ${scheduleIndex === index ? "w-5 bg-[#353535]" : "w-2 bg-[#BCBCBC]"}`} />)}
          </div>
        </section>

        {currentMember ? <section className={adminMode ? "mt-5 pb-16" : "mt-8"} aria-label="모임 인원 목록">
          <div className="flex items-center justify-between gap-2">
            <h2 className={adminMode ? "text-[16px] font-semibold text-[#737373]" : "text-lg font-semibold"}>모임인원 ({roster.length})</h2>
            {managementEnabled ? <button type="button" onClick={() => { setRosterManageOpen((open) => !open); setRosterActionMessage(""); }}
              aria-expanded={rosterManageOpen}
              className={`flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-semibold ${rosterManageOpen ? "bg-baeruri-pink-soft text-baeruri-pink" : "text-[#6B7280]"}`}>
              <Icon name="users" size={16}/>{rosterManageOpen ? "관리 완료" : "관리"}
            </button> : visibleTabNames.includes("회원") ? <button type="button" onClick={() => onNavigate("회원")} className="flex min-h-11 items-center gap-1 text-sm text-[#6B7280]"><Icon name="users" size={16}/>회원 목록</button> : null}
          </div>
          <label className={adminMode ? "mt-2 flex h-12 items-center gap-2 rounded-full border border-[#E6E6E6] bg-white px-4 shadow-[0_1px_4px_rgba(0,0,0,0.04)]" : "mt-4 flex h-16 items-center gap-3 rounded-[22px] border border-[#DDDDDD] bg-[#F6F6F6] px-4"}>
            <Icon name="search" size={18} className="shrink-0 text-[#9A9A9A]"/>
            <input aria-label="모임 인원 검색" placeholder="모임 인원 검색" value={memberSearch}
              onChange={(event)=>setMemberSearch(event.target.value)}
              className={adminMode ? "min-w-0 flex-1 bg-transparent text-[14px] text-[#444] outline-none placeholder:text-[#B3B3B3]" : "min-w-0 flex-1 bg-transparent text-[16px] outline-none"}/>
          </label>
          {rosterManageOpen ? <p className="mt-3 text-xs leading-5 text-baeruri-secondary">운영진 임명·해제와 강퇴는 실제 회원 권한을 변경해요. 본인과 모임장은 보호되며, 강퇴 시 기존 기록은 보존돼요.</p> : null}
          {(rosterActionMessage || (rosterManageOpen && memberManagement?.error)) ? <p role="status" className="mt-2 rounded-xl bg-baeruri-background px-3 py-2 text-xs leading-5">
            {memberManagement?.error || rosterActionMessage}
          </p> : null}
          <div className={adminMode ? "mt-1 space-y-0" : "mt-3 space-y-1"}>
            {searchedRoster.map((member, idx) => {
              const roles = [member.supabaseMember?.role, ...(Array.isArray(member.role) ? member.role : [member.role])];
              const isLeader = Boolean(member.isRepresentativeOperator || roles.includes("representative_operator") || roles.includes("대표운영진"));
              const isOperator = isLeader || roles.includes("operator") || roles.includes("운영진");
              const role = isLeader ? "모임장" : isOperator ? "운영진" : "";
              const birthYear = Number(String(member.birthDate || member.supabaseMember?.birth_date || member.birthYear || "").slice(0,4));
              const ageGroup = birthYear >= 1900 && birthYear <= new Date().getFullYear()
                ? `${Math.floor((new Date().getFullYear() - birthYear) / 10) * 10}` : "";
              const gender = member.genderCode === "female" || ["여","female"].includes(member.gender) ? "여"
                : member.genderCode === "male" || ["남","male"].includes(member.gender) ? "남" : "";
              const detail = [gender, `${ageGroup}${member.level || ""}`].filter(Boolean).join(" ");
              const self = String(member.id) === String(memberManagement?.memberId);
              const roleBusy = memberManagement?.savingRoleMemberIds?.some((id) => String(id) === String(member.id));
              const expelBusy = memberManagement?.expellingMemberIds?.some((id) => String(id) === String(member.id));
              const disabled = self || isLeader || roleBusy || expelBusy;
              const last = searchedRoster[idx-1];
              const lastRoles = last ? [last.supabaseMember?.role, ...(Array.isArray(last.role) ? last.role : [last.role])] : [];
              const lastOperator = last && (last.isRepresentativeOperator || lastRoles.some((value) => ["representative_operator","대표운영진","operator","운영진"].includes(value)));
              const heading = rosterManageOpen && (idx === 0 || Boolean(lastOperator) !== Boolean(isOperator)) ? (isOperator ? "운영진 임명 회원" : "일반 회원") : null;
              return <React.Fragment key={member.id}>
                {heading ? <h3 className="px-1 pb-1 pt-4 text-sm font-bold">{heading}</h3> : null}
                <div className={adminMode ? `flex min-h-[58px] items-center gap-2.5 py-1.5 ${rosterManageOpen ? "flex-wrap" : ""}` : "flex min-h-[104px] items-center gap-4 py-4"}>
                  <span className={adminMode ? "relative flex h-10 w-10 shrink-0 items-center justify-center" : "relative flex h-[72px] w-[72px] shrink-0 items-center justify-center"}>
                    {member.profileImage ? <img src={member.profileImage} alt="" className={adminMode ? "h-10 w-10 rounded-full object-cover" : "h-[72px] w-[72px] rounded-full object-cover"}/> : <span className={adminMode ? "h-10 w-10 rounded-full bg-[#A7A7A7]" : "h-[72px] w-[72px] rounded-full bg-[#A7A7A7]"}/>}
                    {isOperator ? <span role="img" aria-label={isLeader ? "모임장" : "운영진"} title={isLeader ? "모임장" : "운영진"}
                      className={`absolute bottom-[-1px] left-[-1px] flex items-center justify-center rounded-full border-2 border-white shadow-sm ${adminMode ? "h-[18px] w-[18px]" : "h-[23px] w-[23px]"} ${isLeader ? "bg-[#2498E5]" : "bg-[#FF6375]"}`}>
                      <svg aria-hidden="true" width={adminMode ? 11 : 15} height={adminMode ? 11 : 15} viewBox="0 0 24 24" fill="none">
                        <path d="M3.2 7.5 8.2 11l3.8-6 3.8 6 5-3.5-1.7 10.3H4.9L3.2 7.5Z" fill="white"/>
                        <path d="M5.4 20h13.2" stroke="white" strokeWidth="1.8" strokeLinecap="round"/>
                      </svg>
                    </span> : null}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <strong className={adminMode ? "truncate text-[14px] font-semibold leading-5 text-[#191919]" : "truncate text-[18px] leading-6"}>{member.name}</strong>
                      
                    </div>
                    <p className={adminMode ? "mt-0 text-[12px] leading-4 text-[#6B7280]" : "mt-1 text-[16px] leading-5 text-[#6B7280]"}>{detail || "급수 미입력"}</p>
                  </div>
                  {rosterManageOpen && managementEnabled ? <div className={adminMode ? "ml-auto flex max-w-full flex-wrap justify-end gap-1" : "flex shrink-0 gap-1"}>
                    <button type="button" disabled={disabled} onClick={() => void updateRosterRole(member, isOperator)}
                      className={`min-h-10 rounded-lg border px-2 text-[11px] font-semibold disabled:opacity-40 ${isOperator ? "border-[#FF6375] bg-white text-[#FF6375]" : "border-[#FF6375] bg-[#FF6375] text-white"}`}>
                      {isOperator ? "운영진해제" : "운영진임명"}
                    </button>
                    <button type="button" disabled={disabled} onClick={() => void expelRosterMember(member)}
                      className="min-h-10 rounded-lg bg-[#808080] px-2 text-[11px] font-semibold text-white disabled:opacity-40">강퇴</button>
                  </div> : null}
                </div>
              </React.Fragment>;
            })}
            {!searchedRoster.length ? <p className="rounded-xl bg-white px-4 py-6 text-center text-sm text-baeruri-secondary">검색 결과가 없어요.</p> : null}
          </div>
          {rosterManageOpen && managementEnabled ? <button type="button" onClick={() => onNavigate("회원")}
            className="mt-3 min-h-11 w-full rounded-xl border border-baeruri-border text-sm font-semibold text-baeruri-secondary">전체 회원 관리 화면</button> : null}
          {!rosterManageOpen && canManageSchedule ? <div className="sticky bottom-3 flex justify-end pointer-events-none">
            <button type="button" aria-label="정모 수동 추가" onClick={() => onNavigate("일정등록")}
              className={adminMode ? "pointer-events-auto fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom))] right-5 z-30 flex h-12 w-12 items-center justify-center rounded-full bg-[#FF6375] text-[#FFCCD3] shadow-md" : "pointer-events-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#FF6375] text-[#FFCCD3] shadow-md"}>
              <Icon name="edit" size={23}/>
            </button>
          </div> : null}
        </section> : null}
        {openTournament ? <OpenTournamentCard tournament={openTournament} onApply={openTournamentApplication} /> : null}

        {currentMember && (!currentMember.birthDate || !currentMember.genderCode) ? <ProfileCompletionNotice onNavigate={onNavigate} /> : null}

        {viewerMember && !adminMode && !currentMember ? (
          <MyStatus
            event={viewerStatusEvent}
            member={viewerMember}
            vote={viewerVote}
            onsiteStatus={viewerOnsiteStatus}
            attendanceType={viewerAttendanceType}
            partnerRequestCount={viewerPartnerRequestCount}
            guestDetail={guestDetails[viewerMember.id]}
            guestApplication={homeGuestApplications.ownApplication}
            supabaseGuest={isSupabaseGuest}
          />
        ) : null}

      </div>

      {preferencesEvent && viewerMember && currentMember?.supabaseMember && onSubmitAttendance ? (
        <HomeMeetingPreferencesSheet
          key={preferencesEvent.id}
          meeting={preferencesEvent}
          member={viewerMember}
          attendanceRow={attendanceRows.find((row) => String(row.meeting_id) === String(preferencesEvent.id) && String(row.member_id) === String(viewerMember.id))}
          hasApplication={["attending", "waiting"].includes(attendanceTypes?.[preferencesEvent.id]?.[viewerMember.id]) || isActiveApplication(votes?.[preferencesEvent.id]?.[viewerMember.id])}
          onSubmitAttendance={onSubmitAttendance}
          onUpdateParticipantLevel={onUpdateParticipantLevel}
          onSaved={(meetingId, message) => setHomeActionMessage((current) => ({ ...current, [meetingId]: message }))}
          onClose={() => setPreferencesEvent(null)}
        />
      ) : null}

      <div className="hidden space-y-8 min-[1200px]:block">
        <section className="flex items-end justify-between">
          <div>
            <p className="text-sm font-semibold text-baeruri-pink">{adminMode ? "운영진 홈" : "배루리 홈"}</p>
            <h1 className="font-baeruri-display mt-1 text-[29px]">{adminMode ? "이번 주 운영을 정리해요" : "이번 주 배루리 일정"}</h1>
            <p className="mt-2 text-sm text-baeruri-secondary">일정과 확인할 업무를 한 화면에서 살펴보세요.</p>
          </div>
          <p className="text-sm font-medium text-baeruri-muted">{new Date().toLocaleDateString("ko-KR", { month: "long", day: "numeric", weekday: "long" })}</p>
        </section>

        <PinnedAnnouncementCard announcement={pinnedAnnouncement} canManage={adminMode} onOpen={onOpenAnnouncement || (() => onNavigate("공지사항"))} onCreate={onCreateAnnouncement} onViewAll={() => onNavigate("공지사항")} />


        <div className="grid grid-cols-[minmax(0,1.35fr)_minmax(20rem,0.65fr)] gap-10">
          <section aria-labelledby="desktop-events-title">
            <div className="flex min-h-12 items-center justify-between border-b border-baeruri-text pb-3">
              <h2 id="desktop-events-title" className="font-baeruri-display text-[23px]">다가오는 모임</h2>
              {canManageSchedule ? <button type="button" onClick={() => onNavigate("일정등록")} className="min-h-12 px-2 text-sm font-semibold text-baeruri-pink">일정 관리</button> : null}
            </div>
            {eventsErrorMessage ? <p className="mt-4 rounded-2xl bg-baeruri-yellow px-4 py-3 text-sm leading-6 text-amber-800" role="alert">{eventsErrorMessage}</p> : null}
            {homeEvents.length ? homeEvents.map((event) => (
              <DesktopEventRow key={event.id} event={event} summary={getEventSummary(event, votes, guestDetails, members)} onOpenEvent={onOpenEvent} onOpenGuest={onOpenGuest} adminMode={adminMode} viewerMember={viewerMember} />
            )) : eventsLoading ? <MeetingLoading /> : <EmptyMeeting onNavigate={onNavigate} canManageSchedule={canManageSchedule} desktop />}
            {openTournament ? <OpenTournamentCard tournament={openTournament} onApply={openTournamentApplication} desktop /> : null}
          </section>
          <div className="space-y-8">
            <section aria-labelledby="check-title">
              <div className="flex items-center justify-between border-b border-baeruri-text pb-3">
                <h2 id="check-title" className="font-baeruri-display text-[23px]">{adminMode ? "확인할 업무" : "모임 현황"}</h2>
                <Icon name={adminMode ? "bell" : "users"} size={20} className="text-baeruri-pink" />
              </div>
              <div className="divide-y divide-baeruri-border">
                {adminMode ? <>
                  <DashboardRow label="미입금" value={`${unpaid.length}건`} onClick={() => onNavigate("정산관리")} />
                  <DashboardRow label="활동 회원" value={`${activeMembers.length}명`} onClick={() => onNavigate("회원")} />
                  <DashboardRow label="대기 신청" value={`${featuredSummary.waiting}명`} onClick={() => onNavigate("참석관리")} />
                </> : <>
                  <DashboardRow label="이번 주 참석 확정" value={`${featuredSummary.joinedIds.length}명`} onClick={() => onNavigate("참석투표")} />
                  <DashboardRow label="이번 주 대기" value={`${featuredSummary.waiting}명`} onClick={() => onNavigate("참석투표")} />
                </>}
              </div>
            </section>

            <section aria-labelledby="management-title">
              <div className="flex items-center justify-between border-b border-baeruri-text pb-3">
                <h2 id="management-title" className="font-baeruri-display text-[23px]">{adminMode ? "운영 바로가기" : "바로가기"}</h2>
                <button type="button" onClick={() => onNavigate("더보기")} className="min-h-12 px-2 text-sm font-semibold text-baeruri-secondary">전체 메뉴</button>
              </div>
              <div className="grid grid-cols-2 divide-x divide-y divide-baeruri-border border-b border-baeruri-border">
                {desktopMenus.map((menu) => <DesktopMenuRow key={menu.title} menu={menu} onNavigate={onNavigate} />)}
              </div>
            </section>
          </div>
        </div>
      </div>
    </>
  );
}
