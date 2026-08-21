import React, { useState } from "react";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { Icon } from "../ui/Icon";
import { getBaeruriMemberType } from "../../utils/baeruriFees";
import { getMemberDisplayName } from "../../utils/identity";
import { normalizeUserRoles } from "../../constants/roles";

const LEVELS = ["전체", "S", "A", "B", "C", "D", "E"];
const MEMBER_TYPES = ["전체", "스폰", "미스폰", "게스트"];

export function Members({ members, setMembers, canCopyInviteLink = false, onAddMember, source = "legacy", loading = false, errorMessage = "", onRefresh = null }) {
  const [keyword, setKeyword] = useState("");
  const [levelFilter, setLevelFilter] = useState("전체");
  const [memberTypeFilter, setMemberTypeFilter] = useState("전체");
  const [linkCopyStatus, setLinkCopyStatus] = useState("idle");
  const activeMembers = members.filter((member) => member.status !== "탈퇴");
  const sponsorCount = activeMembers.filter((member) => getBaeruriMemberType(member) === "스폰").length;
  const nonSponsorCount = activeMembers.filter((member) => getBaeruriMemberType(member) === "미스폰").length;
  const guestCount = activeMembers.filter((member) => getBaeruriMemberType(member) === "게스트").length;
  const canEditMemberType = source === "legacy";
  const updateMemberType = (memberId, type) => {
    if (!canEditMemberType) return;
    setMembers((previous) => previous.map((member) => String(member.id) === String(memberId) ? { ...member, memberType: type, feeType: type } : member));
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
        <div><p className="text-sm font-semibold text-baeruri-pink">배루리 사용자</p><h1 className="font-baeruri-display mt-1 text-[24px]">회원 관리</h1><p className="mt-2 break-keep text-sm text-baeruri-secondary">정식 회원 <strong className="text-baeruri-text">{sponsorCount + nonSponsorCount}명</strong><span className="mx-2 text-baeruri-border">·</span>스폰 {sponsorCount}명 · 미스폰 {nonSponsorCount}명</p><p className="mt-1 text-sm text-baeruri-secondary">게스트 회원 <strong className="text-baeruri-text">{guestCount}명</strong></p></div>
        {onAddMember ? <div className="flex flex-col gap-2 sm:flex-row">{canCopyInviteLink ? <Button variant="outline" onClick={copyInviteLink} className="min-h-12 shrink-0"><Icon name="copy" size={18} />{linkCopyStatus === "copied" ? "복사 완료" : linkCopyStatus === "error" ? "복사 실패" : "가입 링크 복사"}</Button> : null}<Button onClick={onAddMember} className="min-h-12 shrink-0"><Icon name="users" size={18} />가입 신청 관리</Button></div> : null}
      </div>
      {loading ? <p className="mt-4 rounded-2xl bg-baeruri-background px-4 py-3 text-sm text-baeruri-secondary" role="status">승인 회원 목록을 불러오고 있어요.</p> : null}
      {errorMessage ? <div className="mt-4 flex flex-col gap-3 rounded-2xl bg-baeruri-yellow px-4 py-3 text-sm text-amber-800 sm:flex-row sm:items-center sm:justify-between" role="alert"><span>{errorMessage}</span>{onRefresh ? <button type="button" onClick={onRefresh} className="min-h-12 rounded-2xl border border-amber-200 bg-white px-4 font-semibold">다시 불러오기</button> : null}</div> : null}
      {source === "supabase" && !errorMessage ? <p className="mt-4 break-keep text-xs leading-5 text-baeruri-muted">Supabase 승인 회원 기준입니다. 현재 권한 계약에서는 회원 유형을 조회만 할 수 있습니다.</p> : null}
    </section>
    <section className="baeruri-panel overflow-hidden">
      <div className="border-b border-baeruri-border p-4 sm:p-5">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_140px_140px]">
          <label className="relative"><span className="sr-only">회원 검색</span><Icon name="users" size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-baeruri-muted" /><input value={keyword} onChange={(event) => setKeyword(event.target.value)} className="baeruri-input w-full pl-11" placeholder="실명 검색" /></label>
          <select aria-label="급수 필터" value={levelFilter} onChange={(event) => setLevelFilter(event.target.value)} className="baeruri-input w-full bg-white">{LEVELS.map((level) => <option key={level} value={level}>{level === "전체" ? "전체 급수" : `${level}급`}</option>)}</select>
          <select aria-label="회원 유형 필터" value={memberTypeFilter} onChange={(event) => setMemberTypeFilter(event.target.value)} className="baeruri-input w-full bg-white">{MEMBER_TYPES.map((type) => <option key={type}>{type === "전체" ? "전체 유형" : type}</option>)}</select>
        </div><p className="mt-3 text-xs text-baeruri-secondary">검색 결과 {filtered.length}명</p>
      </div>
      {members.length === 0 ? <div className="p-4 sm:p-6"><EmptyState title="아직 등록된 회원이 없어요" desc="회원 정보를 추가하면 회비와 정모 현황을 함께 관리할 수 있어요." /></div> : filtered.length === 0 ? <div className="p-4 sm:p-6"><EmptyState title="조건에 맞는 회원이 없어요" desc="검색어나 필터를 바꿔보세요." /></div> : <><div className="divide-y divide-baeruri-border min-[900px]:hidden">{filtered.map((member) => <MemberCard key={member.id} member={member} canEditMemberType={canEditMemberType} onTypeChange={(type) => updateMemberType(member.id, type)} />)}</div><div className="hidden overflow-x-auto min-[900px]:block"><table className="min-w-full text-sm"><thead className="bg-baeruri-background text-left text-xs font-semibold text-baeruri-secondary"><tr><th className="px-5 py-3">실명</th><th className="px-5 py-3">급수</th><th className="px-5 py-3">회원 유형</th><th className="px-5 py-3">권한</th><th className="px-5 py-3">상태</th></tr></thead><tbody className="divide-y divide-baeruri-border">{filtered.map((member) => <MemberRow key={member.id} member={member} canEditMemberType={canEditMemberType} onTypeChange={(type) => updateMemberType(member.id, type)} />)}</tbody></table></div></>}
    </section>
  </div>;
}

function MemberCard({ member, canEditMemberType, onTypeChange }) { const type = getBaeruriMemberType(member); return <article className="flex items-center gap-3 p-4"><Avatar member={member} /><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><strong className="truncate">{member.name || "실명 미입력"}</strong><MemberTypeBadge type={type} /></div><p className="mt-1 text-sm text-baeruri-secondary">{member.nick ? `${member.nick} · ` : ""}급수 {member.level || "미입력"}</p><p className="mt-1 text-xs text-baeruri-muted">{formatRoles(member.role)} · {member.status || "활동중"}</p>{canEditMemberType ? <select aria-label={`${getMemberDisplayName(member)} 회원 유형`} value={type} onChange={(event) => onTypeChange(event.target.value)} className="baeruri-input mt-3 w-full bg-white"><option>스폰</option><option>미스폰</option><option>게스트</option></select> : null}</div></article>; }
function MemberRow({ member, canEditMemberType, onTypeChange }) { const type = getBaeruriMemberType(member); return <tr><td className="px-5 py-4 font-semibold">{member.name || "실명 미입력"}</td><td className="px-5 py-4"><Badge tone="blue">{member.level || "—"}</Badge></td><td className="px-5 py-4">{canEditMemberType ? <select aria-label={`${getMemberDisplayName(member)} 회원 유형`} value={type} onChange={(event) => onTypeChange(event.target.value)} className="min-h-12 rounded-xl border border-baeruri-border bg-white px-3"><option>스폰</option><option>미스폰</option><option>게스트</option></select> : <MemberTypeBadge type={type} />}</td><td className="px-5 py-4 text-baeruri-secondary">{formatRoles(member.role)}</td><td className="px-5 py-4"><Badge tone={member.status === "탈퇴" ? "red" : member.status === "휴회" ? "amber" : "green"}>{member.status || "활동중"}</Badge></td></tr>; }
function Avatar({ member }) { const image = member.profileImage || member.avatarUrl || member.imageUrl; const label = String(member.name || member.nick || "배").slice(0, 1); return image ? <img src={image} alt={`${member.name || "회원"} 사진`} width="44" height="44" className="h-11 w-11 shrink-0 rounded-2xl object-cover" /> : <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-baeruri-pink-soft font-semibold text-baeruri-pink">{label}</span>; }
function MemberTypeBadge({ type }) { const tone = type === "스폰" ? "bg-baeruri-pink-soft text-baeruri-pink" : type === "게스트" ? "bg-baeruri-lavender text-violet-700" : "bg-baeruri-sky text-sky-700"; return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`}>{type}</span>; }
function formatRoles(role) { return normalizeUserRoles(role).join(" · "); }
