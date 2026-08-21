import React, { useEffect, useState } from "react";
import { isValidBirthYear } from "../../utils/identity";
import { removeMemberAvatar, uploadMemberAvatar } from "../../lib/memberAvatars";
import { supabase } from "../../lib/supabase";

const LEVELS = ["S", "A", "B", "C", "D", "E"];
const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_AVATAR_BYTES = 8 * 1024 * 1024;

export function MemberProfileForm({ authUser, onSubmitted, onSignOut }) {
  const [form, setForm] = useState({ name: "", birthYear: "", level: "", photo: null });
  const [previewUrl, setPreviewUrl] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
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
    if (!name || !form.photo || !form.birthYear || !form.level) {
      setErrorMessage("실명, 사진, 출생연도와 급수를 모두 입력해주세요.");
      return;
    }
    if (!isValidBirthYear(form.birthYear)) {
      setErrorMessage(`출생연도는 1900년부터 ${new Date().getFullYear()}년 사이의 4자리 숫자로 입력해주세요.`);
      return;
    }
    setSaving(true);
    setErrorMessage("");
    let avatarPath = "";
    let profileInserted = false;
    try {
      avatarPath = await uploadMemberAvatar(authUser.id, form.photo);
      const { error } = await supabase.from("members").insert({
        auth_user_id: authUser.id,
        name,
        birth_year: Number(form.birthYear),
        level: form.level,
        avatar_path: avatarPath,
      });
      if (error) throw error;
      profileInserted = true;
      await onSubmitted();
    } catch {
      if (avatarPath && !profileInserted) await removeMemberAvatar(avatarPath);
      setErrorMessage(profileInserted ? "가입 정보는 저장되었지만 상태를 새로고침하지 못했어요. 페이지를 다시 열어주세요." : avatarPath ? "가입 정보를 저장하지 못했어요. 잠시 후 다시 시도해주세요." : "사진을 업로드하지 못했어요. 잠시 후 다시 시도해주세요.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="min-h-[100dvh] bg-baeruri-background px-4 py-8 text-baeruri-text">
      <div className="mx-auto w-full max-w-md">
        <div className="text-center">
          <img src="/brand/baeruri-logo.png" alt="TEAM BAERURI" className="mx-auto h-20 w-40 object-contain" />
          <h1 className="font-baeruri-display mt-3 text-[25px]">가입 정보 작성</h1>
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
            <ProfileField label="출생연도"><input inputMode="numeric" maxLength={4} value={form.birthYear} onChange={(event) => setForm((current) => ({ ...current, birthYear: event.target.value.replace(/\D/g, "").slice(0, 4) }))} className="baeruri-input w-full bg-white tabular-nums" placeholder="예: 1992" /></ProfileField>
            <ProfileField label="급수"><select value={form.level} onChange={(event) => setForm((current) => ({ ...current, level: event.target.value }))} className="baeruri-input w-full bg-white"><option value="">급수 선택</option>{LEVELS.map((level) => <option key={level}>{level}</option>)}</select></ProfileField>
          </div>
          {errorMessage ? <p className="mt-4 break-keep rounded-2xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700" role="alert">{errorMessage}</p> : null}
          <button type="submit" disabled={saving} className="mt-5 min-h-12 w-full rounded-2xl bg-baeruri-pink-strong px-5 text-sm font-bold text-white disabled:opacity-60">{saving ? "저장 중" : "가입 신청하기"}</button>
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
