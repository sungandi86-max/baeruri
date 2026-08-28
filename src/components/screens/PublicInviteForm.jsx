import React, { useState } from "react";
import { Card, CardContent } from "../ui/Card";
import { Button } from "../ui/Button";
import { ToastProvider, useToast } from "../../hooks/useToast";
import { useLocalStorageState } from "../../hooks/useLocalStorage";
import { isValidBirthDate } from "../../utils/identity";
import { BAERURI_LEVELS } from "../../constants/levels";

function PublicInviteFormInner() {
  const showToast = useToast();
  const [requests, setRequests] = useLocalStorageState("funcock-join-requests", []);
  const [members] = useLocalStorageState("funcock-members", []);
  const [form, setForm] = useState({ name: "", birthDate: "", gender: "", level: "", profileImage: "" });
  const [photoName, setPhotoName] = useState("");
  const [photoPending, setPhotoPending] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const submit = () => {
    const name = form.name.trim();
    if (!name || !form.profileImage || !form.birthDate || !form.gender || !form.level) {
      showToast("필수 정보를 모두 입력해주세요", "amber");
      return;
    }
    if (!isValidBirthDate(form.birthDate)) {
      showToast("생년월일을 정확히 입력해주세요", "amber");
      return;
    }
    const normalizedName = normalizeName(name);
    const isMember = members.some((member) => normalizeName(member.name) === normalizedName && member.status !== "탈퇴");
    const isPending = requests.some((request) => normalizeName(request.name) === normalizedName && request.status !== "거절");
    if (isMember || isPending) {
      showToast("이미 등록되었거나 승인 대기 중인 실명입니다", "amber");
      return;
    }
    const item = {
      id: `join-${Date.now()}`,
      name,
      nick: "",
      birthDate: form.birthDate,
      birthYear: form.birthDate.slice(0, 4),
      birth: form.birthDate,
      gender: form.gender === "female" ? "여" : "남",
      genderCode: form.gender,
      level: form.level,
      profileImage: form.profileImage,
      status: "대기",
      route: "TEAM BAERURI 공개 가입",
      createdAt: new Date().toISOString(),
    };
    const nextRequests = [item, ...requests];
    try {
      localStorage.setItem("funcock-join-requests", JSON.stringify(nextRequests));
    } catch {
      showToast("사진 저장 공간이 부족해 신청을 저장하지 못했어요. 다른 사진으로 다시 시도해주세요", "amber");
      return;
    }
    setRequests(nextRequests);
    setSubmitted(true);
  };

  const selectPhoto = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      showToast("JPG, PNG 또는 WebP 사진을 선택해주세요", "amber");
      event.target.value = "";
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      showToast("사진은 8MB 이하로 선택해주세요", "amber");
      event.target.value = "";
      return;
    }
    setPhotoPending(true);
    try {
      const profileImage = await resizeProfileImage(file);
      setForm((current) => ({ ...current, profileImage }));
      setPhotoName(file.name);
    } catch {
      showToast("사진을 처리하지 못했어요. 다른 이미지를 선택해주세요", "amber");
      event.target.value = "";
    } finally {
      setPhotoPending(false);
    }
  };

  if (submitted) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-baeruri-background p-4">
        <div className="w-full max-w-md space-y-4 text-center">
          <img src="/brand/baeruri-bear.png" alt="TEAM BAERURI 곰돌이 캐릭터" className="mx-auto h-24 w-24 object-contain" />
          <h2 className="font-baeruri-display text-2xl">가입 신청 완료</h2>
          <p className="break-keep text-baeruri-secondary">가입 신청이 완료되었습니다.<br />운영진 승인 후 TEAM BAERURI 앱을 <span className="whitespace-nowrap">이용할 수 있어요.</span></p>
          <a href="/" className="inline-flex min-h-12 items-center justify-center rounded-2xl border border-baeruri-border bg-white px-5 text-sm font-semibold text-baeruri-secondary">홈으로 돌아가기</a>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-baeruri-background p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <img src="/brand/baeruri-logo.png" alt="TEAM BAERURI" className="mx-auto h-20 w-40 object-contain" />
          <h1 className="font-baeruri-display mt-3 text-2xl">TEAM BAERURI 가입하기</h1>
          <p className="mt-2 break-keep text-sm text-baeruri-secondary">가입 신청 후 운영진 승인이 완료되면 정모와 게스트 모집을 <span className="whitespace-nowrap">이용할 수 있어요.</span></p>
        </div>
        <Card className="rounded-[24px] border-baeruri-border shadow-sm">
          <CardContent className="p-6">
            <p className="text-sm font-semibold text-baeruri-pink">가입 신청</p>
            <h2 className="font-baeruri-display mb-5 text-xl">회원 정보 입력</h2>
            <div className="space-y-4">
              <InviteField label="실명" required><input value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} className="baeruri-input w-full bg-white" placeholder="예: 박숙현" /></InviteField>
              <InviteField label="사진" required asGroup>
                <div className="flex items-center gap-4 rounded-2xl border border-baeruri-border bg-white p-3">
                  {form.profileImage ? <img src={form.profileImage} alt="가입 신청 사진 미리보기" width="72" height="72" className="h-16 w-16 shrink-0 rounded-2xl object-cover" /> : <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-baeruri-pink-soft text-sm font-semibold text-baeruri-pink">사진</span>}
                  <label className="min-w-0 flex-1 cursor-pointer rounded-2xl focus-within:ring-2 focus-within:ring-baeruri-pink focus-within:ring-offset-2"><span className="flex min-h-12 items-center justify-center rounded-2xl border border-baeruri-border px-4 text-sm font-semibold text-baeruri-secondary">{photoPending ? "사진 처리 중" : form.profileImage ? "사진 변경" : "사진 선택"}</span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={selectPhoto} disabled={photoPending} className="sr-only" /></label>
                </div>
                {photoName ? <span className="mt-2 block truncate text-xs text-baeruri-muted">{photoName}</span> : null}
              </InviteField>
              <InviteField label="생년월일" required><input type="date" min="1900-01-01" max={new Date().toISOString().slice(0, 10)} value={form.birthDate} onChange={(e) => setForm((p) => ({ ...p, birthDate: e.target.value }))} className="baeruri-input w-full bg-white tabular-nums" /></InviteField>
              <InviteField label="성별" required><select value={form.gender} onChange={(e) => setForm((p) => ({ ...p, gender: e.target.value }))} className="baeruri-input w-full bg-white"><option value="">성별 선택 *</option><option value="female">여성</option><option value="male">남성</option></select></InviteField>
              <InviteField label="급수" required><select value={form.level} onChange={(e) => setForm((p) => ({ ...p, level: e.target.value }))} className="baeruri-input w-full bg-white">
                <option value="">급수 선택 *</option>{BAERURI_LEVELS.map((level) => <option key={level}>{level}</option>)}
              </select></InviteField>
              <p className="break-keep rounded-2xl bg-baeruri-background px-4 py-3 text-xs leading-5 text-baeruri-secondary">회원 유형은 운영진 승인 단계에서 <span className="whitespace-nowrap">게스트·스폰·미스폰</span> 중 하나로 지정됩니다.</p>
              <Button onClick={submit} disabled={photoPending} className="w-full rounded-2xl bg-baeruri-pink py-6 text-white disabled:opacity-50">가입 신청하기</Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export function PublicInviteForm() {
  return <ToastProvider><PublicInviteFormInner /></ToastProvider>;
}

function InviteField({ label, hint, required = false, asGroup = false, children }) {
  const content = <><span className="mb-2 block text-sm font-semibold text-baeruri-text">{label}{required ? <span className="ml-1 text-baeruri-pink">*</span> : null}{hint ? <small className="ml-2 font-normal text-baeruri-muted">{hint}</small> : null}</span>{children}</>;
  return asGroup ? <div className="text-left">{content}</div> : <label className="block text-left">{content}</label>;
}

function normalizeName(value) {
  return String(value || "").replace(/\s+/g, " ").trim().toLocaleLowerCase("ko-KR");
}

function resizeProfileImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const image = new Image();
      image.onerror = reject;
      image.onload = () => {
        const scale = Math.min(1, 512 / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext("2d");
        if (!context) { reject(new Error("canvas unavailable")); return; }
        context.fillStyle = "#FFFFFF";
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      image.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}
