import React, { useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { emitFieldOperationsRefresh, subscribeFieldOperationsRefresh } from "../../src/utils/fieldOperationsRefresh";
import "../../src/index.css";

const params = new URLSearchParams(window.location.search);
const backend = params.get("backend");
const operator = params.get("operator") || "B";

function Harness() {
  const [meetingId, setMeetingId] = useState("meeting-a");
  const [state, setState] = useState(null);
  const load = useCallback(async () => {
    const response = await fetch(`${backend}/state?meetingId=${meetingId}`);
    setState(await response.json());
  }, [meetingId]);

  useEffect(() => {
    void load();
    const stop = subscribeFieldOperationsRefresh({ meetingId, sources: ["matches", "queue", "participation"], onRefresh: load });
    const events = new EventSource(`${backend}/events`);
    events.onopen = () => { void load(); };
    events.onmessage = ({ data }) => emitFieldOperationsRefresh(JSON.parse(data));
    return () => { stop(); events.close(); };
  }, [load, meetingId]);

  const mutate = async (operation) => {
    await fetch(`${backend}/mutate`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ meetingId, operation }) });
  };

  return <main className="mx-auto min-h-dvh max-w-xl bg-baeruri-background p-4 text-baeruri-text">
    <p className="text-xs font-semibold text-baeruri-pink">격리 합성 환경 · 운영진 {operator}</p>
    <h1 className="font-baeruri-display mt-1 text-[22px]">현장 운영 자동 갱신</h1>
    <label className="mt-4 block text-sm font-semibold">정모
      <select aria-label="정모" className="ml-2 min-h-12 rounded-xl border bg-white px-3" value={meetingId} onChange={(event) => setMeetingId(event.target.value)}>
        <option value="meeting-a">정모 A</option><option value="meeting-b">정모 B</option>
      </select>
    </label>
    {!state ? <p className="mt-6">불러오는 중</p> : <div className="mt-6 grid gap-3">
      <section className="rounded-2xl border bg-white p-4"><h2 className="font-semibold">1코트</h2><p data-testid="court-status" className="mt-2">{state.court}</p></section>
      <section className="rounded-2xl border bg-white p-4"><h2 className="font-semibold">대기열</h2><p data-testid="queue-count" className="mt-2">{state.queue}명</p></section>
      <section className="rounded-2xl border bg-white p-4"><h2 className="font-semibold">자유대진 예정</h2><p data-testid="plan-count" className="mt-2">{state.plans}경기</p></section>
      <section className="rounded-2xl border bg-white p-4"><h2 className="font-semibold">현장 출석</h2><p data-testid="attendance-count" className="mt-2">{state.attendance}명</p></section>
    </div>}
    {operator === "A" ? <div className="mt-5 grid gap-2">
      <button className="min-h-12 rounded-xl bg-baeruri-pink px-4 font-semibold text-white" onClick={() => mutate("finish")}>1코트 경기 종료</button>
      <button className="min-h-12 rounded-xl border bg-white px-4 font-semibold" onClick={() => mutate("start-plan")}>자유대진 시작</button>
      <button className="min-h-12 rounded-xl border bg-white px-4 font-semibold" onClick={() => mutate("attendance")}>출석 변경</button>
    </div> : null}
  </main>;
}

createRoot(document.getElementById("root")).render(<Harness />);
