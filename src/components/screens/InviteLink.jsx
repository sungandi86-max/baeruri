import React from "react";
import { Card, CardContent } from "../ui/Card";
import { StatCard } from "../ui/StatCard";
import { CopyButton } from "../ui/CopyButton";
import { useLocalStorageState } from "../../hooks/useLocalStorage";

export function InviteLink() {
  const [requests] = useLocalStorageState("funcock-join-requests", []);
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

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard icon="🔗" label="초대 링크" value="활성" sub="신규 회원용" />
        <StatCard icon="📥" label="신청 누적" value={`${requests.length}건`} sub="로컬 저장" />
        <StatCard icon="⏳" label="승인 대기" value={`${requests.filter((r) => r.status === "대기").length}건`} sub="처리 필요" />
      </div>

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
    </div>
  );
}
