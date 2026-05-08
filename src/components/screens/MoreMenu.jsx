import React from "react";
import { Card, CardContent } from "../ui/Card";
import { Badge } from "../ui/Badge";

export function MoreMenu({ visibleTabs, activeTab, setActiveTab }) {
  const groups = [
    { title: "기본", items: ["홈", "참석투표", "사용가이드", "문의/요청"] },
    { title: "운영", items: ["예약현황", "일정등록", "참석관리", "현장모드", "자동대진", "카톡공유"] },
    { title: "관리", items: ["회원", "가입신청", "회비관리", "정산관리", "탈퇴관리", "통계"] },
    { title: "설정", items: ["DB설계", "Supabase연결"] },
  ];
  const visibleNames = visibleTabs.map((tab) => tab.name);
  const canOpen = (name) => visibleNames.includes(name);

  return (
    <div className="space-y-6">
      <Card className="rounded-3xl border-slate-100 shadow-sm">
        <CardContent className="p-6">
          <p className="text-sm font-bold text-sky-700">더보기</p>
          <h3 className="text-xl font-black">권한별 전체 메뉴</h3>
          <p className="mt-2 text-sm text-slate-500">현재 선택된 권한으로 접근 가능한 메뉴만 활성화됩니다.</p>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        {groups.map((group) => (
          <Card key={group.title} className="rounded-3xl border-slate-100 shadow-sm">
            <CardContent className="p-6">
              <h4 className="mb-4 font-black text-slate-950">{group.title}</h4>
              <div className="grid gap-3 sm:grid-cols-2">
                {group.items.map((name) => {
                  const enabled = canOpen(name);
                  return (
                    <button
                      key={name}
                      type="button"
                      disabled={!enabled}
                      onClick={() => enabled && setActiveTab(name)}
                      className={`rounded-2xl border p-4 text-left text-sm font-bold transition ${activeTab === name ? "border-slate-950 bg-slate-950 text-white" : enabled ? "border-slate-100 bg-white text-slate-700 hover:bg-slate-50" : "border-slate-100 bg-slate-50 text-slate-300"}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span>{name}</span>
                        {enabled ? <Badge tone={activeTab === name ? "navy" : "blue"}>{activeTab === name ? "현재" : "열기"}</Badge> : <Badge>권한 없음</Badge>}
                      </div>
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
