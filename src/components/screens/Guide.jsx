import React from "react";
import { Card, CardContent } from "../ui/Card";
import { Badge } from "../ui/Badge";

export function Guide() {
  const steps = [
    { title: "1. 예약현황", desc: "코트 예약이 확보된 날짜를 확인하고 참석투표를 생성합니다.", badge: "운영진" },
    { title: "2. 참석투표", desc: "회원 참석/불참/대기와 게스트 이름·급수·성별을 입력합니다.", badge: "회원" },
    { title: "3. 참석관리", desc: "현장에서 콕을 제출한 사람만 출석으로 처리합니다.", badge: "운영진" },
    { title: "4. 현장모드", desc: "출석자를 대기열로 동기화하고 자동대진으로 코트를 운영합니다.", badge: "운영진" },
    { title: "5. 정산관리", desc: "회원 회비와 게스트비 입금 여부를 확인하고 카톡 안내문을 복사합니다.", badge: "회비담당" },
  ];

  const tips = [
    { title: "게스트 관리", desc: "게스트는 이름만이 아니라 급수와 성별까지 입력해야 혼복/남복/여복 자동대진이 정확해집니다." },
    { title: "휴식 처리", desc: "잠시 쉬는 사람은 휴식 버튼을 눌러 자동대진 추천에서 제외합니다." },
    { title: "우선 배치", desc: "오래 쉰 사람이나 먼저 들어가야 하는 사람은 우선 버튼으로 대기열 맨 앞으로 보낼 수 있습니다." },
    { title: "경기 종료", desc: "A팀 승/B팀 승/무기록을 선택하면 최근 경기 기록에 저장됩니다." },
  ];

  return (
    <div className="space-y-6">
      <Card className="rounded-3xl border-slate-100 shadow-sm">
        <CardContent className="p-6">
          <p className="text-sm font-bold text-sky-700">사용가이드</p>
          <h3 className="text-xl font-black">TEAM BAERURI 운영 흐름</h3>
          <p className="mt-2 text-sm text-slate-500">실제 운동일 기준으로 필요한 메뉴 순서를 정리했습니다.</p>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-5">
        {steps.map((step) => (
          <Card key={step.title} className="rounded-3xl border-slate-100 shadow-sm">
            <CardContent className="p-5">
              <Badge tone="blue">{step.badge}</Badge>
              <h4 className="mt-4 font-black text-slate-950">{step.title}</h4>
              <p className="mt-2 text-sm leading-6 text-slate-500">{step.desc}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="rounded-3xl border-slate-100 shadow-sm">
        <CardContent className="p-6">
          <h3 className="mb-4 text-xl font-black">현장 운영 팁</h3>
          <div className="grid gap-3 md:grid-cols-2">
            {tips.map((tip) => (
              <div key={tip.title} className="rounded-2xl bg-slate-50 p-5">
                <p className="font-black text-slate-950">{tip.title}</p>
                <p className="mt-2 text-sm leading-6 text-slate-500">{tip.desc}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-3xl border-slate-100 shadow-sm">
        <CardContent className="p-6">
          <p className="text-sm font-bold text-sky-700">마감 점검</p>
          <h3 className="mb-4 text-xl font-black">최종 확인 체크리스트</h3>
          <div className="grid gap-3 md:grid-cols-2">
            {[
              "가입링크에서 신규 신청 접수",
              "가입신청에서 승인 후 회원 자동 등록",
              "예약현황에서 참석투표 생성",
              "참석투표에서 회원/게스트 신청",
              "참석관리에서 콕 제출 출석 처리",
              "현장모드에서 출석자 동기화 후 자동대진",
              "정산관리에서 미입금 확인 및 안내 복사",
              "카톡공유에서 공지/미입금/가입 안내 복사",
              "회비관리에서 스폰/미스폰 변경",
              "통계에서 회원/정산/급수 현황 확인",
            ].map((item) => (
              <div key={item} className="flex items-center gap-3 rounded-2xl bg-slate-50 p-4 text-sm font-bold text-slate-700">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-slate-950">✓</span>
                {item}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
