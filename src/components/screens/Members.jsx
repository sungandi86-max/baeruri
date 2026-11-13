import React, { useState } from "react";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { Icon } from "../ui/Icon";
import { Avatar } from "../ui/Avatar";
import { getBaeruriMemberType } from "../../utils/baeruriFees";
import { getMemberDisplayName } from "../../utils/identity";
import { CLUB_LEADER_ROLE, MEMBER_ROLE, OPERATOR_ROLE, isRepresentativeOperatorRole, normalizeUserRoles } from "../../constants/roles";
import { BAERURI_LEVELS } from "../../constants/levels";

const LEVEL_FILTERS = ["전체", ...BAERURI_LEVELS];
const MEMBER_TYPES = ["전체", "스폰", "미스폰", "게스트"];

export function Members({
  members,
  setMembers,
  canCopyInviteLink = false,
  onAddMember,
  source = "legacy",
  loading = false,
  errorMessage = "",
  mutationErrorMessage = "",
  savingMemberIds = [],
  savingRoleMemberIds = [],
  savingGuestAgeIds = [],
  onUpdateGuestAgeGroup = null,
  transferringLeaderMemberIds = [],
  currentMemberId = null,
  onRefresh = null,
  canEditMemberTypes = false,
  canMutate = true,
  onUpdateMemberType = null,
  canManageRoles = false,
  onUpdateMemberRole = null,
  onTransferClubLeader = null,
  directoryMode = false,
}) {
  const [keyword, setKeyword] = useState("");
  const [levelFilter, setLevelFilter] = useState("전체");
  const [memberTypeFilter, setMemberTypeFilter] = useState("전체");
  const [linkCopyStatus, setLinkCopyStatus] = useState("idle");
  const [selectedProfile, setSelectedProfile] = useState(null);
  const savingMemberIdSet = new Set(savingMemberIds.map(String));
  const savingRoleMemberIdSet = new Set(savingRoleMemberIds.map(String));
  const savingGuestAgeIdSet = new Set(savingGuestAgeIds.map(String));
  const transferringLeaderMemberIdSet = new Set(transferringLeaderMemberIds.map(String));
  const activeMembers = members.filter((member) => member.status !== "탈퇴");
  const sponsorCount = activeMembers.filter((member) => getBaeruriMemberType(member) === "스폰").length;
  const nonSponsorCount = activeMembers.filter((member) => getBaeruriMemberType(member) === "미스폰").length;
  const guestCount = activeMembers.filter((member) => getBaeruriMemberType(member) === "게스트").length;
  const canEditMemberType = !directoryMode && (canEditMemberTypes || source === "legacy" || (source === "supabase" && Boolean(onUpdateMemberType)));
  const updateMemberType = async (memberId, type) => {
    if (!canEditMemberType || !canMutate) return;
    if (source === "supabase") {
      await onUpdateMemberType(memberId, type);
      return;
    }
    setMembers((previous) => previous.map((member) => String(member.id) === String(memberId) ? { ...member, memberType: type, feeType: type } : member));
  };
  const updateMemberRole = async (memberId, role) => {
    if (!canManageRoles || !canMutate || !onUpdateMemberRole) return;
    await onUpdateMemberRole(memberId, role);
  };
  const transferClubLeader = async (member) => {
    if (!canManageRoles || !canMutate || !onTransferClubLeader) return;
    const confirmed = window.confirm(`${getMemberDisplayName(member)}님을 대표 모임장으로 지정할까요? 앱 기능 권한은 다른 운영진과 동일합니다.`);
    if (!confirmed) return;
    await onTransferClubLeader(member.id);
  };
  const copyInviteLink = async () => {
    const inviteUrl = `${window.location.origin}/join`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(inviteUrl);
      } else {
        const textArea = document.createElement("textarea");
        textArea.value = inviteUrl;
        textArea.style.position = "fixed";
        textArea.style.opacity = "0";
        document.body.appendChild(textArea);
        textArea.select();
        let copied = false;
        try {
          copied = document.execCommand("copy");
        } finally {
          textArea.remove();
        }
        if (!copied) throw new Error("copy failed");
      }
      setLinkCopyStatus("copied");
    } catch {
      setLinkCopyStatus("error");
    }
    window.setTimeout(() => setLinkCopyStatus("idle"), 1600);
  };
  const filtered = members.filter((member) => {
    const memberType = getBaeruriMemberType(member);
    const text = `${member.nick || ""} ${member.name || ""} ${member.level || ""} ${memberType} ${member.status || "활동중"}`.toLowerCase();
    return text.includes(keyword.trim().toLowerCase()) && (levelFilter === "전체" || member.level === levelFilter) && (memberTypeFilter === "전체" || memberType === memberTypeFilter);
  });

  return <div className="space-y-6">
    <section className="baeruri-panel p-5 sm:p-6">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div><p className="text-sm font-semibold text-baeruri-pink">{directoryMode ? "TEAM BAERURI" : "배루리 사용자"}</p><h1 className="font-baeruri-display mt-1 text-[24px]">{directoryMode ? "팀원 프로필" : "회원 관리"}</h1><p className="mt-2 break-keep text-sm text-baeruri-secondary">정식 회원 <strong className="text-baeruri-text">{sponsorCount + nonSponsorCount}명</strong><span className="mx-2 text-baeruri-border">·</span>스폰 {sponsorCount}명 · 미스폰 {nonSponsorCount}명</p><p className="mt-1 text-sm text-baeruri-secondary">게스트 회원 <strong className="text-baeruri-text">{guestCount}명</strong></p></div>
        {onAddMember ? <div className="flex flex-col gap-2 sm:flex-row">{canCopyInviteLink ? <Button variant="outline" onClick={copyInviteLink} className="min-h-12 shrink-0"><Icon name="copy" size={18} />{linkCopyStatus === "copied" ? "복사 완료" : linkCopyStatus === "error" ? "복사 실패" : "가입 링크 복사"}</Button> : null}<Button onClick={onAddMember} className="min-h-12 shrink-0"><Icon name="users" size={18} />가입 신청 관리</Button></div> : null}
      </div>
      {loading ? <p className="mt-4 rounded-2xl bg-baeruri-background px-4 py-3 text-sm text-baeruri-secondary" role="status">승인 회원 목록을 불러오고 있어요.</p> : null}
      {errorMessage ? <div className="mt-4 flex flex-col gap-3 rounded-2xl bg-baeruri-yellow px-4 py-3 text-sm text-amber-800 sm:flex-row sm:items-center sm:justify-between" role="alert"><span>{errorMessage}</span>{onRefresh ? <button type="button" onClick={onRefresh} className="min-h-12 rounded-2xl border border-amber-200 bg-white px-4 font-semibold">다시 불러오기</button> : null}</div> : null}
      {mutationErrorMessage ? <p className="mt-4 break-keep rounded-2xl bg-baeruri-yellow px-4 py-3 text-sm leading-6 text-amber-800" role="alert">{mutationErrorMessage}</p> : null}
      {!canMutate && (canEditMemberType || canManageRoles) ? <p className="mt-4 break-keep rounded-2xl bg-baeruri-lavender px-4 py-3 text-xs leading-5 text-baeruri-secondary">QA 화면 미리보기입니다. 실제 회원관리 권한이 없어 변경 작업은 비활성화됩니다.</p> : null}
      {source === "supabase" && !errorMessage ? <p className="mt-4 break-keep text-xs leading-5 text-baeruri-muted">{directoryMode ? "승인된 팀원의 공개 프로필 정보만 표시합니다." : `Supabase 승인 회원 기준이며 변경 사항은 즉시 저장됩니다.${canManageRoles ? " 모든 운영진이 다른 회원의 앱 권한을 변경할 수 있으며, 모임장은 대표 운영진 표시입니다." : " 앱 권한은 운영진만 변경할 수 있습니다."}`}</p> : null}
    </section>
    {source === "supabase" && !directoryMode && canManageRoles && onUpdateGuestAgeGroup ? (
      <section className="baeruri-panel p-4 sm:p-5" aria-labelledby="guest-age-title">
        <h2 id="guest-age-title" className="font-baeruri-display text-lg">게스트 연령대 관리</h2>
        <p className="mt-1 text-xs text-baeruri-secondary">연령대 미입력 게스트를 보완하거나 기존 값을 변경할 수 있어요. 실제 정보와 일치하는 연령대를 선택해주세요.</p>
        <div className="mt-3 divide-y divide-baeruri-border">
          {members.filter((member) => getBaeruriMemberType(member) === "게스트").map((member) => (
            <div key={member.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0"><strong className="text-sm">{member.name || "게스트"}</strong><span className="ml-2 text-xs text-baeruri-secondary">{member.level || "급수 미정"}</span>
                {!member.guestAgeGroup ? <span className="ml-2 text-xs font-semibold text-amber-700">연령대 미입력</span> : null}
              </div>
              <label className="min-w-36">
                <span className="sr-only">{member.name || "게스트"} 연령대</span>
                <select aria-label={`${member.name || "게스트"} 연령대 변경`}
                  value={["20대","30대","40대"].includes(member.guestAgeGroup) ? member.guestAgeGroup : ""}
                  disabled={!canMutate || savingGuestAgeIdSet.has(String(member.id))}
                  onChange={(event) => { void onUpdateGuestAgeGroup(member.id, event.target.value); }}
                  className="baeruri-input w-full bg-white disabled:opacity-50">
                  <option value="" disabled>{member.guestAgeGroup ? `기존 ${member.guestAgeGroup}` : "연령대 선택"}</option>
                  {["20대", "30대", "40대"].map((group) => <option key={group} value={group}>{group}</option>)}
                </select>
              </label>
            </div>
          ))}
          {!members.some((member) => getBaeruriMemberType(member) === "게스트") ? <p className="py-4 text-sm text-baeruri-secondary">관리할 게스트가 없어요.</p> : null}
        </div>
      </section>
    ) : null}
    <section className="baeruri-panel overflow-hidden">
      <div className="border-b border-baeruri-border p-4 sm:p-5">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_140px_140px]">
          <label className="relative"><span className="sr-only">회원 검색</span><Icon name="users" size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-baeruri-muted" /><input value={keyword} onChange={(event) => setKeyword(event.target.value)} className="baeruri-input w-full !pl-11" placeholder="실명 검색" /></label>
          <select aria-label="급수 필터" value={levelFilter} onChange={(event) => setLevelFilter(event.target.value)} className="baeruri-input w-full bg-white">{LEVEL_FILTERS.map((level) => <option key={level} value={level}>{level === "전체" ? "전체 급수" : `${level}급`}</option>)}</select>
          <select aria-label="회원 유형 필터" value={memberTypeFilter} onChange={(event) => setMemberTypeFilter(event.target.value)} className="baeruri-input w-full bg-white">{MEMBER_TYPES.map((type) => <option key={type}>{type === "전체" ? "전체 유형" : type}</option>)}</select>
        </div><p className="mt-3 text-xs text-baeruri-secondary">검색 결과 {filtered.length}명</p>
      </div>
      {members.length === 0 ? <div className="p-4 sm:p-6"><EmptyState title="아직 등록된 회원이 없어요" desc="회원 정보를 추가하면 회비와 정모 현황을 함께 관리할 수 있어요." /></div> : filtered.length === 0 ? <div className="p-4 sm:p-6"><EmptyState title="조건에 맞는 회원이 없어요" desc="검색어나 필터를 바꿔보세요." /></div> : <><div className="divide-y divide-baeruri-border min-[900px]:hidden">{filtered.map((member) => <MemberCard key={member.id} member={member} currentMemberId={currentMemberId} canEditMemberType={canEditMemberType} canManageRoles={!directoryMode && canManageRoles} canMutate={canMutate} savingType={savingMemberIdSet.has(String(member.id))} savingRole={savingRoleMemberIdSet.has(String(member.id))} transferringLeader={transferringLeaderMemberIdSet.has(String(member.id))} onViewProfile={() => setSelectedProfile(member)} onTypeChange={(type) => { void updateMemberType(member.id, type); }} onRoleChange={(role) => { void updateMemberRole(member.id, role); }} onTransferLeader={() => { void transferClubLeader(member); }} />)}</div><div className="hidden overflow-x-auto min-[900px]:block"><table className="min-w-full text-sm"><thead className="bg-baeruri-background text-left text-xs font-semibold text-baeruri-secondary"><tr><th className="px-5 py-3">실명</th><th className="px-5 py-3">급수</th><th className="px-5 py-3">회원 유형</th><th className="px-5 py-3">권한</th><th className="px-5 py-3">상태</th></tr></thead><tbody className="divide-y divide-baeruri-border">{filtered.map((member) => <MemberRow key={member.id} member={member} currentMemberId={currentMemberId} canEditMemberType={canEditMemberType} canManageRoles={!directoryMode && canManageRoles} canMutate={canMutate} savingType={savingMemberIdSet.has(String(member.id))} savingRole={savingRoleMemberIdSet.has(String(member.id))} transferringLeader={transferringLeaderMemberIdSet.has(String(member.id))} onViewProfile={() => setSelectedProfile(member)} onTypeChange={(type) => { void updateMemberType(member.id, type); }} onRoleChange={(role) => { void updateMemberRole(member.id, role); }} onTransferLeader={() => { void transferClubLeader(member); }} />)}</tbody></table></div></>}
    </section>
    {selectedProfile ? <MemberProfileDialog member={selectedProfile} onClose={() => setSelectedProfile(null)} /> : null}
  </div>;
}

function MemberCard({ member, currentMemberId, canEditMemberType, canManageRoles, canMutate, savingType, savingRole, transferringLeader, onViewProfile, onTypeChange, onRoleChange, onTransferLeader }) {
  const type = getBaeruriMemberType(member);
  const role = getMemberRole(member.role);
  const representative = isRepresentative(member);
  return <article className="flex items-start gap-3 p-4"><MemberAvatar member={member} /><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><strong className="truncate">{member.name || "실명 미입력"}</strong><MemberTypeBadge type={type} />{role !== MEMBER_ROLE ? <MemberRoleBadge role={role} /> : null}{representative ? <RepresentativeBadge /> : null}</div><p className="mt-1 text-sm text-baeruri-secondary">{member.nick ? `${member.nick} · ` : ""}급수 {member.level || "미입력"}</p><p className="mt-1 text-xs text-baeruri-muted">{member.status || "활동중"}</p><button type="button" onClick={onViewProfile} className="mt-2 min-h-12 rounded-xl px-1 text-sm font-semibold text-baeruri-pink">프로필 보기</button><div className="mt-2 grid gap-3 sm:grid-cols-2">{canEditMemberType ? <MemberTypeSelect member={member} type={type} saving={savingType} disabled={!canMutate} onTypeChange={onTypeChange} /> : null}<MemberRoleControl member={member} role={role} representative={representative} isCurrentMember={isCurrentMember(member, currentMemberId)} canManageRoles={canManageRoles} canMutate={canMutate} saving={savingRole} transferring={transferringLeader} onRoleChange={onRoleChange} onTransferLeader={onTransferLeader} /></div></div></article>;
}

function MemberRow({ member, currentMemberId, canEditMemberType, canManageRoles, canMutate, savingType, savingRole, transferringLeader, onViewProfile, onTypeChange, onRoleChange, onTransferLeader }) {
  const type = getBaeruriMemberType(member);
  const role = getMemberRole(member.role);
  return <tr><td className="px-5 py-4"><button type="button" onClick={onViewProfile} className="flex min-h-12 items-center gap-3 rounded-xl text-left font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink"><MemberAvatar member={member} /><span>{member.name || "실명 미입력"}</span></button></td><td className="px-5 py-4"><Badge tone="blue">{member.level || "—"}</Badge></td><td className="px-5 py-4">{canEditMemberType ? <MemberTypeSelect member={member} type={type} saving={savingType} disabled={!canMutate} onTypeChange={onTypeChange} /> : <MemberTypeBadge type={type} />}</td><td className="min-w-56 px-5 py-4"><MemberRoleControl member={member} role={role} representative={isRepresentative(member)} isCurrentMember={isCurrentMember(member, currentMemberId)} canManageRoles={canManageRoles} canMutate={canMutate} saving={savingRole} transferring={transferringLeader} onRoleChange={onRoleChange} onTransferLeader={onTransferLeader} /></td><td className="px-5 py-4"><Badge tone={member.status === "탈퇴" ? "red" : member.status === "휴회" ? "amber" : "green"}>{member.status || "활동중"}</Badge></td></tr>;
}

function MemberTypeSelect({ member, type, saving, disabled = false, onTypeChange }) {
  return <label className="block"><span className="mb-1 block text-xs font-semibold text-baeruri-secondary min-[900px]:sr-only">회원 유형</span><select aria-label={`${getMemberDisplayName(member)} 회원 유형`} value={type} onChange={(event) => onTypeChange(event.target.value)} disabled={saving || disabled} className="baeruri-input bg-white disabled:cursor-not-allowed disabled:bg-baeruri-background disabled:text-baeruri-muted"><option>스폰</option><option>미스폰</option><option>게스트</option></select>{saving ? <span className="mt-1 block text-xs text-baeruri-muted" role="status">변경 중</span> : null}</label>;
}

function MemberRoleControl({ member, role, representative, isCurrentMember, canManageRoles, canMutate, saving, transferring, onRoleChange, onTransferLeader }) {
  if (!canManageRoles) return <div><span className="mb-1 block text-xs font-semibold text-baeruri-secondary min-[900px]:sr-only">앱 권한</span><div className="flex flex-wrap gap-2"><MemberRoleBadge role={role} />{representative ? <RepresentativeBadge /> : null}</div></div>;
  const roleChangeDisabled = saving || transferring || isCurrentMember || !canMutate;
  const canTransfer = role === OPERATOR_ROLE && member.status === "활동중" && !isCurrentMember && !representative;
  return <div><div className="min-[900px]:flex min-[900px]:items-start min-[900px]:gap-2"><label className="block min-[900px]:min-w-28 min-[900px]:flex-1"><span className="mb-1 block text-xs font-semibold text-baeruri-secondary min-[900px]:sr-only">앱 권한</span><select aria-label={`${getMemberDisplayName(member)} 앱 권한`} value={role} onChange={(event) => onRoleChange(event.target.value)} disabled={roleChangeDisabled} className="baeruri-input bg-white disabled:cursor-not-allowed disabled:bg-baeruri-background disabled:text-baeruri-muted"><option value={MEMBER_ROLE}>회원</option><option value={OPERATOR_ROLE}>운영진</option></select></label>{canTransfer ? <button type="button" onClick={onTransferLeader} disabled={saving || transferring || !canMutate} className="mt-2 min-h-12 w-full whitespace-nowrap rounded-xl border border-baeruri-border bg-white px-3 text-sm font-semibold text-baeruri-secondary transition-colors hover:border-baeruri-pink hover:text-baeruri-pink disabled:cursor-not-allowed disabled:bg-baeruri-background disabled:text-baeruri-muted min-[900px]:mt-0 min-[900px]:w-auto">{transferring ? "지정 중" : "대표 지정"}</button> : null}</div>{representative ? <div className="mt-2"><RepresentativeBadge /></div> : null}{isCurrentMember ? <p className="mt-1 text-xs text-baeruri-muted">내 권한은 직접 변경할 수 없어요.</p> : null}{saving ? <span className="mt-1 block text-xs text-baeruri-muted" role="status">DB에 저장 중</span> : null}</div>;
}
function MemberAvatar({ member }) { return <Avatar person={member} alt={`${member.name || "회원"} 사진`} className="h-11 w-11 rounded-2xl" fallbackClassName="bg-baeruri-pink-soft font-semibold text-baeruri-pink" />; }
function MemberTypeBadge({ type }) { const tone = type === "스폰" ? "bg-baeruri-pink-soft text-baeruri-pink" : type === "게스트" ? "bg-baeruri-lavender text-violet-700" : "bg-baeruri-sky text-sky-700"; return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`}>{type}</span>; }
function MemberRoleBadge({ role }) { const tone = role === OPERATOR_ROLE ? "bg-baeruri-yellow text-amber-800" : "bg-baeruri-background text-baeruri-secondary"; return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`}>{role}</span>; }
function RepresentativeBadge() { return <span className="inline-flex shrink-0 whitespace-nowrap rounded-full bg-baeruri-pink-soft px-2.5 py-1 text-xs font-semibold text-baeruri-pink">{CLUB_LEADER_ROLE}</span>; }
function getMemberRole(role) { return normalizeUserRoles(role)[0] || MEMBER_ROLE; }
function isRepresentative(member) { return Boolean(member.isRepresentativeOperator || isRepresentativeOperatorRole(member.supabaseMember?.role || member.role)); }
function isCurrentMember(member, currentMemberId) { return Boolean(member.isCurrentUser || (currentMemberId && String(member.id) === String(currentMemberId))); }

function MemberProfileDialog({ member, onClose }) {
  const type = getBaeruriMemberType(member);
  const role = getMemberRole(member.role);
  const representative = isRepresentative(member);
  return <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/35 p-4 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="member-profile-title"><div className="w-full max-w-md rounded-[24px] bg-white p-5 shadow-lg sm:p-6"><div className="flex items-start justify-between gap-4"><div className="flex min-w-0 items-center gap-4"><MemberAvatar member={member} /><div className="min-w-0"><h2 id="member-profile-title" className="font-baeruri-display truncate text-[22px]">{member.name || "실명 미입력"}</h2><div className="mt-2 flex flex-wrap gap-2">{type === "스폰" ? <MemberTypeBadge type="스폰" /> : null}{role !== MEMBER_ROLE ? <MemberRoleBadge role={role} /> : null}{representative ? <RepresentativeBadge /> : null}</div></div></div><button type="button" onClick={onClose} aria-label="프로필 닫기" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-baeruri-border text-baeruri-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink"><Icon name="close" /></button></div><dl className="mt-5 divide-y divide-baeruri-border rounded-2xl bg-baeruri-background px-4"><ProfileRow label="생년월일" value={member.birthDate || (member.birthYear ? `${member.birthYear}년 · 상세 미입력` : "미입력")} /><ProfileRow label="성별" value={member.gender === "여" ? "여성" : member.gender === "남" ? "남성" : "미입력"} /><ProfileRow label="급수" value={member.level || "미입력"} /><ProfileRow label="회원 유형" value={type} /><ProfileRow label="앱 권한" value={representative ? `${role} · ${CLUB_LEADER_ROLE}` : role} /></dl><button type="button" onClick={onClose} className="mt-5 min-h-12 w-full rounded-2xl bg-baeruri-pink-strong px-4 text-sm font-semibold text-white">확인</button></div></div>;
}

function ProfileRow({ label, value }) { return <div className="flex min-h-12 items-center justify-between gap-4 py-2 text-sm"><dt className="text-baeruri-secondary">{label}</dt><dd className="text-right font-semibold text-baeruri-text">{value}</dd></div>; }
