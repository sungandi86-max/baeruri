import React, { useState } from "react";
import { Card, CardContent } from "../ui/Card";
import { Button } from "../ui/Button";
import { Badge } from "../ui/Badge";
import { StatCard } from "../ui/StatCard";
import { EmptyState } from "../ui/EmptyState";
import { useLocalStorageState } from "../../hooks/useLocalStorage";
import { useToast } from "../../hooks/useToast";

export function JoinRequests({ members, setMembers }) {
  const showToast = useToast();
  const [filter, setFilter] = useState("전체");
  const [requests, setRequests] = useLocalStorageState("funcock-join-requests", []);

  const approve = (request) => {
    const exists = members.some((m) =>
      String(m.nick).trim().toLowerCase() === String(request.nick).trim().toLowerCase() ||
      String(m.name).trim().toLowerCase() === String(request.name).trim().toLowerCase()
    );
    if (exists) return showToast("이미 등록된 회원입니다", "amber");

    setMembers((prev) => [
      {
        id: Date.now(),
        nick: request.nick,
        name: request.name,
        gender: request.gender,
        birth: request.birth,
        level: request.level,
        memberType: "게스트",
        feeType: "게스트",
        role: ["회원"],
        status: "활동중",
      },
      ...prev,
    ]);

    setRequests((prev) => prev.map((item) => item.id === request.id ? { ...item, status: "승인" } : item));
    showToast(`${request.nick} 승인 완료`, "green");
  };

  const reject = (request) => {
    setRequests((prev) => prev.map((item) => item.id === request.id ? { ...item, status: "거절" } : item));
    showToast(`${request.nick} 거절 처리`, "amber");
  };

  const filteredRequests = requests.filter((request) => {
    if (filter === "전체") return true;
    return request.status === filter;
  });

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard icon="📥" label="전체 신청" value={`${requests.length}건`} sub="누적 기준" />
        <StatCard icon="⏳" label="대기중" value={`${requests.filter((r) => r.status === "대기").length}건`} sub="처리 필요" />
        <StatCard icon="✅" label="승인완료" value={`${requests.filter((r) => r.status === "승인").length}건`} sub="가입 완료" />
      </div>

      <Card className="rounded-3xl border-slate-100 shadow-sm">
        <CardContent className="p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              {["전체", "대기", "승인", "거절"].map((item) => (
                <Button
                  key={item}
                  onClick={() => setFilter(item)}
                  variant="outline"
                  className={`rounded-full ${filter === item ? "bg-slate-950 text-white" : ""}`}
                >
                  {item}
                </Button>
              ))}
            </div>
            {requests.length > 0 && (
              <Button
                variant="outline"
                className="rounded-full border-red-200 text-red-500 hover:bg-red-50"
                onClick={() => { if (window.confirm("가입신청 목록을 전체 삭제할까요?")) { setRequests([]); showToast("목록이 초기화되었습니다", "amber"); } }}
              >
                목록 초기화
              </Button>
            )}
          </div>

          <p className="text-sm font-bold text-sky-700">가입신청</p>
          <h3 className="mb-4 text-xl font-black">신규 가입 요청</h3>

          {filteredRequests.length === 0 ? (
            <EmptyState title="가입 신청이 없습니다" />
          ) : (
            <div className="space-y-3">
              {filteredRequests.map((request) => (
                <div key={request.id} className="rounded-2xl border border-slate-100 p-5">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <b className="text-lg">{request.nick}</b>
                        <Badge tone={request.status === "승인" ? "green" : request.status === "거절" ? "red" : "amber"}>{request.status}</Badge>
                        <Badge tone="blue">{request.level}</Badge>
                      </div>
                      <p className="mt-2 text-sm text-slate-500">{request.name} · {request.gender} · {request.birth}년생</p>
                      <p className="mt-1 text-sm text-slate-400">{request.memo}</p>
                    </div>

                    <div className="flex gap-2">
                      <Button
                        onClick={() => approve(request)}
                        disabled={request.status === "승인"}
                        className="rounded-full bg-slate-950 text-white disabled:opacity-40"
                      >
                        승인
                      </Button>
                      <Button
                        onClick={() => reject(request)}
                        disabled={request.status === "거절" || request.status === "승인"}
                        variant="outline"
                        className="rounded-full disabled:opacity-40"
                      >
                        거절
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
