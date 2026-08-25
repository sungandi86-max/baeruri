import React from "react";
import { isHubActive } from "../../constants/navigation";
import { BrandLogo } from "../ui/BrandLogo";
import { Icon } from "../ui/Icon";
import { NotificationBell } from "../ui/NotificationBell";

export function DesktopSidebar({ activeTab, authMember, currentRoles, desktopNavigation, navigateTo, notificationDirectory, setActiveTab }) {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 border-r border-baeruri-border bg-white px-5 py-6 min-[1200px]:flex min-[1200px]:flex-col">
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={() => navigateTo("홈")} className="flex min-h-12 min-w-0 items-center rounded-2xl px-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">
          <BrandLogo size="desktop" />
        </button>
        {authMember ? <NotificationBell active={activeTab === "알림센터"} unreadCount={notificationDirectory.unreadCount} onClick={() => setActiveTab("알림센터")} /> : null}
      </div>
      <nav aria-label="PC 운영 메뉴" className="mt-8 space-y-1">
        {desktopNavigation.map((item) => {
          const selected = isHubActive(item, activeTab);
          return (
            <button key={item.label} type="button" onClick={() => navigateTo(item.tab)} aria-current={selected ? "page" : undefined} className={`flex min-h-12 w-full items-center gap-3 rounded-2xl px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink ${selected ? "bg-baeruri-pink-soft text-baeruri-pink" : "text-baeruri-secondary hover:bg-baeruri-background hover:text-baeruri-text"}`}>
              <Icon name={item.icon} size={20} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
      <div className="mt-auto flex items-end gap-2 border-t border-baeruri-border pt-5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-sm font-semibold text-baeruri-text"><Icon name="shield" size={18} className="text-baeruri-pink" />{currentRoles.join(" · ")}</div>
          <p className="mt-2 break-keep text-xs leading-5 text-baeruri-muted">이번 주도 체육관에서 만나요.</p>
        </div>
        <img src="/brand/baeruri-bear.png" alt="TEAM BAERURI 곰돌이 캐릭터" width="800" height="800" className="h-20 w-20 shrink-0 object-contain" />
      </div>
    </aside>
  );
}

export function MobileHeader({ activeTab, authMember, isMemberMode, navigateTo, notificationDirectory, setActiveTab }) {
  return (
    <header className="baeruri-mobile-header z-30 shrink-0 border-b border-baeruri-border bg-white/95 min-[1200px]:hidden">
      <div className="baeruri-mobile-header-row mx-auto flex h-14 max-w-5xl items-center justify-between">
        <button type="button" onClick={() => navigateTo("홈")} className="flex min-h-12 items-center rounded-2xl pr-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">
          <BrandLogo />
        </button>
        <div className="flex items-center gap-1">
          {authMember ? <NotificationBell active={activeTab === "알림센터"} unreadCount={notificationDirectory.unreadCount} onClick={() => setActiveTab("알림센터")} /> : null}
          {authMember ? <button type="button" onClick={() => navigateTo("마이페이지")} aria-label="내 프로필 설정" className="flex h-12 w-12 items-center justify-center rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">{authMember.profileImage ? <img src={authMember.profileImage} alt="" width="40" height="40" className="h-10 w-10 rounded-2xl object-cover" /> : <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-baeruri-pink-soft text-sm font-bold text-baeruri-pink">{String(authMember.name || "배").slice(0, 1)}</span>}</button> : null}
          {!isMemberMode && (
            <button type="button" onClick={() => navigateTo("더보기")} aria-label="전체 메뉴 열기" className="flex h-12 w-12 items-center justify-center rounded-2xl text-baeruri-text transition-colors hover:bg-baeruri-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink active:scale-[0.98]">
              <Icon name="menu" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

export function BottomNavigation({ activeTab, bottomNavigation, navigateTo }) {
  return (
    <nav aria-label="주요 메뉴" className="z-40 shrink-0 border-t border-baeruri-border bg-white/95 pb-[env(safe-area-inset-bottom)] min-[1200px]:hidden">
      <div className={`mx-auto grid max-w-lg gap-1 px-2 py-2 ${bottomNavigation.length === 4 ? "grid-cols-4" : "grid-cols-5"}`}>
        {bottomNavigation.map((item) => {
          const gameHubActive = bottomNavigation.some((hub) => hub.id === "game" && isHubActive(hub, activeTab));
          const selected = (item.id !== "meeting" || !gameHubActive) && isHubActive(item, activeTab)
            || (item.id === "all-menu" && activeTab !== "알림센터" && !bottomNavigation.some((hub) => hub.id !== "all-menu" && isHubActive(hub, activeTab)));
          return (
            <button
              key={item.label}
              type="button"
              onClick={() => navigateTo(item.tab)}
              aria-current={selected ? "page" : undefined}
              className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink active:scale-[0.98] ${selected ? "bg-baeruri-pink-soft text-baeruri-pink" : "text-baeruri-muted hover:bg-baeruri-background hover:text-baeruri-secondary"}`}
            >
              <Icon name={item.icon} size={21} />
              <span className="whitespace-nowrap">{item.mobileLabel || item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
