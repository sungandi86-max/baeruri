import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { BottomNavigation } from "../../src/components/layout/AppShellNavigation";
import { LiveCourt } from "../../src/components/screens/LiveCourt";
import { getMobileNavigationHubs } from "../../src/constants/navigation";
import "../../src/index.css";

const meetingId = "field-operations-qa";
const members = Array.from({ length: 20 }, (_, index) => ({
  id: `member-${index + 1}`,
  name: `테스트선수${String(index + 1).padStart(2, "0")}`,
  level: ["A", "B", "C", "D"][index % 4],
  gender: "여",
  status: "active",
}));
const votes = { [meetingId]: Object.fromEntries(members.map((member) => [member.id, "참석"])) };
localStorage.setItem("funcock-queue-by-event", JSON.stringify({ [meetingId]: members.map((member) => member.id) }));

function Harness() {
  const [activeTab, setActiveTab] = useState("현장모드");
  const [courtCount, setCourtCount] = useState(2);
  const navigateTo = (tab) => {
    history.pushState({ tab }, "", location.href);
    setActiveTab(tab);
  };
  React.useEffect(() => {
    const restore = (event) => setActiveTab(event.state?.tab || "현장모드");
    addEventListener("popstate", restore);
    return () => removeEventListener("popstate", restore);
  }, []);
  const events = [{ id: meetingId, title: `합성 20명 · ${courtCount}코트`, date: "2099-11-07", courtCount, matchType: "여복" }];
  return <div className="fixed inset-0 flex h-[100dvh] flex-col overflow-hidden bg-baeruri-background text-baeruri-text">
    <header className="shrink-0 border-b border-baeruri-border bg-white px-4 py-3"><p className="text-xs font-semibold text-baeruri-pink">운영진 합성 검증</p><div className="mt-1 flex items-center justify-between gap-3"><h1 className="font-baeruri-display text-xl">현장운영</h1><button type="button" data-testid="court-toggle" className="min-h-12 rounded-2xl border border-baeruri-border px-4 text-sm font-semibold" onClick={() => setCourtCount((value) => value === 2 ? 3 : 2)}>{courtCount}코트</button></div></header>
    <main className="min-h-0 flex-1 overflow-y-auto px-4 py-5" data-active-tab={activeTab}>
      {activeTab === "현장모드" ? <LiveCourt members={members} events={events} votes={votes} attendance={{}} eventId={meetingId} canManage canMutate onNavigate={navigateTo} onUpdateCourtCount={async (_, next) => setCourtCount(next)} /> : <section className="py-10"><h2 className="font-baeruri-display text-2xl">{activeTab}</h2><button type="button" className="mt-4 min-h-12 rounded-2xl bg-baeruri-pink px-4 font-semibold text-white" onClick={() => navigateTo("현장모드")}>현장운영으로 돌아가기</button></section>}
    </main>
    <BottomNavigation activeTab={activeTab} bottomNavigation={getMobileNavigationHubs(["운영진"], { memberType: "sponsor" })} navigateTo={navigateTo} />
  </div>;
}

createRoot(document.getElementById("root")).render(<Harness />);
