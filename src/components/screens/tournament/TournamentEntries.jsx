import React, { useMemo, useState } from "react";
import { Button } from "../../ui/Button";
import { EmptyState } from "../../ui/EmptyState";
import { useToast } from "../../../hooks/useToast";
import { buildTournamentApplicationUrl } from "../../../services/tournamentEntries";
import { TournamentPairDialog } from "./TournamentPairDialog";

const FILTERS = Object.freeze([["all", "전체"], ["pending", "대기"], ["paired", "팀 배정 완료"], ["rejected", "거절"], ["cancelled", "취소"]]);
const STATUS_LABELS = Object.freeze({ pending: "대기", paired: "팀 배정 완료", rejected: "거절", cancelled: "취소" });

export function TournamentEntries({ tournament, entries, teams, loading, saving, errorMessage, canMutate, pairingEnabled = true, onPair, onUnpair, onSetStatus }) {
  const showToast = useToast();
  const [filter, setFilter] = useState("all");
  const [selectedIds, setSelectedIds] = useState([]);
  const [pairing, setPairing] = useState(false);
  const teamMap = useMemo(() => new Map(teams.map((team) => [team.id, team])), [teams]);
  const filteredEntries = filter === "all" ? entries : entries.filter((entry) => entry.status === filter);
  const selectedEntries = selectedIds.map((id) => entries.find((entry) => entry.id === id)).filter(Boolean);

  const toggle = (entryId) => {
    setSelectedIds((current) => {
      if (current.includes(entryId)) return current.filter((id) => id !== entryId);
      if (current.length >= 2) {
        showToast("참가자는 두 명까지 선택할 수 있어요.", "amber");
        return current;
      }
      return [...current, entryId];
    });
  };

  const copyApplicationLink = async () => {
    try {
      await navigator.clipboard.writeText(buildTournamentApplicationUrl(tournament));
      showToast("참가 신청 링크를 복사했어요.", "green");
    } catch {
      showToast("참가 신청 링크를 복사하지 못했어요.", "amber");
    }
  };

  const openApplicationLink = () => {
    window.location.assign(buildTournamentApplicationUrl(tournament));
  };

  const changeStatus = async (entry, status) => {
    const result = await onSetStatus(entry.id, status);
    showToast(result.ok ? statusMessage(status) : result.message, result.ok ? "green" : "amber");
    if (result.ok) setSelectedIds((current) => current.filter((id) => id !== entry.id));
  };

  const unpair = async (entry) => {
    const team = teamMap.get(entry.team_id);
    if (!team || !window.confirm(`${team.team_name} 팀의 파트너 매칭을 해제할까요?`)) return;
    const result = await onUnpair(team.id);
    showToast(result.ok ? "파트너 매칭을 해제했어요." : result.message, result.ok ? "green" : "amber");
  };

  return (
    <section className="baeruri-panel p-4 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div><p className="text-xs font-semibold text-baeruri-pink">외부 참가 신청</p><h2 className="font-baeruri-display mt-1 text-[21px]">참가자 {entries.length}명</h2><p className="mt-2 break-keep text-sm leading-6 text-baeruri-secondary">{pairingEnabled ? "개별 신청자 두 명을 선택해 기존 자체대회 팀으로 연결합니다." : "개인 참가자를 확인하고 경기 구성에 사용할 대기 상태를 관리합니다."}</p></div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button type="button" variant="outline" className="shrink-0" onClick={openApplicationLink}>신청 링크 열기</Button>
          <Button type="button" variant="outline" className="shrink-0" onClick={copyApplicationLink}>참가 신청 링크 복사</Button>
        </div>
      </div>

      <div className="mt-5 flex gap-2 overflow-x-auto pb-1" aria-label="참가자 상태 필터">{FILTERS.map(([key, label]) => <button key={key} type="button" onClick={() => setFilter(key)} className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold ${filter === key ? "bg-baeruri-pink-soft text-baeruri-pink-strong" : "bg-baeruri-background text-baeruri-secondary"}`}>{label} {countStatus(entries, key)}</button>)}</div>

      {pairingEnabled && selectedIds.length ? <div className="mt-4 flex flex-col gap-3 rounded-2xl bg-baeruri-lavender p-4 sm:flex-row sm:items-center sm:justify-between"><p className="text-sm font-semibold">대기 참가자 {selectedIds.length}/2명 선택</p><div className="flex gap-2"><Button type="button" variant="outline" className="flex-1 sm:flex-none" onClick={() => setSelectedIds([])}>선택 해제</Button><Button type="button" className="flex-1 sm:flex-none" disabled={selectedIds.length !== 2 || !canMutate} onClick={() => setPairing(true)}>팀 만들기</Button></div></div> : null}
      {errorMessage ? <p className="mt-4 rounded-xl bg-baeruri-pink-soft px-4 py-3 text-sm text-baeruri-pink-strong" role="alert">{errorMessage}</p> : null}

      {loading ? <p className="py-10 text-center text-sm text-baeruri-secondary" role="status">참가 신청자를 불러오고 있어요.</p> : filteredEntries.length ? (
        <div className="mt-5 overflow-hidden rounded-2xl border border-baeruri-border">
          <div className="hidden grid-cols-[48px_1fr_72px_1fr_1.2fr_160px_150px] gap-3 bg-baeruri-background px-4 py-3 text-xs font-semibold text-baeruri-secondary min-[1000px]:grid"><span /><span>이름</span><span>급수</span><span>연락처</span><span>비고</span><span>상태</span><span className="text-right">관리</span></div>
          <div className="divide-y divide-baeruri-border">{filteredEntries.map((entry) => <EntryRow key={entry.id} entry={entry} team={teamMap.get(entry.team_id)} pairingEnabled={pairingEnabled} showUnpair={pairingEnabled && entry.status === "paired" && entries.find((item) => item.team_id === entry.team_id)?.id === entry.id} selected={selectedIds.includes(entry.id)} saving={saving} canMutate={canMutate} onToggle={() => toggle(entry.id)} onStatus={(status) => changeStatus(entry, status)} onUnpair={() => unpair(entry)} />)}</div>
        </div>
      ) : <div className="mt-5"><EmptyState title={filter === "pending" ? "파트너 배정을 기다리는 참가자가 없어요." : "아직 참가 신청자가 없어요."} desc="참가 신청 링크를 공지에 공유해보세요." /></div>}

      {pairingEnabled && pairing ? <TournamentPairDialog entries={selectedEntries} saving={saving} onClose={() => setPairing(false)} onConfirm={async (values) => { const result = await onPair(selectedIds, values); if (result.ok) { setSelectedIds([]); showToast("팀을 만들었어요.", "green"); } return result; }} /> : null}
    </section>
  );
}

function EntryRow({ entry, team, pairingEnabled, showUnpair, selected, saving, canMutate, onToggle, onStatus, onUnpair }) {
  const isPending = entry.status === "pending";
  return (
    <article className="grid gap-3 px-4 py-4 text-sm min-[1000px]:grid-cols-[48px_1fr_72px_1fr_1.2fr_160px_150px] min-[1000px]:items-center">
      {pairingEnabled ? <label className={`flex min-h-12 items-center gap-3 ${isPending ? "" : "opacity-45"}`}><input type="checkbox" className="h-5 w-5 accent-baeruri-pink" checked={selected} disabled={!isPending || !canMutate || saving} onChange={onToggle} /><span className="min-[1000px]:sr-only">선택</span></label> : <span aria-hidden="true" />}
      <div><strong className="text-base">{entry.name}</strong><span className="ml-2 text-xs text-baeruri-muted">{formatAppliedAt(entry.created_at)}</span></div>
      <p><span className="min-[1000px]:hidden text-baeruri-muted">급수 </span>{entry.level || "—"}</p>
      <p className="break-all text-baeruri-secondary"><span className="min-[1000px]:hidden text-baeruri-muted">연락처 </span>{entry.phone || "미입력"}</p>
      <p className="break-words text-baeruri-secondary"><span className="min-[1000px]:hidden text-baeruri-muted">비고 </span>{entry.note || "—"}</p>
      <div><span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${entry.status === "paired" ? "bg-baeruri-mint text-emerald-700" : entry.status === "pending" ? "bg-baeruri-yellow text-amber-800" : "bg-baeruri-background text-baeruri-secondary"}`}>{STATUS_LABELS[entry.status] || entry.status}</span>{team ? <p className="mt-1 break-keep text-xs text-baeruri-secondary">팀: {team.team_name}</p> : null}</div>
      <div className="flex flex-wrap justify-end gap-2">{entry.status === "paired" ? showUnpair ? <button type="button" disabled={!canMutate || saving} className="min-h-11 rounded-xl border border-baeruri-border px-3 font-semibold disabled:opacity-40" onClick={onUnpair}>매칭 해제</button> : null : entry.status === "pending" ? <><button type="button" disabled={!canMutate || saving} className="min-h-11 rounded-xl px-3 font-semibold text-baeruri-secondary disabled:opacity-40" onClick={() => onStatus("cancelled")}>취소</button><button type="button" disabled={!canMutate || saving} className="min-h-11 rounded-xl px-3 font-semibold text-baeruri-pink-strong disabled:opacity-40" onClick={() => onStatus("rejected")}>거절</button></> : <button type="button" disabled={!canMutate || saving} className="min-h-11 rounded-xl border border-baeruri-border px-3 font-semibold disabled:opacity-40" onClick={() => onStatus("pending")}>대기로 복귀</button>}</div>
    </article>
  );
}

function countStatus(entries, key) { return key === "all" ? entries.length : entries.filter((entry) => entry.status === key).length; }
function formatAppliedAt(value) { return value ? new Intl.DateTimeFormat("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(value)) : ""; }
function statusMessage(status) { return status === "pending" ? "대기 상태로 변경했어요." : status === "rejected" ? "참가 신청을 거절했어요." : "참가 신청을 취소 처리했어요."; }
