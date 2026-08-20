import React, { useMemo, useState } from "react";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { useToast } from "../../hooks/useToast";
import { getDayName } from "../../utils/date";

const DEFAULT_MEETING = {
  start: "14:50",
  place: "공릉로 265",
  cost: "없음",
  capacity: 20,
  matchType: "여복",
  memo: "",
};

export function ScheduleView({ events, setEvents, votes }) {
  const showToast = useToast();
  const recentEvent = useMemo(() => getRecentEvent(events), [events]);
  const [form, setForm] = useState(() => getInitialForm(recentEvent));
  const previewTitle = getMeetingTitle(form.date);
  const previewDay = getDayName(form.date);
  const latestSummary = recentEvent ? getEventSummary(recentEvent, votes) : null;

  const updateForm = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const useRecentSettings = () => {
    setForm(getInitialForm(recentEvent));
    showToast(recentEvent ? "최근 정모 설정을 불러왔어요" : "기본 정모 설정을 불러왔어요", "blue");
  };

  const createEvent = () => {
    const capacity = Number(form.capacity);
    if (!form.date || !form.start || !form.place.trim()) {
      showToast("날짜, 시작 시간, 위치를 입력해주세요", "amber");
      return;
    }
    if (!Number.isInteger(capacity) || capacity < 1) {
      showToast("정원은 1명 이상으로 입력해주세요", "amber");
      return;
    }
    if (events.some((event) => event.date === form.date)) {
      showToast("이미 같은 날짜의 정모가 있어요", "amber");
      return;
    }

    const item = {
      id: Date.now(),
      title: previewTitle,
      date: form.date,
      day: previewDay,
      start: form.start,
      end: addHours(form.start, 3),
      place: form.place.trim(),
      cost: form.cost.trim() || "없음",
      capacity,
      matchType: form.matchType,
      memo: form.memo.trim(),
    };

    setEvents((current) => [item, ...current]);
    setForm((current) => ({ ...current, date: getNextSaturday(form.date) }));
    showToast("정모를 만들었어요", "green");
  };

  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <header className="border-b border-baeruri-text pb-5">
        <p className="text-sm font-semibold text-baeruri-pink">정모 운영</p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-baeruri-display text-[27px] min-[768px]:text-[30px]">정모 일정 만들기</h1>
            <p className="mt-2 break-keep text-sm leading-6 text-baeruri-secondary">회원에게 안내할 이번 주 정모 정보만 입력합니다. 코트와 대진 설정은 정모 상세의 게임 탭에서 관리해요.</p>
          </div>
          <Button type="button" variant="outline" onClick={useRecentSettings} className="rounded-2xl border-baeruri-border bg-white">다음 정모 만들기</Button>
        </div>
      </header>

      {latestSummary ? (
        <section aria-labelledby="current-meeting-title" className="border-b border-baeruri-border pb-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-baeruri-pink">최근 등록 정모</p>
              <h2 id="current-meeting-title" className="font-baeruri-display mt-1 text-[21px]">{recentEvent.title || getMeetingTitle(recentEvent.date)}</h2>
            </div>
            <span className="rounded-full bg-baeruri-pink-soft px-3 py-2 text-xs font-semibold text-baeruri-pink">{latestSummary.remaining}자리 남음</span>
          </div>
          <dl className="mt-5 grid grid-cols-3 divide-x divide-baeruri-border text-center">
            <MeetingMetric label="정원" value={`${latestSummary.capacity}명`} />
            <MeetingMetric label="현재 참석" value={`${latestSummary.joined}명`} />
            <MeetingMetric label="잔여" value={`${latestSummary.remaining}자리`} />
          </dl>
        </section>
      ) : (
        <section className="flex items-center gap-4 border-b border-baeruri-border pb-6">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-baeruri-pink-soft text-baeruri-pink"><Icon name="calendar" /></span>
          <div><p className="font-baeruri-display text-xl">다음 토요일 정모를 만들어주세요</p><p className="mt-1 text-sm text-baeruri-secondary">기본 시간과 장소를 미리 채워두었어요.</p></div>
        </section>
      )}

      <div className="grid gap-8 min-[1000px]:grid-cols-[minmax(0,1fr)_minmax(19rem,0.72fr)] min-[1000px]:items-start min-[1000px]:gap-12">
        <section aria-labelledby="meeting-form-title">
          <div className="mb-5"><p className="text-sm font-semibold text-baeruri-pink">새 정모</p><h2 id="meeting-form-title" className="font-baeruri-display mt-1 text-[23px]">운영 정보</h2></div>
          <div className="grid gap-5 min-[640px]:grid-cols-2">
            <Field label="날짜"><input type="date" value={form.date} onChange={(event) => updateForm("date", event.target.value)} className="baeruri-input" /></Field>
            <Field label="시작 시간"><input type="time" value={form.start} onChange={(event) => updateForm("start", event.target.value)} className="baeruri-input" /></Field>
            <Field label="위치" className="min-[640px]:col-span-2"><input value={form.place} onChange={(event) => updateForm("place", event.target.value)} className="baeruri-input" placeholder="공릉로 265" /></Field>
            <Field label="비용"><input value={form.cost} onChange={(event) => updateForm("cost", event.target.value)} className="baeruri-input" placeholder="없음" /></Field>
            <Field label="정원"><div className="relative"><input type="number" min="1" inputMode="numeric" value={form.capacity} onChange={(event) => updateForm("capacity", event.target.value)} className="baeruri-input pr-12" /><span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-sm text-baeruri-secondary">명</span></div></Field>
            <Field label="운영 종목" className="min-[640px]:col-span-2"><select value={form.matchType} onChange={(event) => updateForm("matchType", event.target.value)} className="baeruri-input bg-white"><option value="여복">여복</option><option value="혼복데이">혼복데이</option></select></Field>
            <Field label="메모" optional className="min-[640px]:col-span-2"><textarea value={form.memo} onChange={(event) => updateForm("memo", event.target.value)} rows="4" className="baeruri-input min-h-28 resize-y py-3" placeholder="회원에게 안내할 내용이 있으면 입력해주세요" /></Field>
          </div>
          <Button type="button" onClick={createEvent} className="mt-7 w-full rounded-2xl bg-baeruri-pink text-white min-[640px]:w-auto min-[640px]:px-8">정모 만들기</Button>
        </section>

        <aside aria-labelledby="preview-title" className="rounded-[24px] border border-baeruri-border bg-white p-5 min-[768px]:p-6 min-[1000px]:sticky min-[1000px]:top-8">
          <div className="flex items-center justify-between gap-3 border-b border-baeruri-border pb-4">
            <div><p className="text-xs font-semibold text-baeruri-pink">회원 화면</p><h2 id="preview-title" className="font-baeruri-display mt-1 text-[21px]">정모 미리보기</h2></div>
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-baeruri-pink-soft text-baeruri-pink"><Icon name="calendar" /></span>
          </div>
          <h3 className="font-baeruri-display mt-5 break-keep text-[22px]">{previewTitle || "날짜를 선택해주세요"}</h3>
          <dl className="mt-5 grid grid-cols-[48px_minmax(0,1fr)] gap-y-3 text-sm">
            <dt className="text-baeruri-muted">일시</dt><dd className="font-medium text-baeruri-text">{previewDay ? `(${previewDay}) ` : ""}{form.start || "시간 미정"}</dd>
            <dt className="text-baeruri-muted">위치</dt><dd className="break-keep font-medium text-baeruri-text">{form.place || "위치 미정"}</dd>
            <dt className="text-baeruri-muted">비용</dt><dd className="font-medium text-baeruri-text">{form.cost || "없음"}</dd>
            <dt className="text-baeruri-muted">종목</dt><dd className="font-medium text-baeruri-text">{form.matchType}</dd>
            <dt className="text-baeruri-muted">참석</dt><dd className="font-medium tabular-nums text-baeruri-text">0명 참석중 / {Number(form.capacity) || 0}명</dd>
          </dl>
          {form.memo ? <p className="mt-5 break-keep border-t border-baeruri-border pt-4 text-sm leading-6 text-baeruri-secondary">{form.memo}</p> : null}
        </aside>
      </div>
    </div>
  );
}

function Field({ label, optional = false, className = "", children }) {
  return <label className={`block ${className}`}><span className="mb-2 flex items-center gap-2 text-sm font-semibold text-baeruri-text">{label}{optional ? <small className="font-normal text-baeruri-muted">선택</small> : null}</span>{children}</label>;
}

function MeetingMetric({ label, value }) {
  return <div className="px-3"><strong className="block text-lg font-bold tabular-nums text-baeruri-text">{value}</strong><span className="mt-1 block text-xs text-baeruri-secondary">{label}</span></div>;
}

function getInitialForm(recentEvent) {
  return { date: getNextSaturday(recentEvent?.date), start: recentEvent?.start || DEFAULT_MEETING.start, place: recentEvent?.place || DEFAULT_MEETING.place, cost: recentEvent?.cost || DEFAULT_MEETING.cost, capacity: recentEvent?.capacity || DEFAULT_MEETING.capacity, matchType: recentEvent?.matchType === "혼복데이" ? "혼복데이" : DEFAULT_MEETING.matchType, memo: "" };
}

function getRecentEvent(events) {
  return [...events].sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")))[0] || null;
}

function getEventSummary(event, votes) {
  const joined = Object.values(votes?.[event.id] || {}).filter((value) => value === "참석").length;
  const capacity = Number(event.capacity) || 0;
  return { joined, capacity, remaining: Math.max(capacity - joined, 0) };
}

function getMeetingTitle(dateText) {
  const date = new Date(`${dateText}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getMonth() + 1}월 ${date.getDate()}일 ${getDayName(dateText)}요일 정모`;
}

function getNextSaturday(fromDate) {
  const date = fromDate ? new Date(`${fromDate}T00:00:00`) : new Date();
  date.setHours(0, 0, 0, 0);
  const offset = ((6 - date.getDay() + 7) % 7) || 7;
  date.setDate(date.getDate() + offset);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function addHours(time, hours) {
  const [hour, minute] = String(time).split(":").map(Number);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return "";
  return `${String((hour + hours) % 24).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}
