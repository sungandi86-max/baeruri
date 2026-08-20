import React, { useState } from "react";
import { Card, CardContent } from "../ui/Card";
import { Button } from "../ui/Button";
import { ToastProvider, useToast } from "../../hooks/useToast";
import { useLocalStorageState } from "../../hooks/useLocalStorage";

function PublicInviteFormInner() {
  const showToast = useToast();
  const [, setRequests] = useLocalStorageState("funcock-join-requests", []);
  const [form, setForm] = useState({ nick: "", name: "", gender: "", birth: "", level: "", memberType: "", memo: "" });
  const [submitted, setSubmitted] = useState(false);

  const submit = () => {
    if (!form.name.trim() || !form.gender || !form.birth || !form.level || !form.memberType) {
      showToast("필수 정보를 모두 입력해주세요", "amber");
      return;
    }
    const item = { id: Date.now(), ...form, status: "대기", route: "초대링크", createdAt: new Date().toLocaleString("ko-KR") };
    setRequests((prev) => [item, ...prev]);
    setSubmitted(true);
  };

  if (submitted) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-baeruri-background p-4">
        <div className="w-full max-w-md space-y-4 text-center">
          <img src="/brand/baeruri-bear.png" alt="TEAM BAERURI 곰돌이 캐릭터" className="mx-auto h-24 w-24 object-contain" />
          <h2 className="font-baeruri-display text-2xl">가입 신청 완료</h2>
          <p className="break-keep text-baeruri-secondary">운영진 승인 후 정모 참석 신청이 가능합니다.<br />연락을 기다려주세요.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-baeruri-background p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <img src="/brand/baeruri-logo.png" alt="TEAM BAERURI" className="mx-auto h-20 w-40 object-contain" />
          <h1 className="font-baeruri-display mt-3 text-2xl">실명 회원 가입</h1>
          <p className="mt-2 break-keep text-sm text-baeruri-secondary">실명 회원 승인 후 정모 참석 신청과 게스트 모집을 이용할 수 있습니다.</p>
        </div>
        <Card className="rounded-[24px] border-baeruri-border shadow-sm">
          <CardContent className="p-6">
            <p className="text-sm font-semibold text-baeruri-pink">가입 신청</p>
            <h2 className="font-baeruri-display mb-5 text-xl">회원 정보 입력</h2>
            <div className="space-y-4">
              <InviteField label="실명" required><input value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} className="baeruri-input w-full bg-white" placeholder="예: 박숙현" /></InviteField>
              <InviteField label="닉네임" hint="선택"><input value={form.nick} onChange={(e) => setForm((p) => ({ ...p, nick: e.target.value }))} className="baeruri-input w-full bg-white" placeholder="닉네임" /></InviteField>
              <div className="grid grid-cols-2 gap-2">
                <InviteField label="성별" required><select value={form.gender} onChange={(e) => setForm((p) => ({ ...p, gender: e.target.value }))} className="baeruri-input w-full bg-white">
                  <option value="">성별 *</option>
                  <option>남</option>
                  <option>여</option>
                </select></InviteField>
                <InviteField label="출생연도" required><input value={form.birth} onChange={(e) => setForm((p) => ({ ...p, birth: e.target.value }))} className="baeruri-input w-full bg-white" placeholder="예: 1990" /></InviteField>
              </div>
              <InviteField label="급수" required><select value={form.level} onChange={(e) => setForm((p) => ({ ...p, level: e.target.value }))} className="baeruri-input w-full bg-white">
                <option value="">급수 선택 *</option><option>S</option><option>A</option><option>B</option><option>C</option><option>D</option><option>E</option>
              </select></InviteField>
              <InviteField label="회원 유형" required><select value={form.memberType} onChange={(e) => setForm((p) => ({ ...p, memberType: e.target.value }))} className="baeruri-input w-full bg-white">
                <option value="">회원 유형 *</option><option>게스트</option><option>스폰</option><option>미스폰</option>
              </select></InviteField>
              <InviteField label="가입 경로 / 한마디" hint="선택"><input value={form.memo} onChange={(e) => setForm((p) => ({ ...p, memo: e.target.value }))} className="baeruri-input w-full bg-white" placeholder="운영진에게 전할 내용" /></InviteField>
              <Button onClick={submit} className="w-full rounded-2xl bg-baeruri-pink py-6 text-white">가입 신청하기</Button>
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

function InviteField({ label, hint, required = false, children }) {
  return <label className="block text-left"><span className="mb-2 block text-sm font-semibold text-baeruri-text">{label}{required ? <span className="ml-1 text-baeruri-pink">*</span> : null}{hint ? <small className="ml-2 font-normal text-baeruri-muted">{hint}</small> : null}</span>{children}</label>;
}
