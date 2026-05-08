import React, { useState } from "react";
import { Card, CardContent } from "../ui/Card";
import { Button } from "../ui/Button";
import { StatCard } from "../ui/StatCard";
import { CopyButton } from "../ui/CopyButton";
import { useLocalStorageState } from "../../hooks/useLocalStorage";
import { useToast } from "../../hooks/useToast";

export function InviteLink({ onSubmitRequest, isPublicInvite = false }) {
  const showToast = useToast();
  const [requests, setRequests] = useLocalStorageState("funcock-join-requests", []);
  const [form, setForm] = useState({ nick: "", name: "", gender: "", birth: "", level: "D", memo: "" });
  const inviteUrl = `${window.location.origin}/invite/fc2026`;
  const kakaoText = [
    "🏸 FUN&COCK 배드민턴 클럽 가입 안내",
    "",
    "아래 링크에서 가입 신청해주세요.",
    inviteUrl,
    "",
    "신청 시 닉네임 / 실명 / 성별 / 출생연도 / 급수를 입력해주세요.",
    "운영진 승인 후 참석투표가 가능합니다.",
  ].join(String.fromCharCode(10));

  const submit = () => {
    if (!form.nick || !form.name || !form.gender || !form.birth || !form.level) {
      showToast("필수 정보를 모두 입력해주세요", "amber");
      return;
    }
    const item = { id: Date.now(), ...form, status: "대기", route: "초대링크", createdAt: new Date().toLocaleString("ko-KR") };
    setRequests((prev) => [item, ...prev]);
    setForm({ nick: "", name: "", gender: "", birth: "", level: "D", memo: "" });
    showToast("가입 신청이 접수되었습니다", "green");
    onSubmitRequest(item);
  };

  const joinForm = (
    <div className="space-y-2">
      <input value={form.nick} onChange={(e) => setForm((p) => ({ ...p, nick: e.target.value }))} className="w-full rounded-2xl border border-slate-200 p-4 text-sm outline-none" placeholder="닉네임" />
      <input value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} className="w-full rounded-2xl border border-slate-200 p-4 text-sm outline-none" placeholder="실명" />
      <div className="grid grid-cols-2 gap-2">
        <select value={form.gender} onChange={(e) => setForm((p) => ({ ...p, gender: e.target.value }))} className="rounded-2xl border border-slate-200 bg-white p-4 text-sm outline-none">
          <option value="">성별</option>
          <option>남</option>
          <option>여</option>
        </select>
        <input value={form.birth} onChange={(e) => setForm((p) => ({ ...p, birth: e.target.value }))} className="rounded-2xl border border-slate-200 p-4 text-sm outline-none" placeholder="출생연도" />
      </div>
      <select value={form.level} onChange={(e) => setForm((p) => ({ ...p, level: e.target.value }))} className="w-full rounded-2xl border border-slate-200 bg-white p-4 text-sm outline-none">
        <option>S</option><option>A</option><option>B</option><option>C</option><option>D</option><option>E</option>
      </select>
      <input value={form.memo} onChange={(e) => setForm((p) => ({ ...p, memo: e.target.value }))} className="w-full rounded-2xl border border-slate-200 p-4 text-sm outline-none" placeholder="가입 경로 / 한마디" />
      <Button onClick={submit} className="w-full rounded-2xl bg-slate-950 py-6 text-white">가입 신청하기</Button>
    </div>
  );

  if (isPublicInvite) {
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
              {joinForm}
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard icon="🔗" label="초대 링크" value="활성" sub="신규 회원용" />
        <StatCard icon="📥" label="신청 누적" value={`${requests.length}건`} sub="로컬 저장" />
        <StatCard icon="⏳" label="승인 대기" value={`${requests.filter((r) => r.status === "대기").length}건`} sub="처리 필요" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
        <Card className="rounded-3xl border-slate-100 shadow-sm">
          <CardContent className="p-6">
            <p className="text-sm font-bold text-sky-700">가입링크</p>
            <h3 className="mb-4 text-xl font-black">신규 회원 초대</h3>
            <div className="rounded-2xl bg-slate-50 p-5">
              <p className="text-xs font-bold text-slate-400">현재 초대 링크</p>
              <div className="mt-2 break-all rounded-xl bg-white p-4 text-sm font-bold text-slate-800">{inviteUrl}</div>
              <div className="mt-4 flex flex-wrap gap-2">
                <CopyButton text={inviteUrl}>링크 복사</CopyButton>
                <CopyButton text={kakaoText}>카톡 문구 복사</CopyButton>
              </div>
            </div>

            <div className="mt-5 rounded-2xl border border-slate-100 p-5">
              <h4 className="font-black text-slate-950">카톡 안내문 미리보기</h4>
              <pre className="mt-3 whitespace-pre-wrap rounded-2xl bg-slate-50 p-4 text-sm leading-7">{kakaoText}</pre>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-slate-100 shadow-sm">
          <CardContent className="p-6">
            <p className="text-sm font-bold text-sky-700">가입 신청 화면</p>
            <h3 className="mb-4 text-xl font-black">회원 입력 정보</h3>
            {joinForm}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
