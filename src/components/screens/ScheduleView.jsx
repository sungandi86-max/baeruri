import React, { useMemo, useState } from "react";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { useToast } from "../../hooks/useToast";
import { getDayName } from "../../utils/date";

const DEFAULT_MEETING = { start: "14:50", end: "17:50", place: "공릉로 265", cost: "없음", capacity: 20, courtCount: 3, matchType: "여복", memo: "" };

export function ScheduleView({ events, votes, source = "legacy", loading = false, saving = false, errorMessage = "", mutationErrorMessage = "", onRefresh = null, onCreateEvent, onUpdateEvent, onDeleteEvent }) {
  const showToast = useToast();
  const sortedEvents = useMemo(() => sortEvents(events), [events]);
  const recentEvent = sortedEvents[0] || null;
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(() => getInitialForm(recentEvent));
  const previewTitle = getMeetingTitle(form.date);
  const previewDay = getDayName(form.date);

  const updateForm = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const resetForm = (baseEvent = recentEvent) => { setEditingId(null); setForm(getInitialForm(baseEvent)); };

  const useRecentSettings = () => {
    resetForm(recentEvent);
    showToast(recentEvent ? "최근 정모 설정을 불러왔어요" : "기본 정모 설정을 불러왔어요", "blue");
  };

  const writeDisabled = loading || saving || source === "fallback";

  const submitEvent = async () => {
    const capacity = Number(form.capacity);
    const courtCount = Number(form.courtCount);
    if (!form.date || !form.start || !form.end || !form.place.trim()) return showToast("날짜, 시간, 위치를 입력해주세요", "amber");
    if (form.end <= form.start) return showToast("종료 시간은 시작 시간보다 늦어야 해요", "amber");
    if (!Number.isInteger(capacity) || capacity < 1) return showToast("정원은 1명 이상으로 입력해주세요", "amber");
    if (!Number.isInteger(courtCount) || courtCount < 1 || courtCount > 6) return showToast("코트 수는 1~6개로 입력해주세요", "amber");
    if (events.some((event) => event.date === form.date && String(event.id) !== String(editingId))) return showToast("이미 같은 날짜의 정모가 있어요", "amber");

    const schedule = { title: previewTitle, date: form.date, day: previewDay, start: form.start, end: form.end, place: form.place.trim(), cost: form.cost.trim() || "없음", capacity, courtCount, matchType: form.matchType, memo: form.memo.trim() };
    try {
      if (editingId !== null) {
        await onUpdateEvent(editingId, schedule);
        setEditingId(null);
        setForm((current) => ({ ...current, date: getNextSaturday(form.date), memo: "" }));
        showToast("정모 일정을 수정했어요", "green");
        return;
      }
      await onCreateEvent(schedule);
      setForm((current) => ({ ...current, date: getNextSaturday(form.date), memo: "" }));
      showToast("정모를 만들었어요", "green");
    } catch {
      showToast("정모 일정을 저장하지 못했어요", "amber");
    }
  };

  const editEvent = (event) => {
    setEditingId(event.id);
    setForm(getFormFromEvent(event));
    window.requestAnimationFrame(() => document.getElementById("meeting-form-title")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const deleteEvent = async (event) => {
    const title = event.title || getMeetingTitle(event.date) || "이 정모";
    if (!window.confirm(`${title} 일정을 삭제할까요?\n신청·출석·경기·결제 기록은 보존됩니다.`)) return;
    try {
      await onDeleteEvent(event.id);
      if (String(editingId) === String(event.id)) resetForm(null);
      showToast("정모 일정을 삭제했어요", "amber");
    } catch {
      showToast("정모 일정을 삭제하지 못했어요", "amber");
    }
  };

  const cloneToNextSaturday = async (event) => {
    const nextDate = getNextSaturday(event.date);
    if (events.some((item) => item.date === nextDate)) return showToast("다음 토요일에 이미 정모가 있어요", "amber");
    const clone = { ...event, title: getMeetingTitle(nextDate), date: nextDate, day: getDayName(nextDate), memo: "" };
    try {
      const created = await onCreateEvent(clone);
      setEditingId(null);
      setForm(getFormFromEvent(created || clone, getNextSaturday(nextDate)));
      showToast("다음 토요일 정모로 복제했어요", "green");
    } catch {
      showToast("다음 토요일 정모를 복제하지 못했어요", "amber");
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <header className="border-b border-baeruri-text pb-5">
        <p className="text-sm font-semibold text-baeruri-pink">정모 운영</p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-4">
          <div><h1 className="font-baeruri-display text-[27px] min-[768px]:text-[30px]">정모 일정 관리</h1><p className="mt-2 break-keep text-sm leading-6 text-baeruri-secondary">정모를 만들고 현재 신청 인원을 확인하거나, 기존 일정을 수정·복제할 수 있어요.</p></div>
          <Button type="button" variant="outline" onClick={useRecentSettings} className="rounded-2xl border-baeruri-border bg-white">다음 정모 준비</Button>
        </div>
      </header>

      {loading ? <p className="rounded-2xl bg-baeruri-sky px-4 py-3 text-sm text-sky-800" role="status">Supabase 정모 일정을 불러오고 있어요.</p> : null}
      {errorMessage ? <div className="flex flex-col gap-3 rounded-2xl bg-baeruri-yellow px-4 py-3 text-sm text-amber-800 sm:flex-row sm:items-center sm:justify-between" role="alert"><span>{errorMessage}</span>{onRefresh ? <Button type="button" variant="outline" onClick={() => { void onRefresh().catch(() => {}); }} disabled={loading}>다시 불러오기</Button> : null}</div> : null}
      {mutationErrorMessage ? <p className="rounded-2xl bg-baeruri-yellow px-4 py-3 text-sm text-amber-800" role="alert">{mutationErrorMessage}</p> : null}
      {source === "supabase" && !errorMessage ? <p className="text-xs leading-5 text-baeruri-muted">Supabase 정모 일정 기준이며, 다른 기기에서는 새로고침하거나 앱으로 돌아오면 최신 일정이 표시됩니다.</p> : null}

      <section aria-labelledby="meeting-list-title">
        <div className="flex items-end justify-between gap-4"><div><p className="text-sm font-semibold text-baeruri-pink">등록 일정</p><h2 id="meeting-list-title" className="font-baeruri-display mt-1 text-[23px]">정모 목록</h2></div><span className="text-sm font-medium tabular-nums text-baeruri-secondary">총 {sortedEvents.length}회</span></div>
        {sortedEvents.length === 0 ? <EmptyMeeting /> : <div className="mt-5 grid gap-4 min-[900px]:grid-cols-2">{sortedEvents.map((event) => <MeetingCard key={event.id} event={event} votes={votes} editing={String(editingId) === String(event.id)} disabled={writeDisabled} onEdit={() => editEvent(event)} onDelete={() => { void deleteEvent(event); }} onClone={() => { void cloneToNextSaturday(event); }} />)}</div>}
      </section>

      <div className="grid gap-8 border-t border-baeruri-border pt-8 min-[1000px]:grid-cols-[minmax(0,1fr)_minmax(19rem,0.72fr)] min-[1000px]:items-start min-[1000px]:gap-12">
        <section aria-labelledby="meeting-form-title">
          <div className="mb-5"><p className="text-sm font-semibold text-baeruri-pink">{editingId === null ? "새 정모" : "일정 수정"}</p><h2 id="meeting-form-title" className="font-baeruri-display mt-1 scroll-mt-6 text-[23px]">{editingId === null ? "운영 정보" : "정모 정보 수정"}</h2></div>
          <div className="grid gap-5 min-[640px]:grid-cols-2">
            <div className="grid gap-5 min-[640px]:col-span-2 min-[640px]:grid-cols-3"><Field label="날짜"><input type="date" value={form.date} onChange={(event) => updateForm("date", event.target.value)} className="baeruri-input" /></Field><Field label="시작 시간"><input type="time" value={form.start} onChange={(event) => updateForm("start", event.target.value)} className="baeruri-input" /></Field><Field label="종료 시간"><input type="time" value={form.end} onChange={(event) => updateForm("end", event.target.value)} className="baeruri-input" /></Field></div>
            <Field label="위치" className="min-[640px]:col-span-2"><input value={form.place} onChange={(event) => updateForm("place", event.target.value)} className="baeruri-input" placeholder="공릉로 265" /></Field>
            <Field label="비용"><input value={form.cost} onChange={(event) => updateForm("cost", event.target.value)} disabled={source !== "legacy"} className="baeruri-input disabled:bg-baeruri-background disabled:text-baeruri-muted" placeholder="없음" /></Field>
            <Field label="정원"><div className="relative"><input type="number" min="1" inputMode="numeric" value={form.capacity} onChange={(event) => updateForm("capacity", event.target.value)} className="baeruri-input pr-12" /><span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-sm text-baeruri-secondary">명</span></div></Field>
            <Field label="코트 수"><div className="relative"><input type="number" min="1" max="6" inputMode="numeric" value={form.courtCount} onChange={(event) => updateForm("courtCount", event.target.value)} className="baeruri-input pr-12" /><span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-sm text-baeruri-secondary">개</span></div></Field>
            <Field label="운영 종목"><select value={form.matchType} onChange={(event) => updateForm("matchType", event.target.value)} disabled={source !== "legacy"} className="baeruri-input bg-white disabled:bg-baeruri-background disabled:text-baeruri-muted"><option value="여복">여복</option><option value="혼복데이">혼복데이</option></select>{source === "supabase" ? <small className="mt-2 block break-keep text-xs leading-5 text-baeruri-muted">운영 종목은 현재 기본값으로 표시합니다.</small> : null}</Field>
            <Field label="메모" optional className="min-[640px]:col-span-2"><textarea value={form.memo} onChange={(event) => updateForm("memo", event.target.value)} rows="4" className="baeruri-input min-h-28 resize-y py-3" placeholder="회원에게 안내할 내용이 있으면 입력해주세요" /></Field>
          </div>
          <div className="mt-7 flex flex-col gap-3 min-[480px]:flex-row"><Button type="button" onClick={() => { void submitEvent(); }} disabled={writeDisabled} className="w-full rounded-2xl bg-baeruri-pink text-white min-[480px]:w-auto min-[480px]:px-8">{saving ? "저장 중" : editingId === null ? "정모 만들기" : "수정 저장"}</Button>{editingId !== null ? <Button type="button" variant="outline" onClick={() => resetForm()} disabled={saving} className="w-full rounded-2xl min-[480px]:w-auto">수정 취소</Button> : null}</div>
        </section>

        <MeetingPreview form={form} title={previewTitle} day={previewDay} />
      </div>
    </div>
  );
}

function EmptyMeeting() {
  return <div className="mt-5 flex items-center gap-4 rounded-[24px] border border-baeruri-border bg-white p-5 sm:p-6"><span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-baeruri-pink-soft text-baeruri-pink"><Icon name="calendar" /></span><div><p className="font-baeruri-display text-xl">다음 토요일 정모를 만들어주세요</p><p className="mt-1 break-keep text-sm text-baeruri-secondary">기본 시간과 장소를 미리 채워두었어요.</p></div></div>;
}

function MeetingCard({ event, votes, editing, disabled, onEdit, onDelete, onClone }) {
  const summary = getEventSummary(event, votes);
  return (
    <article className={`rounded-[24px] border bg-white p-5 sm:p-6 ${editing ? "border-baeruri-pink ring-2 ring-baeruri-pink-soft" : "border-baeruri-border"}`}>
      <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-xs font-semibold text-baeruri-pink">{event.date || "날짜 미정"}{event.day ? ` (${event.day})` : ""}</p><h3 className="font-baeruri-display mt-1 break-keep text-[20px]">{event.title || getMeetingTitle(event.date) || "TEAM BAERURI 정모"}</h3></div><span className="shrink-0 rounded-full bg-baeruri-pink-soft px-3 py-2 text-xs font-semibold tabular-nums text-baeruri-pink">{summary.applications}명 신청</span></div>
      <dl className="mt-4 grid grid-cols-[44px_minmax(0,1fr)] gap-y-2 text-sm"><dt className="text-baeruri-muted">시간</dt><dd className="font-medium text-baeruri-text">{event.start || "미정"}{event.end ? `~${event.end}` : ""}</dd><dt className="text-baeruri-muted">위치</dt><dd className="break-keep font-medium text-baeruri-text">{event.place || "미정"}</dd><dt className="text-baeruri-muted">현황</dt><dd className="font-medium tabular-nums text-baeruri-text">{summary.joined}명 확정{summary.waiting ? ` · ${summary.waiting}명 대기` : ""}{summary.capacity ? ` / ${summary.capacity}명 · ${summary.remaining}자리 남음` : " / 정원 미정"}</dd></dl>
      <div className="mt-5 grid grid-cols-3 gap-2 border-t border-baeruri-border pt-4"><CardAction onClick={onEdit} disabled={disabled}>수정</CardAction><CardAction onClick={onClone} disabled={disabled}>다음 토요일</CardAction><CardAction onClick={onDelete} disabled={disabled} destructive>삭제</CardAction></div>
    </article>
  );
}

function CardAction({ children, onClick, disabled = false, destructive = false }) {
  return <button type="button" onClick={onClick} disabled={disabled} className={`min-h-12 whitespace-nowrap rounded-2xl border px-1 text-[13px] font-semibold disabled:cursor-not-allowed disabled:opacity-40 min-[430px]:px-2 min-[430px]:text-sm focus-visible:outline-none focus-visible:ring-2 ${destructive ? "border-rose-100 bg-rose-50 text-rose-700 focus-visible:ring-rose-500" : "border-baeruri-border bg-white text-baeruri-secondary hover:bg-baeruri-background focus-visible:ring-baeruri-pink"}`}>{children}</button>;
}

function MeetingPreview({ form, title, day }) {
  return <aside aria-labelledby="preview-title" className="rounded-[24px] border border-baeruri-border bg-white p-5 min-[768px]:p-6 min-[1000px]:sticky min-[1000px]:top-8"><div className="flex items-center justify-between gap-3 border-b border-baeruri-border pb-4"><div><p className="text-xs font-semibold text-baeruri-pink">회원 화면</p><h2 id="preview-title" className="font-baeruri-display mt-1 text-[21px]">정모 미리보기</h2></div><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-baeruri-pink-soft text-baeruri-pink"><Icon name="calendar" /></span></div><h3 className="font-baeruri-display mt-5 break-keep text-[22px]">{title || "날짜를 선택해주세요"}</h3><dl className="mt-5 grid grid-cols-[48px_minmax(0,1fr)] gap-y-3 text-sm"><dt className="text-baeruri-muted">일시</dt><dd className="font-medium text-baeruri-text">{day ? `(${day}) ` : ""}{form.start || "시간 미정"}~{form.end || "시간 미정"}</dd><dt className="text-baeruri-muted">위치</dt><dd className="break-keep font-medium text-baeruri-text">{form.place || "위치 미정"}</dd><dt className="text-baeruri-muted">비용</dt><dd className="font-medium text-baeruri-text">{form.cost || "없음"}</dd><dt className="text-baeruri-muted">종목</dt><dd className="font-medium text-baeruri-text">{form.matchType}</dd><dt className="text-baeruri-muted">정원</dt><dd className="font-medium tabular-nums text-baeruri-text">{Number(form.capacity) || 0}명</dd><dt className="text-baeruri-muted">코트</dt><dd className="font-medium tabular-nums text-baeruri-text">{Number(form.courtCount) || 0}개</dd></dl>{form.memo ? <p className="mt-5 break-keep border-t border-baeruri-border pt-4 text-sm leading-6 text-baeruri-secondary">{form.memo}</p> : null}</aside>;
}

function Field({ label, optional = false, className = "", children }) {
  return <label className={`block ${className}`}><span className="mb-2 flex items-center gap-2 text-sm font-semibold text-baeruri-text">{label}{optional ? <small className="font-normal text-baeruri-muted">선택</small> : null}</span>{children}</label>;
}

function getInitialForm(recentEvent) { return getFormFromEvent(recentEvent, getNextSaturday(recentEvent?.date)); }

function getFormFromEvent(event, date = event?.date || getNextSaturday()) {
  return { date, start: event?.start || DEFAULT_MEETING.start, end: event?.end || addHours(event?.start || DEFAULT_MEETING.start, 3), place: event?.place || DEFAULT_MEETING.place, cost: event?.cost || DEFAULT_MEETING.cost, capacity: event?.capacity || DEFAULT_MEETING.capacity, courtCount: event?.courtCount || DEFAULT_MEETING.courtCount, matchType: event?.matchType === "혼복데이" || event?.matchType === "혼복" ? "혼복데이" : DEFAULT_MEETING.matchType, memo: date === event?.date ? event?.memo || "" : "" };
}

function sortEvents(events = []) { return [...events].sort((a, b) => String(b.date || "").localeCompare(String(a.date || ""))); }

function getEventSummary(event, votes) {
  const eventVotes = Object.values(votes?.[event.id] || {});
  const joined = eventVotes.filter((value) => value === "참석").length;
  const waiting = eventVotes.filter((value) => value === "대기신청").length;
  const capacity = Number(event.capacity) || 0;
  const applied = eventVotes.filter((value) => value === "신청").length;
  return { joined, waiting, applications: joined + waiting + applied, capacity, remaining: Math.max(capacity - joined, 0) };
}

function getMeetingTitle(dateText) {
  const date = new Date(`${dateText}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getMonth() + 1}월 ${date.getDate()}일 ${getDayName(dateText)}요일 정모`;
}

function getNextSaturday(fromDate) {
  const date = fromDate ? new Date(`${fromDate}T00:00:00`) : new Date();
  if (Number.isNaN(date.getTime())) return getNextSaturday();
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
