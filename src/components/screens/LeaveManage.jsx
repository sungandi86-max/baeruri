import React, { useState } from "react";
import { Card, CardContent } from "../ui/Card";
import { Button } from "../ui/Button";
import { Badge } from "../ui/Badge";
import { StatCard } from "../ui/StatCard";
import { EmptyState } from "../ui/EmptyState";
import { useLocalStorageState } from "../../hooks/useLocalStorage";
import { useToast } from "../../hooks/useToast";

export function LeaveManage({ members, setMembers, canMutate = true }) {
  const showToast = useToast();
  const [leaveHistory, setLeaveHistory] = useLocalStorageState("funcock-leave-history", []);
  const [selectedId, setSelectedId] = useState("");
  const [reason, setReason] = useState("");

  const activeMembers = members.filter((m) => m.status !== "탈퇴");

  const processLeave = () => {
    if (!canMutate) return showToast("실제 회원관리 권한이 필요한 작업이에요.", "amber");
    if (!selectedId) {
      showToast("탈퇴 회원을 선택해주세요", "amber");
      return;
    }

    const member = members.find((m) => String(m.id) === String(selectedId));
    if (!member) return;

    setMembers((prev) => prev.map((item) => item.id === member.id ? { ...item, status: "탈퇴" } : item));

    setLeaveHistory((prev) => [{
      id: Date.now(),
      nick: member.nick,
      name: member.name,
      reason: reason || "사유 미입력",
      leftAt: new Date().toLocaleString("ko-KR"),
    }, ...prev]);

    setSelectedId("");
    setReason("");
    showToast(`${member.nick} 탈퇴 처리 완료`, "green");
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-4">
        <StatCard icon="👥" label="활동 회원" value={`${activeMembers.length}명`} sub="운영중" />
        <StatCard icon="🚪" label="탈퇴 이력" value={`${leaveHistory.length}건`} sub="누적" />
        <StatCard icon="📦" label="기록 보존" value="ON" sub="삭제 안함" />
        <StatCard icon="🛡️" label="회원 상태" value="관리중" sub="status 기반" />
      </div>

      <Card className="rounded-3xl border-slate-100 shadow-sm">
        <CardContent className="p-6">
          <p className="text-sm font-bold text-sky-700">탈퇴관리</p>
          <h3 className="mb-4 text-xl font-black">회원 탈퇴 처리</h3>
          {!canMutate ? <p className="mb-4 rounded-2xl bg-baeruri-lavender px-4 py-3 text-xs leading-5 text-baeruri-secondary">QA 화면 미리보기입니다. 실제 회원관리 권한이 없어 탈퇴 처리는 비활성화됩니다.</p> : null}

          <div className="grid gap-3 md:grid-cols-[240px_1fr_auto]">
            <select value={selectedId} onChange={(e) => setSelectedId(e.target.value)} className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none">
              <option value="">회원 선택</option>
              {activeMembers.map((member) => (
                <option key={member.id} value={member.id}>{member.nick} ({member.name})</option>
              ))}
            </select>

            <input value={reason} onChange={(e) => setReason(e.target.value)} className="rounded-2xl border border-slate-200 px-4 py-3 text-sm outline-none" placeholder="탈퇴 사유" />

            <Button onClick={processLeave} disabled={!canMutate} className="rounded-2xl bg-slate-950 text-white disabled:opacity-40">탈퇴 처리</Button>
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-3xl border-slate-100 shadow-sm">
        <CardContent className="p-6">
          <h3 className="mb-4 text-xl font-black">탈퇴 이력</h3>

          {leaveHistory.length === 0 ? (
            <EmptyState title="탈퇴 처리 이력이 없습니다" />
          ) : (
            <div className="space-y-3">
              {leaveHistory.map((item) => (
                <div key={item.id} className="rounded-2xl border border-slate-100 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <b>{item.nick}</b>
                    <Badge tone="red">탈퇴</Badge>
                    <span className="text-xs text-slate-400">{item.leftAt}</span>
                  </div>
                  <p className="mt-2 text-sm text-slate-500">{item.name} · {item.reason}</p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
