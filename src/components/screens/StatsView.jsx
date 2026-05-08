import React from "react";
import { Card, CardContent } from "../ui/Card";
import { StatCard } from "../ui/StatCard";

export function StatsView({ members, events, payments }) {
  const activeMembers = members.filter((m) => m.status !== "탈퇴");
  const monthlyMembers = activeMembers.filter((m) => m.feeType === "월비");
  const dailyMembers = activeMembers.filter((m) => m.feeType === "일비");
  const maleMembers = activeMembers.filter((m) => m.gender === "남");
  const femaleMembers = activeMembers.filter((m) => m.gender === "여");

  const paid = payments.filter((p) => p.paid);
  const unpaid = payments.filter((p) => !p.paid);

  const totalAmount = payments.reduce((sum, p) => sum + p.amount, 0);
  const paidAmount = paid.reduce((sum, p) => sum + p.amount, 0);

  const levelCounts = {
    S: activeMembers.filter((m) => m.level === "S").length,
    A: activeMembers.filter((m) => m.level === "A").length,
    B: activeMembers.filter((m) => m.level === "B").length,
    C: activeMembers.filter((m) => m.level === "C").length,
    D: activeMembers.filter((m) => m.level === "D").length,
    E: activeMembers.filter((m) => m.level === "E").length,
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-4">
        <StatCard icon="👥" label="활동 회원" value={`${activeMembers.length}명`} sub={`전체 ${members.length}명 중`} />
        <StatCard icon="🏸" label="등록 일정" value={`${events.length}개`} sub="전체 일정" />
        <StatCard icon="💰" label="총 정산액" value={`${totalAmount.toLocaleString()}원`} sub="누적 기준" />
        <StatCard icon="✅" label="입금 완료" value={`${paidAmount.toLocaleString()}원`} sub={`${paid.length}건`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="rounded-3xl border-slate-100 shadow-sm">
          <CardContent className="p-6">
            <p className="text-sm font-bold text-sky-700">회원 통계</p>
            <h3 className="mb-4 text-xl font-black">회원 구성</h3>

            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between rounded-2xl bg-slate-50 p-4"><span>월비 회원</span><b>{monthlyMembers.length}명</b></div>
              <div className="flex items-center justify-between rounded-2xl bg-slate-50 p-4"><span>일비 회원</span><b>{dailyMembers.length}명</b></div>
              <div className="flex items-center justify-between rounded-2xl bg-slate-50 p-4"><span>남성 회원</span><b>{maleMembers.length}명</b></div>
              <div className="flex items-center justify-between rounded-2xl bg-slate-50 p-4"><span>여성 회원</span><b>{femaleMembers.length}명</b></div>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-slate-100 shadow-sm">
          <CardContent className="p-6">
            <p className="text-sm font-bold text-sky-700">정산 통계</p>
            <h3 className="mb-4 text-xl font-black">입금 현황</h3>

            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between rounded-2xl bg-slate-50 p-4"><span>입금 완료</span><b>{paid.length}건</b></div>
              <div className="flex items-center justify-between rounded-2xl bg-slate-50 p-4"><span>미입금</span><b>{unpaid.length}건</b></div>
              <div className="flex items-center justify-between rounded-2xl bg-slate-50 p-4"><span>게스트 정산</span><b>{payments.filter((p) => p.category === "게스트").length}건</b></div>
              <div className="flex items-center justify-between rounded-2xl bg-slate-50 p-4"><span>일비 정산</span><b>{payments.filter((p) => p.category === "일비").length}건</b></div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="rounded-3xl border-slate-100 shadow-sm">
        <CardContent className="p-6">
          <p className="text-sm font-bold text-sky-700">급수 통계</p>
          <h3 className="mb-4 text-xl font-black">회원 급수 분포</h3>

          <div className="grid gap-3 md:grid-cols-6">
            {Object.entries(levelCounts).map(([level, count]) => (
              <div key={level} className="rounded-2xl bg-slate-50 p-5 text-center">
                <p className="text-xs font-bold text-slate-400">{level}급</p>
                <p className="mt-2 text-3xl font-black text-slate-950">{count}</p>
                <p className="mt-1 text-xs text-slate-400">회원</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
