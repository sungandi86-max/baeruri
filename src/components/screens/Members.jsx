import React, { useState } from "react";
import { Card, CardContent } from "../ui/Card";
import { Badge } from "../ui/Badge";
import { StatCard } from "../ui/StatCard";
import { EmptyState } from "../ui/EmptyState";

export function Members({ members }) {
  const activeMembers = members.filter((m) => m.status !== "탈퇴");
  const [keyword, setKeyword] = useState("");
  const [levelFilter, setLevelFilter] = useState("전체");
  const [feeFilter, setFeeFilter] = useState("전체");

  const filtered = members.filter((member) => {
    const text = `${member.nick} ${member.name} ${member.gender} ${member.birth} ${member.level} ${member.feeType} ${member.status || "활동중"}`;
    const keywordOk = text.toLowerCase().includes(keyword.toLowerCase());
    const levelOk = levelFilter === "전체" || member.level === levelFilter;
    const feeOk = feeFilter === "전체" || member.feeType === feeFilter;
    return keywordOk && levelOk && feeOk;
  });

  const levels = ["전체", "S", "A", "B", "C", "D", "E"];
  const feeTypes = ["전체", "월비", "일비"];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-4">
        <StatCard icon="👥" label="활동 회원" value={`${activeMembers.length}명`} sub={`전체 ${members.length}명 중`} />
        <StatCard icon="💙" label="월비" value={`${members.filter((m) => m.status !== "탈퇴" && m.feeType === "월비").length}명`} sub="활동 회원" />
        <StatCard icon="🏸" label="일비" value={`${members.filter((m) => m.status !== "탈퇴" && m.feeType === "일비").length}명`} sub="활동 회원" />
        <StatCard icon="🔎" label="검색 결과" value={`${filtered.length}명`} sub="탈퇴 포함 검색" />
      </div>

      <Card className="rounded-3xl border-slate-100 shadow-sm">
        <CardContent className="p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-sm font-bold text-sky-700">회원</p>
              <h3 className="text-xl font-black">회원 명단</h3>
            </div>
            <div className="flex flex-wrap gap-2">
              <input value={keyword} onChange={(e) => setKeyword(e.target.value)} className="rounded-full border border-slate-200 px-4 py-2 text-sm outline-none" placeholder="닉네임/이름 검색" />
              <select value={levelFilter} onChange={(e) => setLevelFilter(e.target.value)} className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-bold outline-none">
                {levels.map((level) => <option key={level}>{level}</option>)}
              </select>
              <select value={feeFilter} onChange={(e) => setFeeFilter(e.target.value)} className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-bold outline-none">
                {feeTypes.map((type) => <option key={type}>{type}</option>)}
              </select>
            </div>
          </div>

          <div className="mt-6 overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-slate-400">
                  <th className="px-4 py-3">닉네임</th>
                  <th className="px-4 py-3">이름</th>
                  <th className="px-4 py-3">성별</th>
                  <th className="px-4 py-3">출생</th>
                  <th className="px-4 py-3">급수</th>
                  <th className="px-4 py-3">회비</th>
                  <th className="px-4 py-3">권한</th>
                  <th className="px-4 py-3">상태</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((member) => (
                  <tr key={member.id} className="border-b border-slate-50">
                    <td className="px-4 py-4 font-black">{member.nick}</td>
                    <td className="px-4 py-4">{member.name}</td>
                    <td className="px-4 py-4">{member.gender}</td>
                    <td className="px-4 py-4">{member.birth}</td>
                    <td className="px-4 py-4"><Badge tone="blue">{member.level}</Badge></td>
                    <td className="px-4 py-4"><Badge tone={member.feeType === "월비" ? "green" : "amber"}>{member.feeType}</Badge></td>
                    <td className="px-4 py-4 text-slate-500">{Array.isArray(member.role) ? member.role.join(" · ") : "회원"}</td>
                    <td className="px-4 py-4"><Badge tone={member.status === "탈퇴" ? "red" : "green"}>{member.status || "활동중"}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {filtered.length === 0 ? <div className="mt-4"><EmptyState title="검색 결과가 없습니다" /></div> : null}
        </CardContent>
      </Card>
    </div>
  );
}
