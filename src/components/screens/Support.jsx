import React, { useState } from "react";
import { Card, CardContent } from "../ui/Card";
import { Button } from "../ui/Button";
import { Badge } from "../ui/Badge";
import { StatCard } from "../ui/StatCard";
import { EmptyState } from "../ui/EmptyState";
import { useLocalStorageState } from "../../hooks/useLocalStorage";
import { useToast } from "../../hooks/useToast";

export function Support() {
  const showToast = useToast();
  const [items, setItems] = useLocalStorageState("funcock-requests", [
    { id: 1, writer: "쑤캥", type: "기능요청", content: "게스트 급수와 성별이 자동대진에 반영되면 좋겠어요", status: "확인중", createdAt: "2026-05-06 18:20" },
    { id: 2, writer: "쇽쇽", type: "버그제보", content: "자동대진 종료 후 대기열 순서 확인 필요", status: "처리완료", createdAt: "2026-05-06 19:10" },
  ]);
  const [form, setForm] = useState({ writer: "", type: "기능요청", content: "" });

  const submit = () => {
    if (!form.writer.trim() || !form.content.trim()) {
      showToast("작성자와 내용을 입력해주세요", "amber");
      return;
    }
    setItems((prev) => [{ id: Date.now(), ...form, status: "접수완료", createdAt: new Date().toLocaleString("ko-KR") }, ...prev]);
    setForm({ writer: "", type: "기능요청", content: "" });
    showToast("문의가 등록되었습니다", "green");
  };

  const updateStatus = (id, status) => {
    setItems((prev) => prev.map((item) => item.id === id ? { ...item, status } : item));
    showToast(`상태가 ${status}로 변경되었습니다`, "blue");
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-4">
        <StatCard icon="📬" label="전체 요청" value={`${items.length}건`} sub="누적" />
        <StatCard icon="⏳" label="확인중" value={`${items.filter((i) => i.status === "확인중" || i.status === "접수완료").length}건`} sub="처리 필요" />
        <StatCard icon="✅" label="처리완료" value={`${items.filter((i) => i.status === "처리완료").length}건`} sub="완료" />
        <StatCard icon="🐞" label="버그제보" value={`${items.filter((i) => i.type === "버그제보").length}건`} sub="오류 확인" />
      </div>

      <Card className="rounded-3xl border-slate-100 shadow-sm">
        <CardContent className="p-6">
          <p className="text-sm font-bold text-sky-700">문의/요청</p>
          <h3 className="mb-4 text-xl font-black">기능 요청 / 버그 제보 등록</h3>
          <div className="grid gap-3 md:grid-cols-4">
            <input value={form.writer} onChange={(e) => setForm((p) => ({ ...p, writer: e.target.value }))} className="rounded-2xl border border-slate-200 p-4 text-sm outline-none" placeholder="작성자" />
            <select value={form.type} onChange={(e) => setForm((p) => ({ ...p, type: e.target.value }))} className="rounded-2xl border border-slate-200 bg-white p-4 text-sm outline-none">
              <option>기능요청</option>
              <option>버그제보</option>
              <option>운영문의</option>
            </select>
            <input value={form.content} onChange={(e) => setForm((p) => ({ ...p, content: e.target.value }))} className="rounded-2xl border border-slate-200 p-4 text-sm outline-none md:col-span-2" placeholder="내용" />
          </div>
          <Button onClick={submit} className="mt-4 rounded-2xl bg-slate-950 text-white">등록하기</Button>
        </CardContent>
      </Card>

      <Card className="rounded-3xl border-slate-100 shadow-sm">
        <CardContent className="p-6">
          <h3 className="mb-4 text-xl font-black">접수 목록</h3>
          {items.length === 0 ? <EmptyState title="등록된 문의가 없습니다" /> : (
            <div className="space-y-3">
              {items.map((item) => (
                <div key={item.id} className="rounded-2xl border border-slate-100 p-4">
                  <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <b>{item.writer}</b>
                        <Badge tone={item.type === "버그제보" ? "red" : item.type === "운영문의" ? "amber" : "blue"}>{item.type}</Badge>
                        <Badge tone={item.status === "처리완료" ? "green" : item.status === "확인중" ? "amber" : "slate"}>{item.status}</Badge>
                        <span className="text-xs text-slate-400">{item.createdAt}</span>
                      </div>
                      <p className="mt-3 text-sm leading-6 text-slate-600">{item.content}</p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <Button onClick={() => updateStatus(item.id, "확인중")} variant="outline" className="rounded-full">확인중</Button>
                      <Button onClick={() => updateStatus(item.id, "처리완료")} variant="outline" className="rounded-full">처리완료</Button>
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
