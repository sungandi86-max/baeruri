import React, { useEffect, useRef, useState } from "react";
import { useMeetingPartners } from "../../../hooks/useMeetingPartners";

const LEVELS = ["S", "A", "B", "C", "D", "E", "F"];

/**
 * Figma 65:6464 — meeting-specific participant level and one preferred partner.
 * Real attendance and partner RPCs still enforce the signed-in member's rights.
 */
export function HomeMeetingPreferencesSheet({
  meeting, member, attendanceRow = null, hasApplication = false,
  onSubmitAttendance, onUpdateParticipantLevel, onClose, onSaved,
}) {
  const memberId = String(member?.id || "");
  const savedLevel = attendanceRow?.participant_level || member?.level || "C";
  const [level, setLevel] = useState(LEVELS.includes(savedLevel) ? savedLevel : "C");
  const [partnerId, setPartnerId] = useState("");
  const [partnerInitialized, setPartnerInitialized] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [attendanceConfirmed, setAttendanceConfirmed] = useState(hasApplication);
  const [levelCommitted, setLevelCommitted] = useState(false);
  const [notice, setNotice] = useState("");
  const priorFocus = useRef(null);
  const directory = useMeetingPartners({ meetingId: meeting.id, enabled: Boolean(meeting.id && memberId) });
  const request = directory.requests.find((row) => String(row.requester_id) === memberId);
  const currentPartnerId = request?.partner_id || "";
  const candidates = directory.participants
    .filter((person) => String(person.id) !== memberId)
    .sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "ko"));
  const candidateExists = !partnerId || candidates.some((candidate) => String(candidate.id) === partnerId);
  const busy = submitting || directory.saving;

  useEffect(() => {
    if (!directory.ready || partnerInitialized) return;
    setPartnerId(currentPartnerId);
    setPartnerInitialized(true);
  }, [directory.ready, currentPartnerId, partnerInitialized]);

  useEffect(() => {
    priorFocus.current = document.activeElement;
    const onEscape = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onEscape);
    return () => {
      window.removeEventListener("keydown", onEscape);
      priorFocus.current?.focus?.();
    };
  }, [onClose]);

  const save = async () => {
    if (busy || !LEVELS.includes(level)) return;
    if (partnerId && (!directory.ready || !candidateExists)) {
      setNotice("파트너 목록이 변경됐어요. 다시 확인해주세요.");
      return;
    }
    setSubmitting(true);
    setNotice("");
    try {
      if (!attendanceConfirmed) {
        const result = await onSubmitAttendance({
          meetingId: meeting.id, attendanceType: "attending", participantLevel: level,
        });
        if (!result?.ok) {
          setNotice(result?.message || "참석 신청을 저장하지 못했어요.");
          return;
        }
        setAttendanceConfirmed(true);
      } else if (!levelCommitted && level !== savedLevel) {
        if (!onUpdateParticipantLevel) {
          setNotice("이번 정모 급수 변경을 사용할 수 없어요.");
          return;
        }
        const result = await onUpdateParticipantLevel({
          meetingId: meeting.id, memberId: member.id,
          level, expectedLevel: savedLevel,
        });
        if (!result?.ok) {
          setNotice(result?.message || "참가급수를 저장하지 못했어요.");
          return;
        }
        setLevelCommitted(true);
      }

      if (directory.ready && partnerId !== currentPartnerId) {
        const result = await directory.save(partnerId || null, request?.request_version || 0);
        if (!result?.ok) {
          setNotice(`참석·급수는 저장됐지만 희망 파트너를 저장하지 못했어요. ${result?.message || ""}`);
          return;
        }
      }
      onSaved?.(meeting.id, "정모 신청 정보와 희망 파트너 설정을 저장했어요.");
      onClose();
    } catch {
      setNotice("저장 도중 오류가 발생했어요. 저장 상태를 확인한 후 다시 시도해주세요.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/45" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="home-meeting-preferences-title" aria-describedby="home-meeting-preferences-description"
        className="w-full max-w-lg rounded-t-[28px] bg-white px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 shadow-2xl">
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-baeruri-border" aria-hidden="true" />
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="home-meeting-preferences-title" className="font-baeruri-display text-xl">정모 참석 설정</h2>
            <p id="home-meeting-preferences-description" className="mt-1 break-keep text-xs text-baeruri-secondary">{meeting.title || meeting.date} · 이번 정모에 사용할 설정</p>
          </div>
          <button type="button" aria-label="닫기" disabled={busy} onClick={onClose}
            className="min-h-11 shrink-0 rounded-xl border border-baeruri-border px-3 text-sm font-semibold disabled:opacity-50">닫기</button>
        </div>

        <label className="block text-sm font-bold text-baeruri-text">급수 설정
          <span className="mt-1 block text-xs font-normal text-baeruri-secondary">이번 정모에서 사용할 급수를 선택해주세요.</span>
          <select autoFocus value={level} onChange={(event) => setLevel(event.target.value)} disabled={busy}
            className="mt-3 min-h-12 w-full rounded-xl border border-baeruri-border bg-white px-3 text-sm font-normal outline-none focus:border-baeruri-pink">
            {LEVELS.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>

        <label className="mt-5 block text-sm font-bold text-baeruri-text">파트너 요청
          <span className="mt-1 block text-xs font-normal text-baeruri-secondary">이번 정모에서 함께 뛰고 싶은 파트너를 한 명 선택해주세요. 선택하지 않아도 돼요.</span>
          <select value={partnerId} onChange={(event) => setPartnerId(event.target.value)}
            disabled={busy || !directory.ready}
            className="mt-3 min-h-12 w-full rounded-xl border border-baeruri-border bg-white px-3 text-sm font-normal outline-none focus:border-baeruri-pink disabled:opacity-60">
            <option value="">신청 안함</option>
            {partnerId && !candidateExists ? <option value={partnerId} disabled>참석 상태가 변경된 파트너</option> : null}
            {candidates.map((person) => <option key={person.id} value={person.id}>
              {person.name}{person.level ? ` · ${person.level}` : ""}{person.attendance_type !== "attending" ? " · 확정 전" : ""}
            </option>)}
          </select>
        </label>
        {directory.loading ? <p role="status" className="mt-2 text-xs text-baeruri-secondary">파트너 목록을 불러오는 중이에요.</p> : null}
        {directory.error ? <p role="status" className="mt-2 text-xs text-amber-800">파트너 목록을 불러오지 못했어요. 참석 신청은 파트너 없이 저장할 수 있어요.</p> : null}
        {notice ? <p role="alert" className="mt-3 break-keep text-xs leading-5 text-rose-700">{notice}</p> : null}
        <button type="button" disabled={busy || (Boolean(partnerId) && (!directory.ready || !candidateExists))} onClick={() => void save()}
          className="mt-6 min-h-12 w-full rounded-xl bg-baeruri-pink px-4 text-sm font-bold text-white disabled:opacity-50">
          {busy ? "저장 중…" : "저장"}
        </button>
      </section>
    </div>
  );
}
