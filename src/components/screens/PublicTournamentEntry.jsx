import React, { useEffect, useRef, useState } from "react";
import { Button } from "../ui/Button";
import { fetchPublicTournamentEntryInfo, submitTournamentEntry, getTournamentEntryErrorMessage } from "../../services/tournamentEntries";
import { TOURNAMENT_EVENT_OPTIONS } from "../../utils/tournaments";
import { BAERURI_LEVELS } from "../../constants/levels";

const EMPTY_FORM = Object.freeze({ name: "", level: "D", phone: "", note: "" });

export function PublicTournamentEntry({ tournamentId, auth }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [tournament, setTournament] = useState(null);
  const [tournamentState, setTournamentState] = useState("loading");
  const appliedMemberId = useRef("");
  const touchedFields = useRef(new Set());

  const approvedMember = auth.currentMember?.approvalStatus === "approved"
    && auth.currentMember?.supabaseMember?.status === "active"
    ? auth.currentMember
    : null;

  useEffect(() => {
    if (!approvedMember?.id || appliedMemberId.current === approvedMember.id) return;
    appliedMemberId.current = approvedMember.id;
    setForm((current) => ({
      ...current,
      name: touchedFields.current.has("name") ? current.name : approvedMember.name || current.name,
      level: touchedFields.current.has("level") || !BAERURI_LEVELS.includes(approvedMember.level) ? current.level : approvedMember.level,
    }));
  }, [approvedMember]);

  const updateFormField = (field, value) => {
    touchedFields.current.add(field);
    setForm((current) => ({ ...current, [field]: value }));
  };

  useEffect(() => {
    let active = true;
    setTournamentState("loading");
    fetchPublicTournamentEntryInfo(tournamentId)
      .then((data) => {
        if (!active) return;
        setTournament(data);
        setTournamentState(data ? "ready" : "missing");
      })
      .catch(() => {
        if (!active) return;
        setTournament(null);
        setTournamentState("error");
      });
    return () => { active = false; };
  }, [tournamentId]);

  const submit = async (event) => {
    event.preventDefault();
    const name = form.name.trim();
    const phone = form.phone.trim();
    if (!name) return setErrorMessage("이름을 입력해주세요.");
    if (!phone) return setErrorMessage("대회 안내를 받을 연락처를 입력해주세요.");
    setSaving(true);
    setErrorMessage("");
    try {
      await submitTournamentEntry(tournamentId, { ...form, name, phone, note: form.note.trim() });
      setSubmitted(true);
    } catch (error) {
      setErrorMessage(getTournamentEntryErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="min-h-[100dvh] bg-baeruri-background px-4 py-6 text-baeruri-text sm:px-6 sm:py-10">
      <section className="mx-auto w-full max-w-xl">
        <header className="mb-5 flex items-center justify-between gap-4">
          <span className="baeruri-logo-crop h-12 w-32"><img src="/brand/baeruri-logo.png" alt="TEAM BAERURI" width="800" height="800" /></span>
          <span className="rounded-full bg-baeruri-pink-soft px-3 py-1.5 text-xs font-semibold text-baeruri-pink-strong">자체대회</span>
        </header>

        <div className="baeruri-panel overflow-hidden">
          <div className="border-b border-baeruri-border bg-baeruri-pink-soft px-5 py-6 sm:px-7">
            <p className="text-sm font-semibold text-baeruri-pink-strong">TEAM BAERURI</p>
            <h1 className="font-baeruri-display mt-2 break-keep text-[24px] leading-8">자체대회 참가 신청</h1>
            <p className="mt-2 break-keep text-sm leading-6 text-baeruri-secondary">회원가입 없이 개인으로 신청할 수 있어요. 대회 방식과 참가 안내는 아래에서 확인해주세요.</p>
          </div>

          <div className="space-y-5 px-5 py-6 sm:px-7">
            {tournamentState === "loading" ? <PublicInfoState message="대회 정보를 불러오고 있어요." /> : null}
            {tournamentState === "missing" ? <PublicInfoState message="대회 정보를 찾을 수 없습니다." /> : null}
            {tournamentState === "error" ? <PublicInfoState message="대회 정보를 불러오지 못했습니다. 잠시 후 다시 시도해주세요." tone="error" /> : null}
            {tournamentState === "ready" ? <TournamentSummary tournament={tournament} /> : null}
            {tournamentState === "ready" && tournament?.is_entry_open && submitted ? <SuccessState /> : null}
            {tournamentState === "ready" && tournament?.is_entry_open && !submitted && auth.initialLoading ? <PublicInfoState message="회원 정보를 확인하고 있어요." /> : null}
            {tournamentState === "ready" && tournament?.is_entry_open && !submitted && !auth.initialLoading ? <EntryForm form={form} onFieldChange={updateFormField} saving={saving} errorMessage={errorMessage} onSubmit={submit} memberPrefilled={Boolean(approvedMember)} /> : null}
            {tournamentState === "ready" && !tournament?.is_entry_open ? <ClosedState /> : null}
          </div>
        </div>
      </section>
    </main>
  );
}

function TournamentSummary({ tournament }) {
  const eventLabel = TOURNAMENT_EVENT_OPTIONS.find(([value]) => value === tournament.event_type)?.[1] || "종목 미정";
  return (
    <section aria-label="대회 정보">
      <p className="text-xs font-semibold text-baeruri-pink">대회 안내</p>
      <h2 className="font-baeruri-display text-[20px]">{tournament.name}</h2>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        <div><dt className="text-xs text-baeruri-muted">개최일</dt><dd className="mt-1 font-semibold">{formatHeldOn(tournament.held_on)}</dd></div>
        <div><dt className="text-xs text-baeruri-muted">종목</dt><dd className="mt-1 font-semibold">{eventLabel}</dd></div>
        <div className="col-span-2"><dt className="text-xs text-baeruri-muted">운영 방식</dt><dd className="mt-1 font-semibold">{tournament.competition_type === "individual_points" ? "개인 점수전" : "팀 대회"}</dd></div>
        <div className="col-span-2"><dt className="text-xs text-baeruri-muted">신청 상태</dt><dd className={`mt-1 font-semibold ${tournament.is_entry_open ? "text-emerald-700" : "text-baeruri-secondary"}`}>{tournament.is_entry_open ? "참가 신청 접수 중" : "현재 참가 신청을 받고 있지 않습니다."}</dd></div>
      </dl>
      <p className="mt-3 break-keep rounded-xl bg-baeruri-background px-4 py-3 text-sm leading-6 text-baeruri-secondary">{tournament.competition_type === "individual_points" ? "개인 단위로 신청하며, 대회 당일 여러 파트너와 경기한 결과를 개인 점수로 합산합니다." : "개인으로 신청한 뒤 운영진이 파트너를 배정해 팀 대회를 진행합니다."}</p>
      <p className="mt-3 break-keep text-xs leading-5 text-baeruri-muted">최종 신청 가능 여부는 제출할 때 대회 운영 상태를 기준으로 확인합니다.</p>
    </section>
  );
}

function EntryForm({ form, onFieldChange, saving, errorMessage, onSubmit, memberPrefilled = false }) {
  return (
    <form className="border-t border-baeruri-border pt-5" onSubmit={onSubmit}>
      {memberPrefilled ? <p className="mb-4 break-keep rounded-xl bg-baeruri-pink-soft px-4 py-3 text-sm leading-5 text-baeruri-pink-strong">회원 정보로 일부 항목을 자동 입력했어요.</p> : null}
      <div className="space-y-4">
        <Field label="이름" required value={form.name} onChange={(value) => onFieldChange("name", value)} placeholder="실명을 입력해주세요" autoComplete="name" />
        <label className="block text-sm font-semibold text-baeruri-secondary">급수<select className="baeruri-input mt-2" value={form.level} onChange={(event) => onFieldChange("level", event.target.value)}>{BAERURI_LEVELS.map((level) => <option key={level}>{level}</option>)}</select></label>
        <Field label="연락처" required value={form.phone} onChange={(value) => onFieldChange("phone", value)} placeholder="010-0000-0000" inputMode="tel" autoComplete="tel" />
        <label className="block text-sm font-semibold text-baeruri-secondary">비고 <span className="font-normal text-baeruri-muted">선택</span><textarea className="baeruri-input mt-2 min-h-24 resize-y" value={form.note} onChange={(event) => onFieldChange("note", event.target.value)} placeholder="운영진에게 전달할 내용을 입력해주세요" /></label>
      </div>
      {errorMessage ? <p className="mt-4 rounded-xl bg-baeruri-pink-soft px-4 py-3 text-sm text-baeruri-pink-strong" role="alert">{errorMessage}</p> : null}
      <Button type="submit" className="mt-5 w-full" disabled={saving}>{saving ? "신청 중..." : "참가 신청하기"}</Button>
    </form>
  );
}

function Field({ label, required = false, value, onChange, ...props }) {
  return <label className="block text-sm font-semibold text-baeruri-secondary">{label}{required ? <span className="ml-1 text-baeruri-pink-strong">필수</span> : null}<input className="baeruri-input mt-2" required={required} value={value} onChange={(event) => onChange(event.target.value)} {...props} /></label>;
}

function SuccessState() {
  return <section className="border-t border-baeruri-border py-8 text-center" aria-live="polite"><div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-baeruri-mint text-xl font-bold text-emerald-700">✓</div><h2 className="font-baeruri-display mt-4 text-[22px]">참가 신청이 완료되었습니다.</h2><p className="mt-3 break-keep text-sm leading-6 text-baeruri-secondary">파트너 배정과 대회 관련 안내는 운영진 안내를 확인해주세요.</p></section>;
}

function PublicInfoState({ message, tone = "neutral" }) {
  return <p className={`rounded-2xl px-4 py-5 text-center text-sm leading-6 ${tone === "error" ? "bg-baeruri-pink-soft text-baeruri-pink-strong" : "bg-baeruri-background text-baeruri-secondary"}`} role={tone === "error" ? "alert" : "status"}>{message}</p>;
}

function ClosedState() {
  return <section className="border-t border-baeruri-border py-7 text-center"><h2 className="font-baeruri-display text-[20px]">신청 접수가 마감되었어요.</h2><p className="mt-2 break-keep text-sm leading-6 text-baeruri-secondary">현재 참가 신청을 받고 있지 않습니다.</p></section>;
}

function formatHeldOn(value) {
  if (!value) return "운영진 안내 예정";
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return value;
  return `${year}. ${month}. ${day}.`;
}
