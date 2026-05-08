import React, { useState } from "react";
import { Card, CardContent } from "../ui/Card";
import { Button } from "../ui/Button";
import { ToastProvider, useToast } from "../../hooks/useToast";
import { useLocalStorageState } from "../../hooks/useLocalStorage";

function PublicInviteFormInner() {
  const showToast = useToast();
  const [, setRequests] = useLocalStorageState("funcock-join-requests", []);
  const [form, setForm] = useState({ nick: "", name: "", gender: "", birth: "", level: "", memo: "" });
  const [submitted, setSubmitted] = useState(false);

  const submit = () => {
    if (!form.nick || !form.name || !form.gender || !form.birth || !form.level) {
      showToast("필수 정보를 모두 입력해주세요", "amber");
      return;
    }
    const item = { id: Date.now(), ...form, status: "대기", route: "초대링크", createdAt: new Date().toLocaleString("ko-KR") };
    setRequests((prev) => [item, ...prev]);
    setSubmitted(true);
  };

  if (submitted) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-sky-50 via-white to-slate-50 p-4">
        <div className="w-full max-w-md space-y-4 text-center">
          <p className="text-5xl">🎉</p>
          <h2 className="text-2xl font-black">신청 완료!</h2>
          <p className="text-slate-500">운영진 승인 후 참석투표가 가능합니다.<br />연락을 기다려주세요.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-sky-50 via-white to-slate-50 p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <p className="text-4xl">🏸</p>
          <h1 className="mt-3 text-2xl font-black">FUN&COCK 배드민턴 클럽</h1>
          <p className="mt-2 text-sm text-slate-500">아래 양식을 작성하면 운영진 승인 후 참석투표가 가능합니다.</p>
        </div>
        <Card className="rounded-3xl border-slate-100 shadow-sm">
          <CardContent className="p-6">
            <p className="text-sm font-bold text-sky-700">가입 신청</p>
            <h2 className="mb-4 text-xl font-black">회원 정보 입력</h2>
            <div className="space-y-2">
              <input value={form.nick} onChange={(e) => setForm((p) => ({ ...p, nick: e.target.value }))} className="w-full rounded-2xl border border-slate-200 p-4 text-sm outline-none" placeholder="닉네임 *" />
              <input value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} className="w-full rounded-2xl border border-slate-200 p-4 text-sm outline-none" placeholder="실명 *" />
              <div className="grid grid-cols-2 gap-2">
                <select value={form.gender} onChange={(e) => setForm((p) => ({ ...p, gender: e.target.value }))} className="rounded-2xl border border-slate-200 bg-white p-4 text-sm outline-none">
                  <option value="">성별 *</option>
                  <option>남</option>
                  <option>여</option>
                </select>
                <input value={form.birth} onChange={(e) => setForm((p) => ({ ...p, birth: e.target.value }))} className="rounded-2xl border border-slate-200 p-4 text-sm outline-none" placeholder="출생연도 *" />
              </div>
              <select value={form.level} onChange={(e) => setForm((p) => ({ ...p, level: e.target.value }))} className="w-full rounded-2xl border border-slate-200 bg-white p-4 text-sm outline-none">
                <option value="">급수 선택 *</option><option>S</option><option>A</option><option>B</option><option>C</option><option>D</option><option>E</option>
              </select>
              <input value={form.memo} onChange={(e) => setForm((p) => ({ ...p, memo: e.target.value }))} className="w-full rounded-2xl border border-slate-200 p-4 text-sm outline-none" placeholder="가입 경로 / 한마디" />
              <Button onClick={submit} className="w-full rounded-2xl bg-slate-950 py-6 text-white">가입 신청하기</Button>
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
