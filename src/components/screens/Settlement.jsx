import React, { useState } from "react";
import { Card, CardContent } from "../ui/Card";
import { Button } from "../ui/Button";
import { Badge } from "../ui/Badge";
import { StatCard } from "../ui/StatCard";
import { EmptyState } from "../ui/EmptyState";
import { CopyButton } from "../ui/CopyButton";
import { useToast } from "../../hooks/useToast";
import { getPaymentCategoryLabel } from "../../utils/baeruriFees";

export function Settlement({ payments, setPayments }) {
  const showToast = useToast();
  const [filter, setFilter] = useState("전체");
  const total = payments.reduce((sum, item) => sum + item.amount, 0);
  const paid = payments.filter((item) => item.paid).reduce((sum, item) => sum + item.amount, 0);
  const unpaid = payments.filter((item) => !item.paid);
  const filteredPayments = payments.filter((item) => {
    if (filter === "미입금") return !item.paid;
    if (filter === "입금완료") return item.paid;
    if (filter === "게스트") return item.category === "게스트";
    if (filter === "미스폰") return item.category === "일비";
    return true;
  });

  const togglePaid = (payment) => {
    setPayments((prev) => prev.map((item) => item.id === payment.id ? { ...item, paid: !item.paid } : item));
    showToast(payment.paid ? "입금 확인을 취소했습니다" : "입금 확인 처리되었습니다", payment.paid ? "amber" : "green");
  };

  const markAllPaid = () => {
    if (unpaid.length === 0) {
      showToast("미입금 내역이 없습니다", "blue");
      return;
    }
    setPayments((prev) => prev.map((item) => item.paid ? item : { ...item, paid: true }));
    showToast("전체 미입금 내역을 입금 완료 처리했습니다", "green");
  };

  const copyText = [
    "🏸 오늘 입금 확인 필요",
    "",
    ...(unpaid.length ? unpaid.map((p) => `- ${p.nick} / ${getPaymentCategoryLabel(p.category)} / ${p.amount.toLocaleString()}원`) : ["미입금 내역 없음"]),
    "",
    "입금 계좌: 카카오뱅크 3333-27-9730690 나석원",
  ].join(String.fromCharCode(10));

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-4">
        <StatCard icon="💰" label="전체 납부액" value={`${total.toLocaleString()}원`} sub="오늘 기준" />
        <StatCard icon="✅" label="입금 완료" value={`${paid.toLocaleString()}원`} sub="확인 완료" />
        <StatCard icon="⚠️" label="미입금" value={`${(total - paid).toLocaleString()}원`} sub={`${unpaid.length}건`} />
        <StatCard icon="👥" label="납부 내역" value={`${payments.length}건`} sub="회원/게스트" />
      </div>

      <Card className="rounded-3xl border-slate-100 shadow-sm">
        <CardContent className="p-6">
          <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-sm font-bold text-sky-700">납부 현황</p>
              <h3 className="text-xl font-black">회비·게스트비 내역</h3>
            </div>
            <div className="flex flex-wrap gap-2">
              {["전체", "미입금", "입금완료", "미스폰", "게스트"].map((item) => (
                <Button key={item} onClick={() => setFilter(item)} variant="outline" className={`rounded-full ${filter === item ? "bg-slate-950 text-white" : ""}`}>{item}</Button>
              ))}
              <Button onClick={markAllPaid} className="rounded-full bg-slate-950 text-white">미입금 전체 완료</Button>
            </div>
          </div>

          {filteredPayments.length === 0 ? <EmptyState title="납부 내역이 없습니다" desc="회원 월회비 또는 회차별 게스트비 내역이 생기면 표시됩니다." /> : (
            <div className="overflow-x-auto rounded-2xl border border-slate-100">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-slate-50 text-slate-500">
                  <tr><th className="p-4">닉네임</th><th className="p-4">구분</th><th className="p-4">금액</th><th className="p-4">상태</th><th className="p-4">처리</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPayments.map((payment) => (
                    <tr key={payment.id}>
                      <td className="p-4 font-bold">{payment.nick}</td>
                      <td className="p-4"><Badge tone={payment.category === "게스트" ? "amber" : "blue"}>{getPaymentCategoryLabel(payment.category)}</Badge></td>
                      <td className="p-4">{payment.amount.toLocaleString()}원</td>
                      <td className="p-4"><Badge tone={payment.paid ? "green" : "red"}>{payment.paid ? "완료" : "미입금"}</Badge></td>
                      <td className="p-4"><Button onClick={() => togglePaid(payment)} variant="outline" className="rounded-full">{payment.paid ? "확인 취소" : "입금 확인"}</Button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="rounded-3xl border-slate-100 shadow-sm">
        <CardContent className="p-6">
          <div className="mb-4 flex items-center justify-between"><h3 className="text-xl font-black">미입금 안내</h3><CopyButton text={copyText}>복사</CopyButton></div>
          <pre className="whitespace-pre-wrap rounded-2xl bg-slate-50 p-5 text-sm leading-7">{copyText}</pre>
        </CardContent>
      </Card>
    </div>
  );
}
