import React, { useState } from "react";
import { Card, CardContent } from "../ui/Card";
import { Button } from "../ui/Button";
import { StatCard } from "../ui/StatCard";
import { useToast } from "../../hooks/useToast";
import { getDayName, getTitleByDate, calcCapacity } from "../../utils/date";

export function ScheduleView({ events, setEvents }) {
  const showToast = useToast();
  const [form, setForm] = useState({
    date: "2026-05-15",
    place: "중랑물재생센터 실내배드민턴장",
    courtCount: 3,
    start: "19:00",
    end: "21:00",
    mode: "자동대진",
    lesson: false,
    pollEnd: "당일 18:00",
  });

  const day = getDayName(form.date);
  const capacity = calcCapacity(Number(form.courtCount), form.lesson);
  const title = getTitleByDate(form.date);
  const racketPoll = ["월", "수", "금"].includes(day);

  const createEvent = () => {
    if (!form.date || !form.place || !form.start || !form.end) {
      showToast("날짜, 장소, 시간을 입력해주세요", "amber");
      return;
    }
    if (events.some((event) => event.date === form.date)) {
      showToast("이미 같은 날짜 일정이 있습니다", "amber");
      return;
    }
    const item = {
      id: Date.now(),
      title,
      date: form.date,
      day,
      place: form.place,
      courtCount: Number(form.courtCount),
      start: form.start,
      end: form.end,
      capacity,
      mode: form.mode,
      lesson: form.lesson,
      racketPoll,
      pollEnd: form.pollEnd,
    };
    setEvents((prev) => [item, ...prev]);
    showToast("참석투표 일정이 생성되었습니다", "green");
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-4">
        <StatCard icon="📅" label="등록 일정" value={`${events.length}개`} sub="전체" />
        <StatCard icon="🏸" label="예상 정원" value={`${capacity}명`} sub={`${form.courtCount}코트 기준`} />
        <StatCard icon="🎯" label="운영 방식" value={form.mode} sub="선택값" />
        <StatCard icon="🗳️" label="라켓 조사" value={racketPoll ? "포함" : "없음"} sub="월/수/금 자동" />
      </div>

      <Card className="rounded-3xl border-slate-100 shadow-sm">
        <CardContent className="p-6">
          <p className="text-sm font-bold text-sky-700">일정등록</p>
          <h3 className="mb-4 text-xl font-black">참석투표 일정 생성</h3>

          <div className="grid gap-3 md:grid-cols-3">
            <input type="date" value={form.date} onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))} className="rounded-2xl border border-slate-200 p-4 text-sm outline-none" />
            <input value={form.place} onChange={(e) => setForm((p) => ({ ...p, place: e.target.value }))} className="rounded-2xl border border-slate-200 p-4 text-sm outline-none md:col-span-2" placeholder="장소" />
            <input type="number" min="1" max="4" value={form.courtCount} onChange={(e) => setForm((p) => ({ ...p, courtCount: e.target.value }))} className="rounded-2xl border border-slate-200 p-4 text-sm outline-none" placeholder="코트 수" />
            <input type="time" value={form.start} onChange={(e) => setForm((p) => ({ ...p, start: e.target.value }))} className="rounded-2xl border border-slate-200 p-4 text-sm outline-none" />
            <input type="time" value={form.end} onChange={(e) => setForm((p) => ({ ...p, end: e.target.value }))} className="rounded-2xl border border-slate-200 p-4 text-sm outline-none" />
            <select value={form.mode} onChange={(e) => setForm((p) => ({ ...p, mode: e.target.value }))} className="rounded-2xl border border-slate-200 bg-white p-4 text-sm outline-none">
              <option>자동대진</option>
              <option>자율대진</option>
              <option>레슨병행</option>
            </select>
            <input value={form.pollEnd} onChange={(e) => setForm((p) => ({ ...p, pollEnd: e.target.value }))} className="rounded-2xl border border-slate-200 p-4 text-sm outline-none" placeholder="투표 마감" />
            <label className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-4 text-sm font-bold text-slate-700">
              <input type="checkbox" checked={form.lesson} onChange={(e) => setForm((p) => ({ ...p, lesson: e.target.checked }))} />
              레슨 코트 제외
            </label>
          </div>

          <div className="mt-5 rounded-2xl bg-slate-50 p-5 text-sm leading-7 text-slate-600">
            <b className="text-slate-950">미리보기</b><br />
            {title} · {day}요일 · {form.start}~{form.end} · {form.courtCount}코트 · 정원 {capacity}명 · {racketPoll ? "라켓 조사 포함" : "라켓 조사 없음"}
          </div>

          <Button onClick={createEvent} className="mt-4 rounded-2xl bg-slate-950 text-white">일정 생성</Button>
        </CardContent>
      </Card>
    </div>
  );
}
