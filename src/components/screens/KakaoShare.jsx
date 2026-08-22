import React from "react";
import { Card, CardContent } from "../ui/Card";
import { Badge } from "../ui/Badge";
import { StatCard } from "../ui/StatCard";
import { CopyButton } from "../ui/CopyButton";
import { useLocalStorageState } from "../../hooks/useLocalStorage";
import { BAERURI_FEE_POLICY, getPaymentCategoryLabel } from "../../utils/baeruriFees";

export function KakaoShare({ events, payments }) {
  const event = events[0];
  const [feePolicy] = useLocalStorageState("baeruri-fee-policy", BAERURI_FEE_POLICY);
  const NL = String.fromCharCode(10);
  const unpaidLines = payments.filter((p) => !p.paid).map((p) => `- ${p.nick} / ${getPaymentCategoryLabel(p.category)} / ${p.amount.toLocaleString()}원`);
  const notice = [
    `🏸 ${event?.title || "정모 공지"}`,
    "",
    `📍 장소: ${event?.place || "-"}`,
    `⏰ 시간: ${event?.start || "-"}~${event?.end || "-"}`,
    `👥 정원: ${event?.capacity || 0}명`,
    "",
    "✅ 정모 참석 신청 안내",
    `- 정모 신청 마감: ${event?.pollEnd || "당일 18:00"}`,
    "- 스폰 회원: 월회비 납부 기준",
    `- 스폰 회원 월회비: ${Number(feePolicy.sponsor || BAERURI_FEE_POLICY.sponsor).toLocaleString()}원`,
    `- 미스폰 회원 월회비: ${Number(feePolicy.nonSponsor || BAERURI_FEE_POLICY.nonSponsor).toLocaleString()}원`,
    `- 게스트비: ${Number(feePolicy.guest || BAERURI_FEE_POLICY.guest).toLocaleString()}원 / 회`,
    "",
    "💳 입금 계좌",
    "카카오뱅크 3333-27-9730690 나석원",
  ].join(NL);
  const payText = ["🏸 오늘 입금 확인 필요", "", unpaidLines.length ? unpaidLines.join(NL) : "미입금 내역 없음", "", "확인 후 입금 부탁드립니다 🙏"].join(NL);
  const inviteText = [
    "TEAM BAERURI 가입 안내",
    "",
    "가입 신청 시 아래 정보를 입력해주세요.",
    "- 실명",
    "- 사진",
    "- 생년월일",
    "- 성별",
    "- 급수",
    "",
    "운영진 승인 후 정모 참석 신청이 가능합니다.",
  ].join(NL);
  const cards = [
    { title: "정모 공지", text: notice, tone: "blue" },
    { title: "미입금 안내", text: payText, tone: "amber" },
    { title: "가입 안내", text: inviteText, tone: "green" },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard icon="📢" label="공지" value="정모" sub="정모 참석 신청 안내" />
        <StatCard icon="💰" label="미입금" value={`${unpaidLines.length}건`} sub="복사 가능" />
        <StatCard icon="🔗" label="가입" value="안내문" sub="신규 회원용" />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {cards.map((card) => (
          <Card key={card.title} className="rounded-3xl border-slate-100 shadow-sm">
            <CardContent className="p-6">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Badge tone={card.tone}>{card.title}</Badge>
                </div>
                <CopyButton text={card.text}>복사</CopyButton>
              </div>
              <pre className="min-h-[360px] whitespace-pre-wrap rounded-2xl bg-slate-50 p-5 text-sm leading-7">{card.text}</pre>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
