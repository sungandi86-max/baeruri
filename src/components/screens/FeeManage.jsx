import React from "react";
import { Card, CardContent } from "../ui/Card";
import { Button } from "../ui/Button";
import { StatCard } from "../ui/StatCard";
import { useLocalStorageState } from "../../hooks/useLocalStorage";
import { DEFAULT_FEE_SETTINGS } from "../../constants/fees";

export function FeeManage({ members, setMembers }) {
  const [feeSettings, setFeeSettings] = useLocalStorageState("funcock-fee-settings", DEFAULT_FEE_SETTINGS);

  const activeMembers = members.filter((m) => m.status !== "탈퇴");
  const monthlyMembers = activeMembers.filter((m) => m.feeType === "월비");
  const dailyMembers = activeMembers.filter((m) => m.feeType === "일비");

  const expectedMonthly = monthlyMembers.length * feeSettings.monthly;

  const updateMemberFeeType = (memberId, feeType) => {
    setMembers((prev) => prev.map((member) => member.id === memberId ? { ...member, feeType } : member));
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-4">
        <StatCard icon="👥" label="월비 회원" value={`${monthlyMembers.length}명`} sub="정회원" />
        <StatCard icon="🏸" label="일비 회원" value={`${dailyMembers.length}명`} sub="참석 기준" />
        <StatCard icon="💰" label="월 회비" value={`${feeSettings.monthly.toLocaleString()}원`} sub="기본 설정" />
        <StatCard icon="📈" label="예상 월비" value={`${expectedMonthly.toLocaleString()}원`} sub="월비 회원 기준" />
      </div>

      <Card className="rounded-3xl border-slate-100 shadow-sm">
        <CardContent className="p-6">
          <p className="text-sm font-bold text-sky-700">회비관리</p>
          <h3 className="mb-4 text-xl font-black">회비 설정</h3>

          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-2xl border border-slate-100 p-4">
              <p className="text-xs font-bold text-slate-400">월비</p>
              <input
                type="number"
                value={feeSettings.monthly}
                onChange={(e) => setFeeSettings((prev) => ({ ...prev, monthly: Number(e.target.value) }))}
                className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm"
              />
            </div>

            <div className="rounded-2xl border border-slate-100 p-4">
              <p className="text-xs font-bold text-slate-400">일비</p>
              <input
                type="number"
                value={feeSettings.daily}
                onChange={(e) => setFeeSettings((prev) => ({ ...prev, daily: Number(e.target.value) }))}
                className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm"
              />
            </div>

            <div className="rounded-2xl border border-slate-100 p-4">
              <p className="text-xs font-bold text-slate-400">게스트비</p>
              <input
                type="number"
                value={feeSettings.guest}
                onChange={(e) => setFeeSettings((prev) => ({ ...prev, guest: Number(e.target.value) }))}
                className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-3xl border-slate-100 shadow-sm">
        <CardContent className="p-6">
          <h3 className="mb-4 text-xl font-black">회원 회비 유형</h3>

          <div className="space-y-2">
            {activeMembers.map((member) => (
              <div key={member.id} className="flex items-center justify-between rounded-2xl border border-slate-100 p-4 text-sm">
                <div>
                  <b>{member.nick}</b>
                  <p className="text-slate-500">{member.name} · {member.level}</p>
                </div>

                <select
                  value={member.feeType}
                  onChange={(e) => updateMemberFeeType(member.id, e.target.value)}
                  className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-bold outline-none"
                >
                  <option>월비</option>
                  <option>일비</option>
                </select>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
