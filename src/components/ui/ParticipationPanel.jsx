import React, { useState } from 'react';
import { PARTICIPATION_LABELS } from '../../utils/participation';

export function ParticipationPanel({ directory, memberId }) {
  const [message, setMessage] = useState('');
  const [confirmFinish, setConfirmFinish] = useState(false);
  const row = directory.rows.find((item) => String(item.member_id) === String(memberId));
  const change = async (state) => {
    setConfirmFinish(false); setMessage('');
    const result = await directory.save(state, row.version);
    setMessage(result.message);
  };
  const disabled = !directory.ready || directory.saving || row?.assigned;
  const button = 'min-h-12 rounded-2xl border border-baeruri-border px-4 py-3 text-sm font-semibold disabled:opacity-50';
  return <section className="min-w-0 rounded-[20px] border border-baeruri-border bg-white p-4" aria-label="오늘 나의 경기 상태">
    <h2 className="font-baeruri-display text-[22px]">오늘 나의 경기 상태</h2>
    {directory.error ? <p role="alert" className="mt-3 text-sm text-rose-700">{directory.error}</p> : null}
    {!directory.ready ? <p className="mt-3 text-sm">참여 상태를 확인하고 있어요.</p> : !row?.checked_in ? <p className="mt-3 text-sm text-baeruri-secondary">운영진의 현장 출석 확인 후 이용할 수 있어요.</p> : <>
      <p className="mt-3 rounded-xl bg-baeruri-pink-soft px-3 py-3 font-semibold" role="status">{PARTICIPATION_LABELS[row.state]}</p>
      {row.assigned ? <p className="mt-2 text-sm leading-6">진행 중 또는 확정된 경기가 있어요. 운영진에게 교체·취소를 요청한 후 상태를 변경해주세요.</p> : null}
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {row.state === 'ACTIVE' ? <button className={button} disabled={disabled} onClick={() => change('RESTING')}>잠시 쉴래요</button> : null}
        {row.state === 'RESTING' ? <button className={`${button} bg-baeruri-pink text-white`} disabled={disabled} onClick={() => change('ACTIVE')}>다시 참여할래요</button> : null}
        {row.state !== 'FINISHED_TODAY' ? <button className={button} disabled={disabled} onClick={() => setConfirmFinish(true)}>오늘 그만 칠래요</button> : <button className={button} disabled={disabled || row.return_requested} onClick={() => change('ACTIVE')}>{row.return_requested ? '복귀 요청 대기 중' : '다시 참여 요청'}</button>}
      </div>
      <p className="mt-3 text-xs leading-5 text-baeruri-secondary">휴식 복귀는 다음 대진부터 대기열 마지막 순서로 참여해요. 오늘 종료 후 복귀는 운영진 확인이 필요해요. 기존 경기 기록은 유지됩니다.</p>
      {confirmFinish ? <div role="alertdialog" aria-label="오늘 운동 종료 확인" className="mt-3 rounded-2xl border border-baeruri-border p-4"><p className="text-sm leading-6">오늘 운동을 종료할까요? 다시 참여하려면 운영진 확인이 필요해요.</p><div className="mt-3 grid grid-cols-2 gap-2"><button autoFocus className={button} onClick={() => setConfirmFinish(false)}>계속 참여</button><button className={`${button} text-rose-700`} disabled={disabled} onClick={() => change('FINISHED_TODAY')}>종료 확인</button></div></div> : null}
    </>}
    {directory.saving ? <p role="status" className="mt-3 text-sm">서버 저장 확인 중…</p> : null}
    {message ? <p role="status" className="mt-3 text-sm leading-6">{message}</p> : null}
    {directory.realtime === 'error' ? <p className="mt-2 text-xs text-amber-800">실시간 연결이 끊겼어요. 변경 전 최신 상태를 다시 확인해주세요.</p> : null}
    <button className="mt-2 min-h-12 text-sm underline" disabled={directory.saving} onClick={directory.refresh}>최신 상태 확인</button>
  </section>;
}

export function ParticipationSummary({ directory, eligibleCount = 0 }) {
  const [message, setMessage] = useState('');
  const counts = summarizeParticipation(directory.rows);
  return <section className="rounded-[20px] border border-baeruri-border bg-white p-4" aria-label="정모 참여 상태">
    <h2 className="font-baeruri-display text-[20px]">정모 참여 상태</h2>
    {directory.error ? <p role="alert" className="mt-2 text-sm text-rose-700">{directory.error}</p> : !directory.ready ? <p>확인 중…</p> : <>
      <dl className="mt-3 grid grid-cols-2 gap-3 min-[640px]:grid-cols-3 xl:grid-cols-5">{[['경기 참여 가능', counts.active], ['경기 배정 중', counts.assigned], ['휴식 중', counts.resting], ['오늘 종료', counts.finished], ['현장 미출석', counts.notCheckedIn]].map(([label, count]) => <div key={label} className="rounded-xl bg-baeruri-background p-3"><dt className="break-keep text-xs">{label}</dt><dd className="mt-1 text-xl font-bold tabular-nums">{count}명</dd></div>)}</dl>
      <p className="mt-3 text-sm leading-6">현재 신규 추천 후보 {eligibleCount}명 · 서버가 확인한 대기열과 경기 배정 상태를 반영합니다.</p>
      {directory.rows.filter((r) => r.return_requested).map((r) => <div key={r.member_id} className="mt-3 flex flex-wrap items-center gap-3 text-sm"><p className="break-all">{r.name} · #{r.member_id.slice(-8)} · 복귀 요청 대기</p><button className="min-h-12 rounded-xl border px-4" disabled={directory.saving || r.assigned} onClick={async () => { setMessage(''); const result = await directory.approve(r.member_id, r.version); setMessage(result.message); }}>복귀 승인</button></div>)}
      {message ? <p role="status" className="mt-3 text-sm">{message}</p> : null}
    </>}
  </section>;
}

export function summarizeParticipation(rows = []) {
  return rows.reduce((counts, row) => {
    if (!row.checked_in) counts.notCheckedIn += 1;
    else if (row.assigned) counts.assigned += 1;
    else if (row.state === 'ACTIVE') counts.active += 1;
    else if (row.state === 'RESTING') counts.resting += 1;
    else if (row.state === 'FINISHED_TODAY') counts.finished += 1;
    return counts;
  }, { active: 0, assigned: 0, resting: 0, finished: 0, notCheckedIn: 0 });
}
