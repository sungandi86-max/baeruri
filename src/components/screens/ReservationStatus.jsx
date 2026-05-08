import React, { useState } from "react";
import { Card, CardContent } from "../ui/Card";
import { Button } from "../ui/Button";
import { Badge } from "../ui/Badge";
import { StatCard } from "../ui/StatCard";
import { useLocalStorageState } from "../../hooks/useLocalStorage";
import { useToast } from "../../hooks/useToast";

export function ReservationStatus({ onCreateEvent }) {
  const showToast = useToast();
  const [rows, setRows] = useLocalStorageState("funcock-reservations", [
    { id: 1, date: "5/13(수)", weekday: "수", direct: "쇽쇽", c1: "FUN&COCK", c2: "-", c3: "-", lesson: false, created: true },
    { id: 2, date: "5/15(금)", weekday: "금", direct: "FUN&COCK", c1: "스매싱", c2: "-", c3: "-", lesson: false, created: false },
  ]);
  const COURT_OPTIONS = ["-", "직코", "1코트", "2코트", "3코트", "4코트"];
  const [form, setForm] = useState({ date: "", direct: "-", c1: "-", c2: "-", c3: "-" });
  const [dateRaw, setDateRaw] = useState("");

  const handleDateChange = (e) => {
    const iso = e.target.value;
    setDateRaw(iso);
    if (!iso) { setForm((p) => ({ ...p, date: "" })); return; }
    const [, month, day] = iso.split("-");
    const dayName = ["일", "월", "화", "수", "목", "금", "토"][new Date(`${iso}T00:00:00`).getDay()];
    setForm((p) => ({ ...p, date: `${Number(month)}/${Number(day)}(${dayName})` }));
  };

  const createVote = (row) => {
    const created = onCreateEvent(row);
    if (created === false) return;
    setRows((prev) => prev.map((item) => item.id === row.id ? { ...item, created: true } : item));
  };

  const addRow = () => {
    if (!form.date.trim()) {
      showToast("날짜를 입력해주세요", "amber");
      return;
    }
    setRows((prev) => [{ id: Date.now(), ...form, weekday: "", lesson: false, created: false }, ...prev]);
    setForm({ date: "", direct: "-", c1: "-", c2: "-", c3: "-" });
    setDateRaw("");
    showToast("예약현황이 추가되었습니다", "green");
  };

  const removeRow = (id) => {
    setRows((prev) => prev.filter((row) => row.id !== id));
    showToast("예약현황을 삭제했습니다", "amber");
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-4">
        <StatCard icon="📅" label="예약 일정" value={`${rows.length}건`} sub="등록 기준" />
        <StatCard icon="🏸" label="직코 예약" value={`${rows.filter((r) => r.direct && r.direct !== "-").length}건`} sub="대표 코트" />
        <StatCard icon="🗳️" label="투표 생성" value={`${rows.filter((r) => r.created).length}건`} sub="완료" />
        <StatCard icon="⏳" label="생성 대기" value={`${rows.filter((r) => !r.created).length}건`} sub="미생성" />
      </div>

      <Card className="rounded-3xl border-slate-100 shadow-sm">
        <CardContent className="p-6">
          <p className="text-sm font-bold text-sky-700">예약현황</p>
          <h3 className="mb-4 text-xl font-black">예약 추가</h3>
          <div className="grid gap-3 md:grid-cols-6">
            <input type="date" value={dateRaw} onChange={handleDateChange} className="rounded-2xl border border-slate-200 p-4 text-sm outline-none" />
            <select value={form.direct} onChange={(e) => setForm((p) => ({ ...p, direct: e.target.value }))} className="rounded-2xl border border-slate-200 bg-white p-4 text-sm outline-none">{COURT_OPTIONS.map((o) => <option key={o} value={o}>{o === "-" ? "직코 없음" : o}</option>)}</select>
            <select value={form.c1} onChange={(e) => setForm((p) => ({ ...p, c1: e.target.value }))} className="rounded-2xl border border-slate-200 bg-white p-4 text-sm outline-none">{COURT_OPTIONS.map((o) => <option key={o} value={o}>{o === "-" ? "1코트 없음" : o}</option>)}</select>
            <select value={form.c2} onChange={(e) => setForm((p) => ({ ...p, c2: e.target.value }))} className="rounded-2xl border border-slate-200 bg-white p-4 text-sm outline-none">{COURT_OPTIONS.map((o) => <option key={o} value={o}>{o === "-" ? "2코트 없음" : o}</option>)}</select>
            <select value={form.c3} onChange={(e) => setForm((p) => ({ ...p, c3: e.target.value }))} className="rounded-2xl border border-slate-200 bg-white p-4 text-sm outline-none">{COURT_OPTIONS.map((o) => <option key={o} value={o}>{o === "-" ? "3코트 없음" : o}</option>)}</select>
            <Button onClick={addRow} className="rounded-2xl bg-slate-950 text-white">추가</Button>
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-3xl border-slate-100 shadow-sm">
        <CardContent className="p-6">
          <div className="flex items-center justify-between">
            <div><p className="text-sm font-bold text-sky-700">예약현황</p><h3 className="text-xl font-black">코트 예약 관리</h3></div>
            <Badge tone="blue">중랑물재생센터</Badge>
          </div>

          <div className="mt-6 overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-slate-400">
                  <th className="px-4 py-3">날짜</th><th className="px-4 py-3">직코</th><th className="px-4 py-3">1코트</th><th className="px-4 py-3">2코트</th><th className="px-4 py-3">3코트</th><th className="px-4 py-3">상태</th><th className="px-4 py-3">관리</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b border-slate-50">
                    <td className="px-4 py-4 font-bold">{row.date}</td><td className="px-4 py-4">{row.direct || "-"}</td><td className="px-4 py-4">{row.c1 || "-"}</td><td className="px-4 py-4">{row.c2 || "-"}</td><td className="px-4 py-4">{row.c3 || "-"}</td>
                    <td className="px-4 py-4"><Badge tone={row.created ? "green" : "amber"}>{row.created ? "생성완료" : "생성대기"}</Badge></td>
                    <td className="px-4 py-4"><div className="flex gap-2"><Button onClick={() => createVote(row)} disabled={row.created} className="rounded-full bg-slate-950 text-white disabled:opacity-40">참석투표 생성</Button><Button onClick={() => removeRow(row.id)} variant="outline" className="rounded-full">삭제</Button></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
