import React, { useEffect, useState } from "react";
import { isValidBirthDate } from "../../utils/identity";
import { removeMemberAvatar, uploadMemberAvatar } from "../../lib/memberAvatars";
import { supabase } from "../../lib/supabase";

const LEVELS = ["S", "A", "B", "C", "D", "E"];
const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_AVATAR_BYTES = 8 * 1024 * 1024;

export function MemberProfileForm({ authUser, existingMember = null, onSubmitted, onSignOut }) {
  const [form, setForm] = useState({ name: existingMember?.name || "", birthDate: existingMember?.birthDate || "", gender: existingMember?.genderCode || "", level: existingMember?.level || "", photo: null });
  const [previewUrl, setPreviewUrl] = useState(existingMember?.profileImage || "");
  const [errorMessage, setErrorMessage] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => () => {
    if (previewUrl?.startsWith("blob:")) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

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
    setForm((current) => ({ ...current, photo: file }));
    setPreviewUrl(URL.createObjectURL(file));
  };

  const submit = async (event) => {
    event.preventDefault();
    const name = form.name.trim();
    const existingAvatarPath = existingMember?.avatarPath || existingMember?.supabaseMember?.avatar_path || "";
    if (!name || (!form.photo && !existingAvatarPath) || !form.birthDate || !form.gender || !form.level) {
      setErrorMessage("실명, 사진, 생년월일, 성별과 급수를 모두 입력해주세요.");
      return;
    }
    if (!isValidBirthDate(form.birthDate)) {
      setErrorMessage("생년월일을 정확히 입력해주세요.");
      return;
    }
    setSaving(true);
    setErrorMessage("");
    let avatarPath = existingAvatarPath;
    let uploadedAvatarPath = "";
    let profileSaved = false;
    try {
      if (form.photo) {
        uploadedAvatarPath = await uploadMemberAvatar(authUser.id, form.photo);
        avatarPath = uploadedAvatarPath;
      }
      const profile = {
        name,
        birth_date: form.birthDate,
        birth_year: Number(form.birthDate.slice(0, 4)),
        gender: form.gender,
        level: form.level,
        avatar_path: avatarPath,
      };
      const request = existingMember
        ? supabase.rpc("update_pending_profile", {
          target_name: profile.name,
          target_birth_date: profile.birth_date,
          target_gender: profile.gender,
          target_level: profile.level,
          target_avatar_path: profile.avatar_path,
        })
        : supabase.from("members").insert({ ...profile, auth_user_id: authUser.id });
      const { error } = await request;
      if (error) throw error;
      profileSaved = true;
      if (uploadedAvatarPath && existingAvatarPath && existingAvatarPath !== uploadedAvatarPath) await removeMemberAvatar(existingAvatarPath);
      await onSubmitted();
    } catch {
      if (uploadedAvatarPath && !profileSaved) await removeMemberAvatar(uploadedAvatarPath);
      setErrorMessage(profileSaved ? "가입 정보는 저장되었지만 상태를 새로고침하지 못했어요. 페이지를 다시 열어주세요." : uploadedAvatarPath || existingAvatarPath ? "가입 정보를 저장하지 못했어요. 잠시 후 다시 시도해주세요." : "사진을 업로드하지 못했어요. 잠시 후 다시 시도해주세요.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="min-h-[100dvh] bg-baeruri-background px-4 py-8 text-baeruri-text">
      <div className="mx-auto w-full max-w-md">
        <div className="text-center">
          <img src="/brand/baeruri-logo.png" alt="TEAM BAERURI" className="mx-auto h-20 w-40 object-contain" />
          <h1 className="font-baeruri-display mt-3 text-[25px]">{existingMember ? "가입 정보 보완" : "가입 정보 작성"}</h1>
          <p className="mt-2 break-keep text-sm leading-6 text-baeruri-secondary">운영진이 확인할 실명과 배드민턴 정보를 입력해주세요.</p>
        </div>
        <form onSubmit={submit} className="mt-6 rounded-[24px] border border-baeruri-border bg-white p-6 shadow-sm">
          <div className="space-y-4">
            <ProfileField label="실명"><input autoComplete="name" value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} className="baeruri-input w-full bg-white" placeholder="예: 박숙현" /></ProfileField>
            <ProfileField label="사진" asGroup>
              <div className="flex items-center gap-4 rounded-2xl border border-baeruri-border p-3">
                {previewUrl ? <img src={previewUrl} alt="프로필 사진 미리보기" className="h-16 w-16 shrink-0 rounded-2xl object-cover" /> : <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-baeruri-pink-soft text-sm font-semibold text-baeruri-pink-strong">사진</span>}
                <label className="min-w-0 flex-1 cursor-pointer"><span className="flex min-h-12 items-center justify-center rounded-2xl border border-baeruri-border px-4 text-sm font-semibold text-baeruri-secondary">{form.photo ? "사진 변경" : "사진 선택"}</span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={selectPhoto} className="sr-only" /></label>
              </div>
            </ProfileField>
            <ProfileField label="생년월일"><input type="date" min="1900-01-01" max={new Date().toISOString().slice(0, 10)} value={form.birthDate} onChange={(event) => setForm((current) => ({ ...current, birthDate: event.target.value }))} className="baeruri-input w-full bg-white tabular-nums" /></ProfileField>
            <ProfileField label="성별"><select value={form.gender} onChange={(event) => setForm((current) => ({ ...current, gender: event.target.value }))} className="baeruri-input w-full bg-white"><option value="">성별 선택</option><option value="female">여성</option><option value="male">남성</option></select></ProfileField>
            <ProfileField label="급수"><select value={form.level} onChange={(event) => setForm((current) => ({ ...current, level: event.target.value }))} className="baeruri-input w-full bg-white"><option value="">급수 선택</option>{LEVELS.map((level) => <option key={level}>{level}</option>)}</select></ProfileField>
          </div>
          {errorMessage ? <p className="mt-4 break-keep rounded-2xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700" role="alert">{errorMessage}</p> : null}
          <button type="submit" disabled={saving} className="mt-5 min-h-12 w-full rounded-2xl bg-baeruri-pink-strong px-5 text-sm font-bold text-white disabled:opacity-60">{saving ? "저장 중" : existingMember ? "정보 보완하기" : "가입 신청하기"}</button>
          <button type="button" onClick={onSignOut} className="mt-3 min-h-12 w-full rounded-2xl border border-baeruri-border text-sm font-semibold text-baeruri-secondary">로그아웃</button>
        </form>
      </div>
    </main>
  );
}

function ProfileField({ label, asGroup = false, children }) {
  const content = <><span className="mb-2 block text-sm font-semibold">{label}<span className="ml-1 text-baeruri-pink-strong">*</span></span>{children}</>;
  return asGroup ? <div>{content}</div> : <label className="block">{content}</label>;
}
