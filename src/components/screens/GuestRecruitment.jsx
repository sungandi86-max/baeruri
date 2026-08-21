import React, { useEffect, useState } from "react";
import { useLocalStorageState } from "../../hooks/useLocalStorage";
import { BAERURI_FEE_POLICY, getBaeruriMemberType } from "../../utils/baeruriFees";
import { Icon } from "../ui/Icon";
import { ATTENDANCE_VOTE, getGuestApplicationStatus } from "../../utils/attendance";
import { getMemberDisplayName } from "../../utils/identity";
import { isEligibleGuestRecruitmentMember } from "../../utils/guest";
import { useGuestApplications } from "../../hooks/useGuestApplications";
import { GUEST_APPLICATION_LABELS } from "../../services/guestApplications";

export function GuestRecruitment(props) {
  if (props.currentMember?.supabaseMember) return <SupabaseGuestRecruitment {...props} />;
  return <LegacyGuestRecruitment {...props} />;
}

function SupabaseGuestRecruitment({ events, eventId, votes, setVotes, payments, members, currentMember, adminMode }) {
  const [guestDetails, setGuestDetails] = useLocalStorageState("funcock-guest-details", {});
  const [feePolicy] = useLocalStorageState("baeruri-fee-policy", BAERURI_FEE_POLICY);
  const [feedback, setFeedback] = useState("");
  const event = events.find((item) => String(item.id) === String(eventId)) || pickEvent(events);
  const guestData = useGuestApplications({ event, currentMember });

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
        next[id] = {
          ...previous,
          name: member.name || previous.name || "게스트 회원",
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

  if (!event) return <GuestNoMeeting />;

  const summary = getGuestSummary(event, votes, guestDetails, payments, members);
  const phase = getRecruitmentPhase(event, summary.remaining);
  const guestFee = Number(guestData.feeSetting?.guest_fee ?? feePolicy.guest ?? BAERURI_FEE_POLICY.guest);
  const rowCounts = getSupabaseApplicationCounts(guestData.applications);
  const canApplyAsGuest = currentMember.approvalStatus === "approved"
    && currentMember.supabaseMember?.status === "active"
    && currentMember.supabaseMember?.member_type === "guest";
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
    if (status === "approved" && summary.remaining <= 0 && !alreadyOccupiesSeat) {
      setFeedback("잔여석이 없어 승인할 수 없습니다.");
      return;
    }
    const result = await guestData.changeStatus(application.id, status);
    setFeedback(result.message);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <GuestHeader event={event} />
      <div className="grid gap-6 min-[1200px]:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <section className="space-y-5" aria-labelledby="guest-status-title">
          <div className="rounded-[22px] border border-baeruri-border bg-white p-5">
            <div className="flex items-start justify-between gap-4"><div><span className="rounded-full bg-baeruri-pink-soft px-3 py-1.5 text-xs font-semibold text-baeruri-pink">{phase.label}</span><h2 id="guest-status-title" className="font-baeruri-display mt-4 text-[23px]">잔여 {summary.remaining}자리</h2></div><Icon name="users" className="text-baeruri-pink" /></div>
            <dl className="mt-5 grid grid-cols-3 divide-x divide-baeruri-border text-center"><GuestMetric label="참가 확정" value={rowCounts.approved} /><GuestMetric label="신청 확인" value={rowCounts.pending} /><GuestMetric label="대기" value={rowCounts.waiting} /></dl>
            <p className="mt-5 rounded-2xl bg-baeruri-background p-4 text-sm leading-6 text-baeruri-secondary"><span className="block break-keep">회원 신청 · 목요일 13:00 마감</span><span className="block break-keep">잔여석 확인 후 게스트 모집 시작</span><span className="block break-keep">게스트 신청 · 금요일 18:00 마감</span></p>
            {guestData.loading ? <GuestNotice>게스트 신청 상태를 확인하고 있어요.</GuestNotice> : guestData.errorMessage ? <GuestNotice error>{guestData.errorMessage}</GuestNotice> : !guestData.meeting ? <GuestNotice>이 정모의 Supabase 연결을 준비하고 있어요. 운영진이 정모 연결을 완료하면 신청할 수 있습니다.</GuestNotice> : canApplyAsGuest ? <SupabaseGuestAction phase={phase} application={guestData.ownApplication} saving={guestData.saving} onApply={submitApplication} onCancel={cancelApplication} /> : <GuestNotice>게스트 회원으로 승인된 사용자만 게스트 모집에 신청할 수 있어요.</GuestNotice>}
            {feedback ? <p className="mt-3 break-keep text-center text-xs leading-5 text-baeruri-secondary" role="status">{feedback}</p> : null}
          </div>
          <GuestConditions guestFee={guestFee} />
        </section>

        <section aria-labelledby="guest-list-title">
          <div className="flex min-h-12 items-center justify-between border-b border-baeruri-text pb-3"><h2 id="guest-list-title" className="font-baeruri-display text-[22px]">게스트 신청 현황</h2>{adminMode ? <button type="button" onClick={guestData.refresh} disabled={guestData.loading} className="min-h-12 px-2 text-sm font-semibold text-baeruri-pink disabled:opacity-50">새로고침</button> : null}</div>
          {adminMode ? (guestData.loading ? <GuestListMessage>신청자 목록을 불러오고 있어요.</GuestListMessage> : guestData.applications.length ? <div className="divide-y divide-baeruri-border">{guestData.applications.map((application) => <SupabaseGuestRow key={application.id} application={application} saving={guestData.saving} canApprove={["pending", "approved"].includes(application.status) || summary.remaining > 0} onStatus={(status) => changeStatus(application, status)} />)}</div> : <GuestEmpty />) : <GuestListMessage>내 신청 상태만 확인할 수 있어요. 신청자 정보는 운영진에게만 표시됩니다.</GuestListMessage>}
        </section>
      </div>
    </div>
  );
}

function LegacyGuestRecruitment({ events, eventId, votes, setVotes, payments, setPayments, members, viewerMemberId = null, adminMode, onNavigate }) {
  const [guestDetails, setGuestDetails] = useLocalStorageState("funcock-guest-details", {});
  const [feePolicy] = useLocalStorageState("baeruri-fee-policy", BAERURI_FEE_POLICY);
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const [sessionMemberId, setSessionMemberId] = useState(() => getSessionViewerMemberId(viewerMemberId) || "");
  const [feedback, setFeedback] = useState("");
  const event = events.find((item) => String(item.id) === String(eventId)) || pickEvent(events);

  if (!event) {
    return (
      <section className="flex items-center gap-5 py-10">
        <img src="/brand/baeruri-bear.png" alt="TEAM BAERURI 곰돌이 캐릭터" width="800" height="800" className="h-24 w-24 object-contain" />
        <div><h1 className="font-baeruri-display text-[24px]">모집할 정모가 없어요</h1><p className="mt-2 text-sm text-baeruri-secondary">정모 일정이 등록되면 회원 신청 마감 후 게스트 모집 상태를 확인할 수 있어요.</p></div>
      </section>
    );
  }

  const summary = getGuestSummary(event, votes, guestDetails, payments, members);
  const phase = getRecruitmentPhase(event, summary.remaining);
  const guestFee = Number(feePolicy.guest || BAERURI_FEE_POLICY.guest);
  const eligibleGuestMembers = members.filter(isEligibleGuestRecruitmentMember);
  const sessionViewerMemberId = viewerMemberId ?? sessionMemberId;
  const viewerMember = members.find((member) => String(member.id) === String(sessionViewerMemberId)) || null;
  const eligibleViewer = isEligibleGuestRecruitmentMember(viewerMember) ? viewerMember : null;
  const selectSessionMember = (memberId) => {
    setSessionMemberId(memberId);
    try {
      if (memberId) sessionStorage.setItem("baeruri-current-member-id", memberId);
      else sessionStorage.removeItem("baeruri-current-member-id");
    } catch {}
  };
  const submitApplication = () => {
    if (!phase.canApply) { setFeedback("현재는 게스트 신청 기간이 아닙니다."); return; }
    const applicationMemberId = adminMode ? selectedMemberId : eligibleViewer?.id;
    const member = eligibleGuestMembers.find((item) => String(item.id) === String(applicationMemberId));
    if (!member) { setFeedback("승인된 실명 게스트 회원을 선택해주세요."); return; }
    const id = String(member.id);
    if (votes[event.id]?.[id]) { setFeedback("이미 이 정모에 신청했어요."); return; }
    const appliedAt = new Date().toISOString();
    setGuestDetails((current) => ({
      ...current,
      [id]: {
        ...(current[id] || {}),
        name: member.name.trim(),
        nick: member.nick || "",
        level: member.level,
        gender: member.gender,
        memberType: "게스트",
        applicationStatus: "승인대기",
        applications: { ...(current[id]?.applications || {}), [event.id]: { status: "승인대기", appliedAt } },
      },
    }));
    setVotes((current) => ({ ...current, [event.id]: { ...(current[event.id] || {}), [id]: ATTENDANCE_VOTE.applied } }));
    setSelectedMemberId("");
    setFeedback("게스트 신청이 접수됐어요. 운영진 승인 후 참가가 확정됩니다.");
  };
  const updateGuestStatus = (row, status) => {
    const alreadyOccupiesSeat = [ATTENDANCE_VOTE.applied, ATTENDANCE_VOTE.confirmed].includes(row.vote);
    if (status === "승인" && !alreadyOccupiesSeat && summary.remaining <= 0) { setFeedback("잔여석이 없어 승인할 수 없습니다."); return; }
    const vote = status === "승인" ? ATTENDANCE_VOTE.confirmed : status === "거절" ? ATTENDANCE_VOTE.cancelled : ATTENDANCE_VOTE.waiting;
    setGuestDetails((current) => ({
      ...current,
      [row.id]: {
        ...(current[row.id] || {}),
        applicationStatus: status,
        applications: { ...(current[row.id]?.applications || {}), [event.id]: { ...(current[row.id]?.applications?.[event.id] || {}), status, updatedAt: new Date().toISOString() } },
      },
    }));
    setVotes((current) => ({ ...current, [event.id]: { ...(current[event.id] || {}), [row.id]: vote } }));
    if (status === "승인") {
      setPayments((current) => current.some((item) => item.id === `${event.id}-${row.id}`) ? current : [{ id: `${event.id}-${row.id}`, eventId: event.id, nick: row.name, category: "게스트", amount: guestFee, paid: false }, ...current]);
    } else {
      setPayments((current) => current.filter((item) => String(item.id) !== `${event.id}-${row.id}`));
    }
    setFeedback(`${row.name} 신청을 ${status} 처리했습니다.`);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="border-b border-baeruri-border pb-5">
        <p className="text-sm font-semibold text-baeruri-pink">게스트 모집</p>
        <h1 className="font-baeruri-display mt-1 text-[26px]">{event.title || "TEAM BAERURI 정모"}</h1>
        <p className="mt-2 text-sm leading-6 text-baeruri-secondary">{formatEvent(event)} · {event.place || "장소 확인 중"}</p>
      </header>

      <div className="grid gap-6 min-[1200px]:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <section className="space-y-5" aria-labelledby="guest-status-title">
          <div className="rounded-[22px] border border-baeruri-border bg-white p-5">
            <div className="flex items-start justify-between gap-4"><div><span className="rounded-full bg-baeruri-pink-soft px-3 py-1.5 text-xs font-semibold text-baeruri-pink">{phase.label}</span><h2 id="guest-status-title" className="font-baeruri-display mt-4 text-[23px]">잔여 {summary.remaining}자리</h2></div><Icon name="users" className="text-baeruri-pink" /></div>
            <dl className="mt-5 grid grid-cols-3 divide-x divide-baeruri-border text-center"><GuestMetric label="회원" value={summary.members} /><GuestMetric label="게스트" value={summary.guests} /><GuestMetric label="대기" value={summary.waiting} /></dl>
            <p className="mt-5 rounded-2xl bg-baeruri-background p-4 text-sm leading-6 text-baeruri-secondary"><span className="block break-keep">회원 신청 · 목요일 13:00 마감</span><span className="block break-keep">잔여석 확인 후 게스트 모집 시작</span><span className="block break-keep">게스트 신청 · 금요일 18:00 마감</span></p>
            {phase.canApply ? <GuestApplicationActions adminMode={adminMode} eligibleGuestMembers={eligibleGuestMembers} selectedMemberId={selectedMemberId} setSelectedMemberId={setSelectedMemberId} eligibleViewer={eligibleViewer} viewerMember={viewerMember} sessionMemberId={sessionMemberId} onSelectSessionMember={selectSessionMember} onSubmit={submitApplication} /> : <button type="button" disabled className="mt-4 min-h-12 w-full rounded-2xl bg-baeruri-border px-4 text-sm font-semibold text-baeruri-muted">{phase.actionLabel}</button>}
            {feedback ? <p className="mt-3 break-keep text-center text-xs leading-5 text-baeruri-secondary" role="status">{feedback}</p> : null}
          </div>

          <div className="rounded-[22px] border border-baeruri-border bg-white p-5">
            <h2 className="font-baeruri-display text-[20px]">신청 조건</h2>
            <ul className="mt-4 space-y-3 text-sm leading-6 text-baeruri-secondary">
              <Condition>여자복식 구 D조 이상</Condition>
              <Condition>초심 우승 또는 D조 입상 이상</Condition>
              <Condition>TEAM BAERURI 앱 가입 후 신청</Condition>
              <Condition>실명 등록 및 게스트 회원 승인 필수</Condition>
              <Condition>게스트비 {guestFee.toLocaleString("ko-KR")}원 · 입장료와 셔틀콕 포함</Condition>
            </ul>
          </div>
        </section>

        <section aria-labelledby="guest-list-title">
          <div className="flex min-h-12 items-center justify-between border-b border-baeruri-text pb-3"><h2 id="guest-list-title" className="font-baeruri-display text-[22px]">게스트 신청 현황</h2>{adminMode ? <button type="button" onClick={() => onNavigate("참석투표")} className="min-h-12 px-2 text-sm font-semibold text-baeruri-pink">신청 관리</button> : null}</div>
          {adminMode ? (summary.rows.length ? <div className="divide-y divide-baeruri-border">{summary.rows.map((row) => {
            const alreadyOccupiesSeat = [ATTENDANCE_VOTE.applied, ATTENDANCE_VOTE.confirmed].includes(row.vote);
            return <GuestRow key={row.id} row={row} onStatus={(status) => updateGuestStatus(row, status)} canApprove={row.status !== "승인" && (alreadyOccupiesSeat || summary.remaining > 0)} />;
          })}</div> : <GuestEmpty />) : <div className="py-10 text-center"><p className="font-baeruri-display text-xl">모집 현황만 안내해요</p><p className="mt-2 break-keep text-sm leading-6 text-baeruri-secondary">신청자 실명과 게스트비 상태는 운영진 모드에서만 확인할 수 있습니다.</p></div>}
        </section>
      </div>
    </div>
  );
}

function GuestApplicationActions({ adminMode, eligibleGuestMembers, selectedMemberId, setSelectedMemberId, eligibleViewer, viewerMember, sessionMemberId, onSelectSessionMember, onSubmit }) {
  if (adminMode) {
    return <div className="mt-4 space-y-2"><select value={selectedMemberId} onChange={(event) => setSelectedMemberId(event.target.value)} aria-label="게스트 신청 회원" className="min-h-12 w-full rounded-2xl border border-baeruri-border bg-white px-4 text-sm outline-none focus:border-baeruri-pink"><option value="">승인된 실명 게스트 회원 선택</option>{eligibleGuestMembers.map((member) => <option key={member.id} value={member.id}>{getMemberDisplayName(member)} · {member.level || "급수 미입력"}</option>)}</select><button type="button" onClick={onSubmit} className="min-h-12 w-full rounded-2xl bg-baeruri-pink px-4 text-sm font-semibold text-white">이 정모에 게스트 신청</button></div>;
  }
  if (eligibleViewer) return <button type="button" onClick={onSubmit} className="mt-4 min-h-12 w-full rounded-2xl bg-baeruri-pink px-4 text-sm font-semibold text-white">이 정모에 게스트 신청</button>;
  if (viewerMember) return <p className="mt-4 rounded-2xl bg-baeruri-background px-4 py-3 text-sm leading-6 text-baeruri-secondary">게스트 회원으로 승인된 사용자만 게스트 모집에 신청할 수 있어요.</p>;
  return <div className="mt-4 rounded-2xl bg-baeruri-background p-4"><p className="break-keep text-sm font-semibold leading-6 text-baeruri-text">이미 승인된 게스트 회원인가요?</p><select aria-label="내 회원 정보" value={sessionMemberId} onChange={(event) => onSelectSessionMember(event.target.value)} className="mt-3 min-h-12 w-full rounded-2xl border border-baeruri-border bg-white px-4 text-sm outline-none focus:border-baeruri-pink"><option value="">내 이름 선택</option>{eligibleGuestMembers.map((member) => <option key={member.id} value={member.id}>{getMemberDisplayName(member)} · {member.level || "급수 미입력"}</option>)}</select><p className="mt-4 break-keep text-sm leading-6 text-baeruri-secondary">게스트 신청을 하려면 먼저 <span className="whitespace-nowrap">TEAM BAERURI 앱 가입</span>과 운영진 승인이 필요해요.</p><a href="/join" className="mt-3 inline-flex min-h-12 w-full items-center justify-center rounded-2xl bg-baeruri-pink px-4 text-sm font-semibold text-white">가입하기</a></div>;
}

function GuestNoMeeting() {
  return <section className="flex items-center gap-5 py-10"><img src="/brand/baeruri-bear.png" alt="TEAM BAERURI 곰돌이 캐릭터" width="800" height="800" className="h-24 w-24 object-contain" /><div><h1 className="font-baeruri-display text-[24px]">모집할 정모가 없어요</h1><p className="mt-2 text-sm text-baeruri-secondary">정모 일정이 등록되면 회원 신청 마감 후 게스트 모집 상태를 확인할 수 있어요.</p></div></section>;
}

function GuestHeader({ event }) {
  return <header className="border-b border-baeruri-border pb-5"><p className="text-sm font-semibold text-baeruri-pink">게스트 모집</p><h1 className="font-baeruri-display mt-1 text-[26px]">{event.title || "TEAM BAERURI 정모"}</h1><p className="mt-2 text-sm leading-6 text-baeruri-secondary">{formatEvent(event)} · {event.place || "장소 확인 중"}</p></header>;
}

function GuestConditions({ guestFee }) {
  return <div className="rounded-[22px] border border-baeruri-border bg-white p-5"><h2 className="font-baeruri-display text-[20px]">신청 조건</h2><ul className="mt-4 space-y-3 text-sm leading-6 text-baeruri-secondary"><Condition>여자복식 구 D조 이상</Condition><Condition>초심 우승 또는 D조 입상 이상</Condition><Condition>TEAM BAERURI 앱 가입 후 신청</Condition><Condition>실명 등록 및 게스트 회원 승인 필수</Condition><Condition>게스트비 {guestFee.toLocaleString("ko-KR")}원 · 입장료와 셔틀콕 포함</Condition></ul></div>;
}

function GuestNotice({ children, error = false }) {
  return <p className={`mt-4 break-keep rounded-2xl px-4 py-3 text-sm leading-6 ${error ? "bg-rose-50 text-rose-700" : "bg-baeruri-background text-baeruri-secondary"}`} role={error ? "alert" : "status"}>{children}</p>;
}

function GuestListMessage({ children }) {
  return <div className="py-10 text-center"><p className="break-keep text-sm leading-6 text-baeruri-secondary">{children}</p></div>;
}

function SupabaseGuestAction({ phase, application, saving, onApply, onCancel }) {
  if (application) {
    const cancellable = ["pending", "waiting"].includes(application.status);
    const canReapply = application.status === "cancelled" && phase.canApply;
    return <div className="mt-4 rounded-2xl bg-baeruri-background p-4"><div className="flex items-center justify-between gap-3"><span className="text-sm text-baeruri-secondary">내 신청 상태</span><strong className="text-sm text-baeruri-text">{GUEST_APPLICATION_LABELS[application.status] || application.status}</strong></div>{cancellable ? <button type="button" disabled={saving} onClick={onCancel} className="mt-3 min-h-12 w-full rounded-2xl border border-baeruri-border bg-white px-4 text-sm font-semibold text-baeruri-secondary disabled:opacity-50">신청 취소</button> : null}{canReapply ? <button type="button" disabled={saving} onClick={onApply} className="mt-3 min-h-12 w-full rounded-2xl bg-baeruri-pink px-4 text-sm font-semibold text-white disabled:opacity-50">{saving ? "다시 신청 중" : "다시 신청하기"}</button> : null}</div>;
  }
  return <button type="button" disabled={!phase.canApply || saving} onClick={onApply} className="mt-4 min-h-12 w-full rounded-2xl bg-baeruri-pink px-4 text-sm font-semibold text-white disabled:bg-baeruri-border disabled:text-baeruri-muted">{saving ? "신청 저장 중" : phase.actionLabel}</button>;
}

function SupabaseGuestRow({ application, saving, canApprove, onStatus }) {
  const member = application.member || {};
  const appliedAt = application.applied_at ? new Date(application.applied_at).toLocaleString("ko-KR", { dateStyle: "medium", timeStyle: "short" }) : "신청일 미기록";
  return <article className="py-4"><div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div className="flex min-w-0 items-start gap-3">{application.avatarUrl ? <img src={application.avatarUrl} alt={`${member.name || "게스트"} 프로필`} className="h-12 w-12 shrink-0 rounded-full object-cover" /> : <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-baeruri-pink-soft text-sm font-semibold text-baeruri-pink">{String(member.name || "게").slice(0, 1)}</span>}<div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><strong className="text-sm">{member.name || "게스트 회원"}</strong><span className="rounded-full bg-baeruri-lavender px-2 py-1 text-[10px] font-semibold text-baeruri-secondary">{GUEST_APPLICATION_LABELS[application.status] || application.status}</span></div><p className="mt-1 break-keep text-xs leading-5 text-baeruri-secondary">{member.birth_year || "출생연도 미입력"} · {member.level || "급수 미입력"} · {appliedAt}</p>{application.note ? <p className="mt-1 break-keep text-xs leading-5 text-baeruri-muted">{application.note}</p> : null}</div></div><div className="flex flex-wrap gap-2"><button type="button" disabled={saving || !canApprove} onClick={() => onStatus("approved")} className="min-h-12 rounded-full bg-baeruri-pink-soft px-4 text-xs font-semibold text-baeruri-pink disabled:opacity-40">승인</button><button type="button" disabled={saving} onClick={() => onStatus("waiting")} className="min-h-12 rounded-full border border-baeruri-border px-4 text-xs font-semibold disabled:opacity-40">대기</button><button type="button" disabled={saving} onClick={() => onStatus("rejected")} className="min-h-12 rounded-full border border-baeruri-border px-4 text-xs font-semibold text-rose-600 disabled:opacity-40">거절</button></div></div></article>;
}

function getSupabaseApplicationCounts(applications) {
  return applications.reduce((counts, application) => ({ ...counts, [application.status]: (counts[application.status] || 0) + 1 }), { pending: 0, waiting: 0, approved: 0 });
}

function getSessionViewerMemberId(viewerMemberId) {
  if (viewerMemberId != null) return viewerMemberId;
  try { return sessionStorage.getItem("baeruri-current-member-id") || null; }
  catch { return null; }
}

function GuestRow({ row, onStatus, canApprove }) {
  return <article className="py-4"><div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><div className="flex flex-wrap items-center gap-2"><strong className="text-sm">{row.name}</strong>{row.nick ? <span className="text-xs text-baeruri-secondary">({row.nick})</span> : null}<span className="rounded-full bg-baeruri-lavender px-2 py-1 text-[10px] font-semibold text-baeruri-secondary">게스트 회원</span></div><p className="mt-1 text-xs text-baeruri-secondary">{row.level || "급수 확인"} · {row.meeting} · {row.appliedAt || "신청일 미기록"} · {row.status}</p><p className="mt-1 text-xs text-baeruri-muted">참가 {row.vote === "참석" ? "확정" : "미확정"} · 게스트비 {row.paid ? "입금 완료" : "미확인"}</p></div><div className="flex flex-wrap gap-2"><button type="button" disabled={!canApprove} onClick={() => onStatus("승인")} className="min-h-12 rounded-full bg-baeruri-pink-soft px-4 text-xs font-semibold text-baeruri-pink disabled:opacity-40">승인</button><button type="button" onClick={() => onStatus("대기")} className="min-h-12 rounded-full border border-baeruri-border px-4 text-xs font-semibold">대기</button><button type="button" onClick={() => onStatus("거절")} className="min-h-12 rounded-full border border-baeruri-border px-4 text-xs font-semibold text-rose-600">거절</button></div></div></article>;
}

function GuestEmpty() { return <div className="py-10 text-center"><p className="font-baeruri-display text-xl">아직 게스트 신청이 없어요</p><p className="mt-2 text-sm text-baeruri-secondary">승인된 게스트는 정모 참가자와 자동대진 대기열에 함께 표시됩니다.</p></div>; }

function GuestMetric({ label, value }) { return <div><strong className="block text-xl tabular-nums">{value}</strong><span className="mt-1 block text-xs text-baeruri-secondary">{label}</span></div>; }
function Condition({ children }) { return <li className="flex gap-2"><Icon name="shield" size={17} className="mt-1 shrink-0 text-baeruri-pink" /><span className="break-keep">{children}</span></li>; }

function pickEvent(events) {
  const sorted = [...events].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  return sorted.find((event) => event.date >= today) || sorted.at(-1);
}

function getGuestSummary(event, votes, guestDetails, payments, members) {
  const entries = Object.entries(votes[event.id] || {});
  const joined = entries.filter(([, vote]) => vote === "참석");
  const occupied = entries.filter(([, vote]) => [ATTENDANCE_VOTE.applied, ATTENDANCE_VOTE.confirmed].includes(vote));
  const memberIds = new Set(members.map((member) => String(member.id)));
  const rows = entries.filter(([id]) => {
    const member = members.find((item) => String(item.id) === String(id));
    return member ? getBaeruriMemberType(member) === "게스트" : !memberIds.has(String(id)) || Boolean(guestDetails[id]);
  }).map(([id, vote]) => {
    const detail = guestDetails[id] || {};
    const member = members.find((item) => String(item.id) === String(id));
    const application = detail.applications?.[event.id] || {};
    const payment = payments.find((item) => String(item.eventId) === String(event.id) && String(item.id) === `${event.id}-${id}`);
    return { id, vote, name: member?.name || detail.name || "과거 게스트", nick: member?.nick || detail.nick || "", level: member?.level || detail.level, meeting: event.title || "정모", appliedAt: application.appliedAt ? new Date(application.appliedAt).toLocaleDateString("ko-KR") : detail.createdAt || "", status: getGuestApplicationStatus(detail, event.id, vote), paid: Boolean(payment?.paid) };
  });
  const guestIds = new Set(rows.filter((row) => row.vote === ATTENDANCE_VOTE.confirmed).map((row) => String(row.id)));
  const memberCount = joined.filter(([id]) => !guestIds.has(String(id))).length;
  return { members: memberCount, guests: guestIds.size, waiting: entries.filter(([, vote]) => vote === "대기신청").length, remaining: Math.max((event.capacity || 0) - occupied.length, 0), rows };
}

function getRecruitmentPhase(event, remaining) {
  const eventDate = new Date(`${event.date}T00:00:00`);
  const memberClose = new Date(eventDate); memberClose.setDate(memberClose.getDate() - 2); memberClose.setHours(13, 0, 0, 0);
  const guestClose = new Date(eventDate); guestClose.setDate(guestClose.getDate() - 1); guestClose.setHours(18, 0, 0, 0);
  const eventEnd = new Date(eventDate); eventEnd.setHours(23, 59, 59, 999);
  const now = new Date();
  if (now < memberClose) return { label: "회원 신청 중", canApply: false, actionLabel: "회원 신청 마감 후 오픈" };
  if (remaining <= 0) return { label: "신청 마감", canApply: false, actionLabel: "잔여 자리가 없어요" };
  if (now < guestClose) return { label: "게스트 모집 중", canApply: true, actionLabel: "게스트 신청" };
  if (now < eventDate) return { label: "신청 마감", canApply: false, actionLabel: "게스트 신청 마감" };
  if (now <= eventEnd) return { label: "정모 진행", canApply: false, actionLabel: "정모가 진행 중이에요" };
  return { label: "정모 종료", canApply: false, actionLabel: "종료된 정모예요" };
}

function formatEvent(event) {
  const date = new Date(`${event.date}T00:00:00`);
  const label = Number.isNaN(date.getTime()) ? event.date : date.toLocaleDateString("ko-KR", { month: "long", day: "numeric", weekday: "short" });
  return `${label} · ${event.start || "시간 미정"}–${event.end || ""}`;
}
