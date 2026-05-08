import React, { useState } from "react";
import { STORAGE_KEYS } from "../../constants/storage";
import { allTabs, hasRoleAccess } from "../../constants/roles";
import { useLocalStorageState } from "../../hooks/useLocalStorage";
import { useToast } from "../../hooks/useToast";
import { Button } from "../ui/Button";
import { Badge } from "../ui/Badge";
import { getDayName, getTitleByDate, calcCapacity } from "../../utils/date";
import { exportLocalPrototype, importLocalPrototype } from "../../utils/backup";
import { Home } from "../screens/Home";
import { PollView } from "../screens/PollView";
import { ScheduleView } from "../screens/ScheduleView";
import { AttendanceManage } from "../screens/AttendanceManage";
import { LiveCourt } from "../screens/LiveCourt/index";
import { FeeManage } from "../screens/FeeManage";
import { Settlement } from "../screens/Settlement";
import { KakaoShare } from "../screens/KakaoShare";
import { Members } from "../screens/Members";
import { JoinRequests } from "../screens/JoinRequests";
import { LeaveManage } from "../screens/LeaveManage";
import { StatsView } from "../screens/StatsView";
import { InviteLink } from "../screens/InviteLink";
import { ReservationStatus } from "../screens/ReservationStatus";
import { Support } from "../screens/Support";
import { Guide } from "../screens/Guide";
import { DatabaseDesign } from "../screens/DatabaseDesign";
import { SupabaseConnect } from "../screens/SupabaseConnect";
import { MoreMenu } from "../screens/MoreMenu";

const initialMembers = [
  { id: 1, nick: "쇽쇽", name: "나석원", gender: "남", birth: 1980, level: "A", feeType: "월비", role: ["대표운영진", "회비담당"] },
  { id: 2, nick: "쑤캥", name: "박숙현", gender: "여", birth: 1986, level: "C", feeType: "월비", role: ["회원"] },
  { id: 3, nick: "성민", name: "황성민", gender: "남", birth: 1989, level: "D", feeType: "일비", role: ["회원"] },
  { id: 4, nick: "흐암", name: "정국현", gender: "남", birth: 1986, level: "C", feeType: "일비", role: ["운영진"] },
  { id: 5, nick: "재박", name: "박재현", gender: "남", birth: 2004, level: "C", feeType: "일비", role: ["운영진"] },
  { id: 6, nick: "재스기", name: "이재석", gender: "남", birth: 1996, level: "B", feeType: "월비", role: ["회원"] },
];

const defaultEvents = [
  {
    id: 1,
    title: "5월 13일 수요민턴",
    date: "2026-05-13",
    day: "수",
    place: "중랑물재생센터 실내배드민턴장",
    courtCount: 3,
    start: "19:00",
    end: "21:00",
    capacity: 24,
    mode: "자동대진",
    lesson: false,
    racketPoll: true,
    pollEnd: "당일 18:00",
  },
  {
    id: 2,
    title: "5월 14일 목요민턴",
    date: "2026-05-14",
    day: "목",
    place: "중랑물재생센터 실내배드민턴장",
    courtCount: 3,
    start: "19:00",
    end: "21:00",
    capacity: 24,
    mode: "자동대진",
    lesson: false,
    racketPoll: false,
    pollEnd: "당일 18:00",
  },
];

export function AppShell() {
  const showToast = useToast();
  const [activeTab, setActiveTab] = useState("홈");
  const [members, setMembers] = useLocalStorageState("funcock-members", initialMembers);
  const [events, setEvents] = useLocalStorageState("funcock-events", defaultEvents);
  const [votes, setVotes] = useLocalStorageState("funcock-votes", {});
  const [payments, setPayments] = useLocalStorageState("funcock-payments", []);
  const [attendance, setAttendance] = useLocalStorageState("funcock-attendance", {});
  const [currentRoles, setCurrentRoles] = useState(["대표운영진"]);
  const mainTabs = ["홈", "참석투표", "일정등록", "정산관리", "현장모드"];
  const visibleTabs = allTabs.filter((tab) => hasRoleAccess(tab.roles, currentRoles));
  const primaryTabs = visibleTabs.filter((tab) => mainTabs.includes(tab.name));
  const secondary = visibleTabs.filter((tab) => !mainTabs.includes(tab.name));
  const reset = () => { if (!window.confirm("테스트 데이터를 초기화할까요?")) return; STORAGE_KEYS.forEach((key) => localStorage.removeItem(key)); window.location.reload(); };
  const createEventFromReservation = (row) => {
    const rawDate = String(row.date || "").trim();
    let date = rawDate;
    if (!rawDate.includes("-")) {
      const cleanDate = rawDate.split("(")[0];
      const [monthText, dayText] = cleanDate.split("/");
      const month = Number(monthText || 5);
      const dayNumber = Number(dayText || 1);
      date = `2026-${String(month).padStart(2, "0")}-${String(dayNumber).padStart(2, "0")}`;
    }
    if (events.some((event) => event.date === date)) { showToast("이미 생성된 참석투표입니다", "amber"); setActiveTab("참석투표"); return false; }
    const day = getDayName(date);
    const courtCount = [row.direct, row.c1, row.c2, row.c3].filter((value) => value && value !== "-").length || 1;
    setEvents((prev) => [{ id: Date.now(), title: getTitleByDate(date), date, day, place: "중랑물재생센터 실내배드민턴장", courtCount, start: "19:00", end: "21:00", capacity: calcCapacity(courtCount, false), mode: "자동대진", lesson: false, racketPoll: ["월", "수", "금"].includes(day), pollEnd: "당일 18:00" }, ...prev]);
    showToast("예약현황 기준 참석투표가 생성되었습니다", "green");
    setActiveTab("참석투표");
    return true;
  };
  const render = () => {
    if (activeTab === "홈") return <Home members={members} events={events} votes={votes} payments={payments} />;
    if (activeTab === "가입링크") return <InviteLink onSubmitRequest={() => setActiveTab("가입신청")} />;
    if (activeTab === "예약현황") return <ReservationStatus onCreateEvent={createEventFromReservation} />;
    if (activeTab === "참석투표") return <PollView members={members} events={events} votes={votes} setVotes={setVotes} payments={payments} setPayments={setPayments} attendance={attendance} setAttendance={setAttendance} />;
    if (activeTab === "일정등록") return <ScheduleView events={events} setEvents={setEvents} />;
    if (activeTab === "참석관리") return <AttendanceManage members={members} events={events} votes={votes} attendance={attendance} setAttendance={setAttendance} />;
    if (activeTab === "현장모드" || activeTab === "자동대진") return <LiveCourt members={members} events={events} votes={votes} attendance={attendance} />;
    if (activeTab === "회비관리") return <FeeManage members={members} setMembers={setMembers} />;
    if (activeTab === "정산관리") return <Settlement payments={payments} setPayments={setPayments} />;
    if (activeTab === "카톡공유") return <KakaoShare events={events} payments={payments} />;
    if (activeTab === "회원") return <Members members={members} />;
    if (activeTab === "가입신청") return <JoinRequests members={members} setMembers={setMembers} />;
    if (activeTab === "탈퇴관리") return <LeaveManage members={members} setMembers={setMembers} />;
    if (activeTab === "통계") return <StatsView members={members} events={events} payments={payments} />;
    if (activeTab === "문의/요청") return <Support />;
    if (activeTab === "사용가이드") return <Guide />;
    if (activeTab === "DB설계") return <DatabaseDesign />;
    if (activeTab === "Supabase연결") return <SupabaseConnect />;
    if (activeTab === "더보기") return <MoreMenu visibleTabs={visibleTabs} activeTab={activeTab} setActiveTab={setActiveTab} />;
    return <Home members={members} events={events} votes={votes} payments={payments} />;
  };
  return <div className="min-h-screen bg-gradient-to-br from-sky-50 via-white to-slate-50 p-4 pb-28 text-slate-950 md:p-6"><div className="mx-auto max-w-7xl space-y-6"><header className="rounded-[2rem] border border-slate-100 bg-white p-6 shadow-sm"><div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between"><div><p className="text-sm font-bold text-sky-700">FUN&COCK Court</p><h1 className="mt-2 text-3xl font-black">FUN&COCK Court</h1><p className="mt-2 text-sm text-slate-500">참석투표, 대기열, 자동대진, 코트 운영을 한 곳에서 관리합니다.</p></div><div className="flex flex-wrap gap-2"><select value={currentRoles.join("+")} onChange={(e) => { setCurrentRoles(e.target.value.split("+")); setActiveTab("홈"); }} className="rounded-full border px-4 py-2 text-sm font-bold">
  <option value="회원">회원 화면</option>
  <option value="운영진">운영진 화면</option>
  <option value="운영진+회비담당">운영진 + 회비담당</option>
  <option value="운영진+일정담당">운영진 + 일정담당</option>
  <option value="일정담당">일정담당 화면</option>
  <option value="회비담당">회비담당 화면</option>
  <option value="대표운영진">대표운영진 전체 권한</option>
</select><Badge tone="navy">{currentRoles.join(" · ")}</Badge><Button onClick={() => setActiveTab("사용가이드")} variant="outline" className="rounded-full">사용가이드</Button><Button onClick={() => setActiveTab("문의/요청")} variant="outline" className="rounded-full">문의/요청</Button><Button onClick={exportLocalPrototype} variant="outline" className="rounded-full">백업</Button><label className="cursor-pointer rounded-full border px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50">복원<input type="file" accept="application/json" className="hidden" onChange={(e) => importLocalPrototype(e.target.files?.[0])} /></label><Button onClick={reset} variant="outline" className="rounded-full">초기화</Button></div></div><div className="mt-6 border-t pt-4"><div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"><div className="flex flex-wrap gap-2">{primaryTabs.map((tab) => <button key={tab.name} onClick={() => setActiveTab(tab.name)} className={`rounded-full border px-4 py-2 text-sm font-bold ${activeTab === tab.name ? "border-slate-950 bg-slate-950 text-white" : "border-slate-200 bg-white text-slate-600"}`}>{tab.name}</button>)}</div><select value={secondary.some((tab) => tab.name === activeTab) ? activeTab : ""} onChange={(e) => e.target.value && setActiveTab(e.target.value)} className="rounded-full border px-4 py-2 text-sm font-bold"><option value="">더보기 메뉴</option>{secondary.map((tab) => <option key={tab.name} value={tab.name}>{tab.name}</option>)}</select></div></div></header><main>{render()}</main></div><nav className="fixed bottom-3 left-1/2 z-50 w-[calc(100%-16px)] max-w-md -translate-x-1/2 rounded-[2rem] border bg-white/95 p-2 shadow-2xl backdrop-blur"><div className="grid grid-cols-5 gap-2">{[["홈", "🏠"], ["참석투표", "🗳️"], ["현장모드", "🏸"], ["정산관리", "💰"], ["더보기", "☰"]].map(([tab, icon]) => <button key={tab} onClick={() => setActiveTab(tab)} className={`rounded-2xl px-2 py-3 text-xs font-bold ${activeTab === tab ? "bg-slate-950 text-white" : "bg-slate-50 text-slate-500"}`}><div className="text-lg">{icon}</div>{tab === "참석투표" ? "투표" : tab === "현장모드" ? "현장" : tab === "정산관리" ? "정산" : tab}</button>)}</div></nav></div>;
}
