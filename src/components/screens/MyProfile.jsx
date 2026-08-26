import React, { useEffect, useState } from "react";
import { useMyProfileMonthlySummary } from "../../hooks/useMyProfileMonthlySummary";
import { removeMemberAvatar, uploadMemberAvatar } from "../../lib/memberAvatars";
import { updateMyProfile } from "../../services/profile";
import { deriveAgeFromBirthDate, isFormalMember } from "../../services/myProfileSummary";
import { formatWon, getMonthLabel } from "../../utils/baeruriFees";
import { getMemberDisplayName, isValidBirthDate } from "../../utils/identity";
import { Badge } from "../ui/Badge";
import { Icon } from "../ui/Icon";
import { PushNotificationCard } from "../ui/PushNotificationCard";
import { QaPreviewSwitcher } from "../ui/QaPreviewSwitcher";
import { GuestProfileNotice, ProfileManagementLinks } from "./myProfile/ProfileAccessSections";

const LEVELS = ["S", "A", "B", "C", "D", "E"];
const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_AVATAR_BYTES = 8 * 1024 * 1024;
const EMPTY_MONTHLY_MEETINGS = [];
const EMPTY_MONTHLY_ATTENDANCE_ROWS = [];
const EMPTY_PERMISSIONS = Object.freeze({ memberManage: false, attendanceManage: false, feeManage: false, guestPaymentManage: false });

export function MyProfile({
  member,
  onSaved,
  onBack,
  onSignOut = null,
  initialBillingMonth = "",
  monthlyMeetings = EMPTY_MONTHLY_MEETINGS,
  monthlyAttendanceRows = EMPTY_MONTHLY_ATTENDANCE_ROWS,
  monthlyFeeWorkspace = null,
  permissions = EMPTY_PERMISSIONS,
  currentRoles = [],
  onNavigate = null,
  qaPreview = null,
}) {
  const [form, setForm] = useState(() => getInitialForm(member));
  const [photo, setPhoto] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const monthly = useMyProfileMonthlySummary({
    member,
    initialBillingMonth,
    meetings: monthlyMeetings,
    attendanceRows: monthlyAttendanceRows,
    feeWorkspace: monthlyFeeWorkspace,
  });

  useEffect(() => setForm(getInitialForm(member)), [member]);
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const selectPhoto = (event) => {
    const file = event.target.files?.[0] || null;
    setErrorMessage("");
    if (!file) return;
    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
      setErrorMessage("JPG, PNG 또는 WebP 사진을 선택해주세요.");
      event.target.value = "";
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setErrorMessage("사진은 8MB 이하로 선택해주세요.");
      event.target.value = "";
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPhoto(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const submit = async (event) => {
    event.preventDefault();
    const name = form.name.trim();
    if (!name || !isValidBirthDate(form.birthDate) || !["female", "male"].includes(form.gender) || !form.level) {
      setErrorMessage("실명, 생년월일, 성별과 급수를 모두 확인해주세요.");
      return;
    }
    setSaving(true);
    setFeedback("");
    setErrorMessage("");
    let uploadedPath = "";
    try {
      if (photo) uploadedPath = await uploadMemberAvatar(member.authUserId, photo);
      await updateMyProfile({ ...form, name, avatarPath: uploadedPath || member.avatarPath || null });
      if (uploadedPath && member.avatarPath && member.avatarPath !== uploadedPath) {
        await removeMemberAvatar(member.avatarPath);
      }
      setPhoto(null);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl("");
      await onSaved?.();
      setFeedback("프로필 정보를 저장했어요.");
    } catch {
      if (uploadedPath) await removeMemberAvatar(uploadedPath);
      setErrorMessage("프로필을 저장하지 못했어요. 잠시 후 다시 시도해주세요.");
    } finally {
      setSaving(false);
    }
  };

  const image = previewUrl || member.profileImage || member.avatarUrl || "";
  const memberType = getMemberTypeLabel(member);
  const age = deriveAgeFromBirthDate(member?.birthDate || member?.supabaseMember?.birth_date);
  const genderLabel = getGenderLabel(member);
  const isSponsor = memberType === "스폰";
  const role = Array.isArray(member.role) ? member.role[0] : member.role;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header className="flex items-start justify-between gap-4 border-b border-baeruri-border pb-5">
        <div>
          <p className="text-sm font-semibold text-baeruri-pink">내 계정</p>
          <h1 className="font-baeruri-display mt-1 text-[25px]">내 프로필 설정</h1>
          <p className="mt-2 break-keep text-sm leading-6 text-baeruri-secondary">팀원에게 보이는 실명과 배드민턴 정보를 관리합니다.</p>
        </div>
        <button type="button" onClick={onBack} aria-label="이전 화면으로" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-baeruri-border bg-white text-baeruri-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink"><Icon name="chevronLeft" /></button>
      </header>

      <ProfileDisplayCard member={member} image={image} memberType={memberType} genderLabel={genderLabel} age={age} role={role} onSignOut={onSignOut} />
      {qaPreview ? <QaPreviewSwitcher {...qaPreview} profileOnly /> : null}
      <PushNotificationCard memberId={member?.id} />
      {memberType === "게스트" ? <GuestProfileNotice onNavigate={onNavigate} /> : null}
      <MonthlySummaryCard monthly={monthly} member={member} />
      <ProfileManagementLinks member={member} permissions={permissions} currentRoles={currentRoles} onNavigate={onNavigate} />

      <form onSubmit={submit} className="baeruri-panel p-5 sm:p-6">
        <div className="flex items-center gap-4 border-b border-baeruri-border pb-5">
          {image ? <img src={image} alt={`${member.name || "내"} 프로필`} width="80" height="80" className="h-20 w-20 shrink-0 rounded-[20px] object-cover" /> : <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-[20px] bg-baeruri-pink-soft text-xl font-bold text-baeruri-pink">{String(member.name || "배").slice(0, 1)}</span>}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap gap-2">{isSponsor ? <Badge tone="green">스폰</Badge> : null}{role && role !== "회원" ? <Badge tone="blue">{role}</Badge> : null}</div>
            <label className="mt-3 inline-flex min-h-12 cursor-pointer items-center justify-center rounded-2xl border border-baeruri-border bg-white px-4 text-sm font-semibold text-baeruri-secondary focus-within:ring-2 focus-within:ring-baeruri-pink">{photo ? "선택한 사진 변경" : "프로필 사진 변경"}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={selectPhoto} disabled={saving} className="sr-only" /></label>
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <ProfileField label="실명"><input autoComplete="name" value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} className="baeruri-input w-full bg-white" /></ProfileField>
          <ProfileField label="생년월일"><input type="date" min="1900-01-01" max={today()} value={form.birthDate} onChange={(event) => setForm((current) => ({ ...current, birthDate: event.target.value }))} className="baeruri-input w-full bg-white tabular-nums" /></ProfileField>
          <ProfileField label="성별"><select value={form.gender} onChange={(event) => setForm((current) => ({ ...current, gender: event.target.value }))} className="baeruri-input w-full bg-white"><option value="">성별 선택</option><option value="female">여성</option><option value="male">남성</option></select></ProfileField>
          <ProfileField label="급수"><select value={form.level} onChange={(event) => setForm((current) => ({ ...current, level: event.target.value }))} className="baeruri-input w-full bg-white"><option value="">급수 선택</option>{LEVELS.map((level) => <option key={level}>{level}</option>)}</select></ProfileField>
        </div>

        <p className="mt-5 break-keep rounded-2xl bg-baeruri-background px-4 py-3 text-xs leading-5 text-baeruri-secondary">회원 유형과 앱 권한은 운영진 정책에 따라 별도로 관리됩니다.</p>
        {errorMessage ? <p className="mt-4 rounded-2xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700" role="alert">{errorMessage}</p> : null}
        {feedback ? <p className="mt-4 rounded-2xl bg-baeruri-mint px-4 py-3 text-sm font-semibold text-emerald-800" role="status">{feedback}</p> : null}
        <button type="submit" disabled={saving} className="mt-5 min-h-12 w-full rounded-2xl bg-baeruri-pink-strong px-5 text-sm font-bold text-white disabled:opacity-60">{saving ? "저장 중" : "프로필 저장"}</button>
      </form>
    </div>
  );
}

function ProfileDisplayCard({ member, image, memberType, genderLabel, age, role, onSignOut }) {
  const displayName = getMemberDisplayName(member, { fallback: "내 프로필" });
  const nickname = String(member?.nick || "").trim();
  return (
    <section aria-labelledby="profile-display-title" className="baeruri-panel p-5 sm:p-6">
      <div className="flex items-start gap-4">
        {image ? <img src={image} alt={`${member?.name || "내"} 프로필`} width="72" height="72" className="h-[72px] w-[72px] shrink-0 rounded-[20px] object-cover" /> : <span className="flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-[20px] bg-baeruri-pink-soft text-xl font-bold text-baeruri-pink">{String(member?.name || "배").slice(0, 1)}</span>}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-baeruri-pink">공개 프로필</p>
              <h2 id="profile-display-title" className="font-baeruri-display mt-1 truncate text-[22px]">{displayName}</h2>
              {nickname && nickname !== member?.name ? <p className="mt-1 text-sm text-baeruri-secondary">닉네임 {nickname}</p> : null}
            </div>
            {onSignOut ? <button type="button" onClick={onSignOut} className="min-h-11 shrink-0 rounded-2xl border border-baeruri-border bg-white px-4 text-sm font-semibold text-baeruri-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">로그아웃</button> : null}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Badge tone={memberType === "게스트" ? "blue" : memberType === "스폰" ? "green" : "pink"}>{memberType}</Badge>
            {role && role !== "회원" ? <Badge tone="blue">{role}</Badge> : null}
            {member?.level ? <Badge tone="slate">{member.level}</Badge> : null}
          </div>
        </div>
      </div>
      <dl className="mt-5 grid gap-3 sm:grid-cols-3">
        <ProfileInfo label="성별" value={genderLabel || "미입력"} />
        <ProfileInfo label="나이" value={age === null ? "미입력" : `${age}세`} />
        <ProfileInfo label="급수" value={member?.level || "미입력"} />
      </dl>
    </section>
  );
}

function MonthlySummaryCard({ monthly, member }) {
  if (!isFormalMember(member)) return null;
  const { billingMonth, setBillingMonth, summary, loading, errorMessage } = monthly;
  return (
    <section aria-labelledby="monthly-summary-title" className="baeruri-panel p-5 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-baeruri-pink">이번 달 내 요약</p>
          <h2 id="monthly-summary-title" className="font-baeruri-display mt-1 text-[21px]">{getMonthLabel(billingMonth)}</h2>
        </div>
        <label className="text-xs font-semibold text-baeruri-secondary">조회 월<input type="month" value={billingMonth} onChange={(event) => setBillingMonth(event.target.value)} className="baeruri-input mt-2 block bg-white" /></label>
      </div>
      {loading ? <p className="mt-5 rounded-2xl bg-baeruri-background p-4 text-sm text-baeruri-secondary" role="status">월별 요약을 불러오고 있어요.</p> : null}
      {!loading && errorMessage ? <p className="mt-5 rounded-2xl bg-baeruri-yellow p-4 text-sm text-amber-900" role="alert">{errorMessage}</p> : null}
      {!loading ? (
        <>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <ProfileInfo label="참석 신청" value={`${summary.attendanceCount}회`} />
            <ProfileInfo label="현장 출석" value={`${summary.checkedInCount}회`} />
            <ProfileInfo label="불참" value={`${summary.absenceCount}회`} />
          </div>
          <div className="mt-3 rounded-[18px] bg-baeruri-background p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs text-baeruri-secondary">월회비</p>
                <strong className="mt-1 block text-sm">{getFeeSummaryLabel(summary.fee)}</strong>
              </div>
              <Badge tone={summary.fee.paid ? "green" : "red"}>{summary.fee.paid ? "납부 완료" : "미입금"}</Badge>
            </div>
          </div>
          {summary.absences.length ? (
            <div className="mt-4 divide-y divide-baeruri-border rounded-[18px] border border-baeruri-border px-4">
              {summary.absences.map((absence) => <div key={absence.id} className="py-3 text-sm"><strong>{formatAbsenceTitle(absence)}</strong><p className="mt-1 break-keep text-baeruri-secondary">{absence.reason}</p></div>)}
            </div>
          ) : <p className="mt-4 rounded-2xl bg-baeruri-mint px-4 py-3 text-sm text-emerald-800">기록된 불참 사유가 없어요.</p>}
        </>
      ) : null}
    </section>
  );
}

function ProfileInfo({ label, value }) {
  return <div className="rounded-[18px] bg-baeruri-background p-4"><dt className="text-xs text-baeruri-secondary">{label}</dt><dd className="mt-1 font-semibold tabular-nums">{value}</dd></div>;
}

function ProfileField({ label, children }) {
  return <label className="block"><span className="mb-2 block text-sm font-semibold">{label}<span className="ml-1 text-baeruri-pink-strong">*</span></span>{children}</label>;
}

function getInitialForm(member) {
  return {
    name: member?.name || "",
    birthDate: member?.birthDate || member?.supabaseMember?.birth_date || "",
    gender: member?.genderCode || member?.supabaseMember?.gender || "",
    level: member?.level || "",
  };
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function getGenderLabel(member) {
  const value = member?.genderCode || member?.supabaseMember?.gender || member?.gender;
  if (value === "female" || value === "여") return "여성";
  if (value === "male" || value === "남") return "남성";
  return "";
}

function getMemberTypeLabel(member) {
  const value = member?.supabaseMember?.member_type || member?.memberType;
  if (value === "sponsor" || value === "스폰") return "스폰";
  if (value === "non_sponsor" || value === "미스폰") return "미스폰";
  return "게스트";
}

function getFeeSummaryLabel(fee) {
  if (!fee.hasRecord) return "납부 내역 준비 전";
  const amount = fee.amount ? `${formatWon(fee.amount)} · ` : "";
  if (!fee.paid) return `${amount}입금 확인 전`;
  const paidAt = fee.paidAt ? ` · ${new Date(fee.paidAt).toLocaleDateString("ko-KR")}` : "";
  return `${amount}입금 완료${paidAt}`;
}

function formatAbsenceTitle(absence) {
  return [absence.date, absence.title].filter(Boolean).join(" · ") || "정모";
}
