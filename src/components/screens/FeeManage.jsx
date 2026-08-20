import React, { useEffect, useMemo, useState } from "react";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { Icon } from "../ui/Icon";
import { useLocalStorageState } from "../../hooks/useLocalStorage";
import { BAERURI_FEE_POLICY, formatKoreanDate, formatWon, getBaeruriMemberType, getDefaultBillingMonth, getFeeDueDate, getMemberFee, getMemberFeeRecord, getMonthLabel } from "../../utils/baeruriFees";

const STATUS_OPTIONS = ["전체", "입금 완료", "미입금", "확인 필요"];
const TYPE_OPTIONS = ["전체", "스폰", "미스폰"];

export function FeeManage({ members, payments, events }) {
  const [policy, setPolicy] = useLocalStorageState("baeruri-fee-policy", BAERURI_FEE_POLICY);
  const [memberPayments, setMemberPayments] = useLocalStorageState("baeruri-member-fee-payments", []);
  const [billingMonth, setBillingMonth] = useState(getDefaultBillingMonth());
  const [keyword, setKeyword] = useState("");
  const [statusFilter, setStatusFilter] = useState("전체");
  const [typeFilter, setTypeFilter] = useState("전체");
  const [editingPolicy, setEditingPolicy] = useState(false);
  const activeMembers = members.filter((member) => member.status !== "탈퇴" && getBaeruriMemberType(member) !== "게스트");
  const activeMemberSignature = activeMembers.map((member) => `${member.id}:${getBaeruriMemberType(member)}`).join("|");
  const isCurrentBillingMonth = billingMonth === getDefaultBillingMonth();
  const billingDueDay = memberPayments.find((record) => String(record.month) === String(billingMonth))?.dueDay ?? policy.dueDay;
  const dueDate = getFeeDueDate(billingMonth, billingDueDay);
  useEffect(() => {
    setMemberPayments((previous) => {
      if (!isCurrentBillingMonth) return previous;
      const missing = activeMembers.filter((member) => !getMemberFeeRecord(previous, billingMonth, member.id));
      const synchronized = previous.map((record) => {
        if (String(record.month) !== String(billingMonth)) return record;
        const member = activeMembers.find((item) => String(item.id) === String(record.memberId));
        if (!member) return record;
        return { ...record, memberType: getBaeruriMemberType(member), amount: getMemberFee(member, policy), dueDay: policy.dueDay };
      });
      if (!missing.length) return synchronized;
      const createdAt = new Date().toISOString();
      return [
        ...missing.map((member) => ({
          id: `${billingMonth}-${member.id}`,
          month: billingMonth,
          memberId: member.id,
          memberType: getBaeruriMemberType(member),
          amount: getMemberFee(member, policy),
          dueDay: policy.dueDay,
          status: "미입금",
          paidAt: "",
          memo: "",
          createdAt,
        })),
        ...synchronized,
      ];
    });
  }, [activeMemberSignature, billingMonth, isCurrentBillingMonth, policy.sponsor, policy.nonSponsor, policy.dueDay]);
  const rows = (isCurrentBillingMonth ? activeMembers : memberPayments.filter((record) => String(record.month) === String(billingMonth) && Number(record.amount) > 0).map((record) => members.find((member) => String(member.id) === String(record.memberId))).filter(Boolean)).map((member) => {
    const type = getBaeruriMemberType(member);
    const record = getMemberFeeRecord(memberPayments, billingMonth, member.id);
    return { member, type: isCurrentBillingMonth ? type : record?.memberType || type, amount: Number(isCurrentBillingMonth ? getMemberFee(member, policy) : record?.amount ?? getMemberFee(member, policy)), status: record?.status || "미입금", paidAt: record?.paidAt || "", memo: record?.memo || "" };
  });
  const filteredRows = rows.filter((row) => `${row.member.nick || ""} ${row.member.name || ""}`.toLowerCase().includes(keyword.trim().toLowerCase()) && (statusFilter === "전체" || row.status === statusFilter) && (typeFilter === "전체" || row.type === typeFilter));
  const sponsorRows = rows.filter((row) => row.type === "스폰");
  const expected = rows.reduce((sum, row) => sum + row.amount, 0);
  const paidAmount = rows.filter((row) => row.status === "입금 완료").reduce((sum, row) => sum + row.amount, 0);
  const guestGroups = useMemo(() => groupGuestPayments(payments, events), [payments, events]);

  const updatePayment = (memberId, patch) => setMemberPayments((prev) => {
    const id = `${billingMonth}-${memberId}`;
    const current = prev.find((record) => record.id === id);
    const member = activeMembers.find((item) => String(item.id) === String(memberId));
    const nextRecord = { id, month: billingMonth, memberId, memberType: getBaeruriMemberType(member), amount: getMemberFee(member, policy), dueDay: policy.dueDay, status: "미입금", paidAt: "", memo: "", ...current, ...patch };
    return current ? prev.map((record) => record.id === id ? nextRecord : record) : [nextRecord, ...prev];
  });
  const updatePolicy = (patch) => {
    const nextPolicy = { ...policy, ...patch };
    setPolicy(nextPolicy);
    const currentBillingMonth = getDefaultBillingMonth();
    setMemberPayments((previous) => previous.map((record) => {
      if (String(record.month) !== currentBillingMonth) return record;
      const memberType = record.memberType || getBaeruriMemberType(activeMembers.find((member) => String(member.id) === String(record.memberId)));
      return { ...record, memberType, amount: memberType === "스폰" ? Number(nextPolicy.sponsor) : Number(nextPolicy.nonSponsor), dueDay: nextPolicy.dueDay };
    }));
  };

  return <div className="space-y-6">
    <section className="baeruri-panel p-5 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div><p className="text-sm font-semibold text-baeruri-pink">회비 관리</p><h1 className="font-baeruri-display mt-1 text-[24px]">{getMonthLabel(billingMonth)}</h1><p className="mt-2 text-sm text-baeruri-secondary">{formatKoreanDate(dueDate)}까지 입금</p></div>
        <label className="text-xs font-semibold text-baeruri-secondary">회비 월<input type="month" value={billingMonth} onChange={(event) => setBillingMonth(event.target.value)} className="baeruri-input mt-2 block bg-white" /></label>
      </div>
      <div className="mt-6 divide-y divide-baeruri-border rounded-[18px] bg-baeruri-background px-4 sm:grid sm:grid-cols-3 sm:divide-x sm:divide-y-0 sm:px-0">
        <SummaryLine label="회원 구성" value={`스폰 ${sponsorRows.length}명 · 미스폰 ${rows.length - sponsorRows.length}명`} />
        <SummaryLine label="예정 회비" value={formatWon(expected)} />
        <SummaryLine label="입금 현황" value={`${formatWon(paidAmount)} · 미입금 ${formatWon(expected - paidAmount)}`} />
      </div>
    </section>

    <section className="baeruri-panel p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4"><div><p className="text-sm font-semibold text-baeruri-pink">기본 설정</p><h2 className="font-baeruri-display mt-1 text-[21px]">회비 기준</h2></div><Button variant="outline" onClick={() => setEditingPolicy((value) => !value)}>{editingPolicy ? "완료" : "수정"}</Button></div>
      {editingPolicy ? <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><PolicyInput label="스폰 회원 / 월" value={policy.sponsor} onChange={(value) => updatePolicy({ sponsor: value })} /><PolicyInput label="미스폰 회원 / 월" value={policy.nonSponsor} onChange={(value) => updatePolicy({ nonSponsor: value })} /><PolicyInput label="게스트 / 회" value={policy.guest} onChange={(value) => updatePolicy({ guest: value })} /><PolicyInput label="전월 납부일" value={policy.dueDay} onChange={(value) => updatePolicy({ dueDay: Math.min(Math.max(value, 1), 28) })} suffix="일" /></div> : <dl className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><PolicyItem label="스폰 회원" value={`${formatWon(policy.sponsor)} / 월`} tone="pink" /><PolicyItem label="미스폰 회원" value={`${formatWon(policy.nonSponsor)} / 월`} tone="sky" /><PolicyItem label="게스트" value={`${formatWon(policy.guest)} / 회`} tone="mint" /><PolicyItem label="납부기한" value={`전월 ${policy.dueDay}일`} tone="yellow" /></dl>}
    </section>

    <section className="baeruri-panel overflow-hidden">
      <div className="border-b border-baeruri-border p-4 sm:p-5"><div className="flex items-end justify-between gap-3"><div><p className="text-sm font-semibold text-baeruri-pink">회원 월회비</p><h2 className="font-baeruri-display mt-1 text-[21px]">납부 확인</h2></div><span className="text-xs text-baeruri-secondary">{filteredRows.length}명</span></div><div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_140px_140px]"><input aria-label="회원 검색" value={keyword} onChange={(event) => setKeyword(event.target.value)} className="baeruri-input" placeholder="회원 검색" /><select aria-label="납부 상태 필터" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="baeruri-input bg-white">{STATUS_OPTIONS.map((status) => <option key={status}>{status}</option>)}</select><select aria-label="회원 유형 필터" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)} className="baeruri-input bg-white">{TYPE_OPTIONS.map((type) => <option key={type}>{type}</option>)}</select></div></div>
      {rows.length === 0 ? <div className="p-5"><EmptyState title="월회비 대상 회원이 없어요" desc="스폰 또는 미스폰 회원이 등록되면 납부 상태가 여기에 표시돼요." /></div> : <><div className="divide-y divide-baeruri-border min-[1000px]:hidden">{filteredRows.map((row) => <FeeCard key={row.member.id} row={row} dueDate={dueDate} onStatus={(status) => updatePayment(row.member.id, { status, paidAt: status === "입금 완료" ? new Date().toISOString().slice(0, 10) : "" })} />)}</div><div className="hidden overflow-x-auto min-[1000px]:block"><table className="min-w-full text-sm"><thead className="bg-baeruri-background text-left text-xs text-baeruri-secondary"><tr><th className="px-5 py-3">이름</th><th className="px-5 py-3">회원 유형</th><th className="px-5 py-3">회비</th><th className="px-5 py-3">납부기한</th><th className="px-5 py-3">납부 상태</th><th className="px-5 py-3">납부일</th></tr></thead><tbody className="divide-y divide-baeruri-border">{filteredRows.map((row) => <FeeRow key={row.member.id} row={row} dueDate={dueDate} onStatus={(status) => updatePayment(row.member.id, { status, paidAt: status === "입금 완료" ? new Date().toISOString().slice(0, 10) : "" })} />)}</tbody></table></div></>}
    </section>

    <section className="baeruri-panel p-5 sm:p-6"><div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-baeruri-mint text-emerald-700"><Icon name="wallet" size={20} /></span><div><p className="text-sm font-semibold text-baeruri-pink">게스트 정산</p><h2 className="font-baeruri-display text-[21px]">정모 회차별 게스트비</h2></div></div>{guestGroups.length === 0 ? <div className="mt-5"><EmptyState title="게스트비 내역이 없어요" desc="게스트가 정모 참가자로 확정되면 회차별 입금 현황이 표시돼요." /></div> : <div className="mt-5 divide-y divide-baeruri-border">{guestGroups.map((group) => <div key={group.eventId} className="flex items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"><div><strong>{group.title}</strong><p className="mt-1 text-sm text-baeruri-secondary">게스트 {group.count}명 · 입금 완료 {group.paidCount}명 · 미입금 {group.count - group.paidCount}명</p></div><strong className="shrink-0 tabular-nums">{formatWon(group.total)}</strong></div>)}</div>}</section>
  </div>;
}

function SummaryLine({ label, value }) { return <div className="flex items-center justify-between gap-4 py-3 sm:block sm:px-4 sm:text-center"><span className="text-xs text-baeruri-secondary">{label}</span><strong className="block text-sm tabular-nums sm:mt-2 sm:text-base">{value}</strong></div>; }
function PolicyItem({ label, value, tone }) { const colors = { pink: "bg-baeruri-pink-soft", sky: "bg-baeruri-sky", mint: "bg-baeruri-mint", yellow: "bg-baeruri-yellow" }; return <div className={`rounded-[18px] p-4 ${colors[tone]}`}><dt className="text-xs text-baeruri-secondary">{label}</dt><dd className="mt-2 font-semibold tabular-nums">{value}</dd></div>; }
function PolicyInput({ label, value, onChange, suffix = "원" }) { return <label className="rounded-[18px] bg-baeruri-background p-4 text-xs font-semibold text-baeruri-secondary">{label}<span className="mt-2 flex items-center gap-2"><input type="number" min="0" value={value} onChange={(event) => onChange(Number(event.target.value))} className="baeruri-input min-w-0 flex-1 bg-white text-baeruri-text" /><span>{suffix}</span></span></label>; }
function FeeCard({ row, dueDate, onStatus }) { return <article className="p-4"><div className="flex items-start justify-between gap-3"><div><strong>{row.member.nick || row.member.name}</strong><p className="mt-1 text-sm text-baeruri-secondary">{row.type} · {formatWon(row.amount)} · {formatKoreanDate(dueDate)}까지</p></div><StatusBadge status={row.status} /></div><select aria-label={`${row.member.nick || row.member.name} 납부 상태`} value={row.status} onChange={(event) => onStatus(event.target.value)} className="baeruri-input mt-3 w-full bg-white">{STATUS_OPTIONS.slice(1).map((status) => <option key={status}>{status}</option>)}</select></article>; }
function FeeRow({ row, dueDate, onStatus }) { return <tr><td className="px-5 py-4"><strong>{row.member.nick || row.member.name}</strong><span className="ml-2 text-xs text-baeruri-muted">{row.member.name}</span></td><td className="px-5 py-4"><span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${row.type === "스폰" ? "bg-baeruri-pink-soft text-baeruri-pink" : "bg-baeruri-sky text-sky-700"}`}>{row.type}</span></td><td className="px-5 py-4 tabular-nums">{formatWon(row.amount)}</td><td className="px-5 py-4 text-baeruri-secondary">{formatKoreanDate(dueDate)}까지</td><td className="px-5 py-4"><select aria-label={`${row.member.nick || row.member.name} 납부 상태`} value={row.status} onChange={(event) => onStatus(event.target.value)} className="min-h-12 rounded-xl border border-baeruri-border bg-white px-3">{STATUS_OPTIONS.slice(1).map((status) => <option key={status}>{status}</option>)}</select></td><td className="px-5 py-4 text-baeruri-secondary">{row.paidAt || "—"}</td></tr>; }
function StatusBadge({ status }) { return <Badge tone={status === "입금 완료" ? "green" : status === "확인 필요" ? "amber" : "red"}>{status}</Badge>; }
function groupGuestPayments(payments = [], events = []) { const guests = payments.filter((payment) => payment.category === "게스트"); const groups = new Map(); guests.forEach((payment) => { const key = String(payment.eventId || "미지정"); const event = events.find((item) => String(item.id) === key); const current = groups.get(key) || { eventId: key, title: event?.title || "정모 미지정", count: 0, paidCount: 0, total: 0 }; current.count += 1; current.paidCount += payment.paid ? 1 : 0; current.total += Number(payment.amount || BAERURI_FEE_POLICY.guest); groups.set(key, current); }); return [...groups.values()]; }
