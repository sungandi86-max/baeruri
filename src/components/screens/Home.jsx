import React from "react";
import { Card, CardContent } from "../ui/Card";
import { Badge } from "../ui/Badge";
import { StatCard } from "../ui/StatCard";
import { EmptyState } from "../ui/EmptyState";
import { useLocalStorageState } from "../../hooks/useLocalStorage";
import { getGuestDisplayName } from "../../utils/guest";

export function Home({ members, events, votes, payments }) {
  const [guestDetails] = useLocalStorageState("funcock-guest-details", {});
  const latestEvent = events[0];
  const latestVotes = votes[latestEvent?.id] || {};
  const voteRows = Object.entries(latestVotes).map(([id, type]) => {
    const member = members.find((m) => String(m.id) === String(id));
    const guest = guestDetails[id];
    return {
      id,
      type,
      name: member?.nick || (guest ? `게스트:${guest.name}` : getGuestDisplayName(id, guestDetails)),
      feeType: member?.feeType || "게스트",
    };
  });
  const activeVoteRows = voteRows.filter((row) => row.type !== "불참");
  const joined = voteRows.filter((row) => row.type === "참석").length;
  const waiting = voteRows.filter((row) => row.type === "대기신청").length;
  const absent = voteRows.filter((row) => row.type === "불참").length;
  const unpaid = payments.filter((p) => !p.paid);
  const activeMembers = members.filter((m) => m.status !== "탈퇴");
  const todayText = new Date().toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric", weekday: "short" });

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-4">
        <StatCard icon="👥" label="활동 회원" value={`${activeMembers.length}명`} sub="탈퇴 제외" />
        <StatCard icon="🏸" label="최근 일정" value={latestEvent?.title || "없음"} sub={latestEvent ? `${latestEvent.date} · ${latestEvent.capacity}명` : "일정 등록 필요"} />
        <StatCard icon="🗳️" label="참석/대기" value={`${joined}/${waiting}`} sub={`불참 ${absent}명`} />
        <StatCard icon="💰" label="미입금" value={`${unpaid.length}건`} sub="정산 확인 필요" />
      </div>

      <Card className="rounded-3xl border-slate-100 shadow-sm">
        <CardContent className="p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-sm font-bold text-sky-700">FUN&COCK Court</p>
              <h3 className="text-xl font-black">FUN&COCK Court 홈</h3>
              <p className="mt-2 text-sm text-slate-500">{todayText} 기준 클럽 운영 현황입니다.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge tone="blue">참석투표</Badge>
              <Badge tone="green">현장모드</Badge>
              <Badge tone="amber">정산관리</Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="rounded-3xl border-slate-100 shadow-sm">
          <CardContent className="p-6">
            <p className="text-sm font-bold text-sky-700">최근 일정</p>
            <h3 className="mb-4 text-xl font-black">{latestEvent?.title || "등록된 일정 없음"}</h3>
            {latestEvent ? (
              <div className="space-y-3 text-sm">
                <div className="flex justify-between rounded-2xl bg-slate-50 p-4"><span>날짜</span><b>{latestEvent.date}({latestEvent.day})</b></div>
                <div className="flex justify-between rounded-2xl bg-slate-50 p-4"><span>장소</span><b>{latestEvent.place}</b></div>
                <div className="flex justify-between rounded-2xl bg-slate-50 p-4"><span>시간</span><b>{latestEvent.start}~{latestEvent.end}</b></div>
                <div className="flex justify-between rounded-2xl bg-slate-50 p-4"><span>코트/정원</span><b>{latestEvent.courtCount}코트 · {latestEvent.capacity}명</b></div>
                <div className="flex justify-between rounded-2xl bg-slate-50 p-4"><span>투표 마감</span><b>{latestEvent.pollEnd || "당일 18:00"}</b></div>
              </div>
            ) : <EmptyState title="등록된 일정이 없습니다" />}
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-slate-100 shadow-sm">
          <CardContent className="p-6">
            <p className="text-sm font-bold text-sky-700">신청 현황</p>
            <h3 className="mb-4 text-xl font-black">최근 일정 신청자</h3>
            {activeVoteRows.length === 0 ? <EmptyState title="아직 참석/대기 신청자가 없습니다" /> : (
              <div className="space-y-2">
                {activeVoteRows.slice(0, 10).map((row) => (
                  <div key={row.id} className="flex items-center justify-between rounded-2xl border border-slate-100 p-3 text-sm">
                    <div className="flex items-center gap-2"><b>{row.name}</b><Badge tone={row.feeType === "게스트" ? "amber" : row.feeType === "월비" ? "green" : "blue"}>{row.feeType}</Badge></div>
                    <Badge tone={row.type === "참석" ? "green" : row.type === "대기신청" ? "amber" : "red"}>{row.type}</Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="rounded-3xl border-slate-100 shadow-sm">
        <CardContent className="p-6">
          <p className="text-sm font-bold text-sky-700">운영 체크</p>
          <h3 className="mb-4 text-xl font-black">오늘 확인할 일</h3>
          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-2xl bg-slate-50 p-5 text-sm leading-6 text-slate-600"><b className="text-slate-950">참석투표</b><br />정원과 대기자를 확인합니다.</div>
            <div className="rounded-2xl bg-slate-50 p-5 text-sm leading-6 text-slate-600"><b className="text-slate-950">참석관리</b><br />콕 제출자만 출석 처리합니다.</div>
            <div className="rounded-2xl bg-slate-50 p-5 text-sm leading-6 text-slate-600"><b className="text-slate-950">정산관리</b><br />미입금 {unpaid.length}건을 확인합니다.</div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
