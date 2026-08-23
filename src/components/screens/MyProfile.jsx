import React, { useEffect, useState } from "react";
import { removeMemberAvatar, uploadMemberAvatar } from "../../lib/memberAvatars";
import { updateMyProfile } from "../../services/profile";
import { isValidBirthDate } from "../../utils/identity";
import { Badge } from "../ui/Badge";
import { Icon } from "../ui/Icon";
import { PushNotificationCard } from "../ui/PushNotificationCard";

const LEVELS = ["S", "A", "B", "C", "D", "E"];
const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_AVATAR_BYTES = 8 * 1024 * 1024;

export function MyProfile({ member, onSaved, onBack }) {
  const [form, setForm] = useState(() => getInitialForm(member));
  const [photo, setPhoto] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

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
  const isSponsor = member.supabaseMember?.member_type === "sponsor" || member.memberType === "스폰";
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

      <PushNotificationCard memberId={member?.id} />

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
