import React from "react";
import { OPERATIONS_MENU_GROUPS } from "../../constants/navigation";
import { Icon } from "../ui/Icon";

export function MoreMenu({ visibleTabs = [], setActiveTab, currentRoles, handleRoleSelect, onBackup, onRestore, onReset }) {
  const visibleNames = visibleTabs.map((tab) => tab.name);
  const isMemberMode = currentRoles.length === 1 && currentRoles[0] === "회원";
  const isLeadAdmin = currentRoles.includes("대표운영진");

  return (
    <div className="space-y-6">
      <section className="px-1">
        <p className="text-sm font-semibold text-baeruri-pink">더보기</p>
        <h1 className="font-baeruri-display mt-1 text-[24px]">필요한 메뉴를 모아두었어요</h1>
        <p className="mt-2 text-sm text-baeruri-secondary">현재 권한에서 사용할 수 있는 기능만 보여드립니다.</p>
      </section>

      <div className="grid gap-4 min-[1200px]:grid-cols-3">
        {OPERATIONS_MENU_GROUPS.map((group) => {
          const items = group.items.map((item) => ({ ...item, target: item.targets.find((name) => visibleNames.includes(name)) })).filter((item) => item.target);
          if (items.length === 0) return null;
          return (
            <section key={group.title} className="baeruri-panel p-5 sm:p-6">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-baeruri-background text-baeruri-secondary"><Icon name={group.icon} size={20} /></span>
                <div><h2 className="font-baeruri-display text-[18px]">{group.title}</h2><p className="mt-1 break-keep text-xs text-baeruri-muted">{group.description}</p></div>
              </div>
              <div className="mt-4 divide-y divide-baeruri-border">
                {items.map((item) => (
                  <button key={item.label} type="button" onClick={() => setActiveTab(item.target)} className="flex min-h-14 w-full items-center justify-between rounded-xl px-1 text-left text-sm font-medium text-baeruri-text transition-colors hover:text-baeruri-pink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">
                    <span>{item.label}</span>
                    <Icon name="chevronRight" size={18} className="text-baeruri-muted" />
                  </button>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      <section className="baeruri-panel p-5 sm:p-6" aria-labelledby="admin-mode-title">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-baeruri-pink-soft text-baeruri-pink"><Icon name="shield" /></span>
            <div>
              <h2 id="admin-mode-title" className="font-baeruri-display text-[18px]">운영진 모드</h2>
              <p className="mt-1 text-sm leading-6 text-baeruri-secondary">{isMemberMode ? "인증 후 일정, 회원, 회비와 시스템 도구를 관리할 수 있어요." : `${currentRoles.join(" · ")} 권한으로 사용 중입니다.`}</p>
            </div>
          </div>
          {isMemberMode ? (
            <button type="button" onClick={() => handleRoleSelect("대표운영진")} className="min-h-12 rounded-2xl bg-baeruri-text px-5 text-sm font-semibold text-white">운영진 모드 시작</button>
          ) : (
            <button type="button" onClick={() => handleRoleSelect("회원")} className="min-h-12 rounded-2xl border border-baeruri-border bg-white px-5 text-sm font-semibold text-baeruri-secondary">회원 모드로 전환</button>
          )}
        </div>

        {!isMemberMode && (
          <div className="mt-5 border-t border-baeruri-border pt-5">
            <label htmlFor="role-select" className="text-sm font-semibold text-baeruri-text">운영 권한</label>
            <select id="role-select" value={currentRoles.join("+")} onChange={(event) => handleRoleSelect(event.target.value)} className="mt-2 min-h-12 w-full rounded-2xl border border-baeruri-border bg-white px-4 text-sm font-medium outline-none focus:border-baeruri-pink sm:max-w-sm">
              <option value="운영진">운영진</option>
              <option value="운영진+회비담당">운영진 + 회비담당</option>
              <option value="운영진+일정담당">운영진 + 일정담당</option>
              <option value="일정담당">일정담당</option>
              <option value="회비담당">회비담당</option>
              <option value="대표운영진">대표운영진 전체 권한</option>
            </select>
          </div>
        )}
      </section>

      {isLeadAdmin && (
        <section className="baeruri-panel p-5 sm:p-6" aria-labelledby="system-tools-title">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-baeruri-background text-baeruri-secondary"><Icon name="settings" size={20} /></span>
            <div>
              <h2 id="system-tools-title" className="font-baeruri-display text-[18px]">관리자 설정</h2>
              <p className="mt-1 text-xs text-baeruri-muted">백업, 복원과 시스템 연결은 대표운영진에게만 표시됩니다.</p>
            </div>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 min-[1200px]:grid-cols-5">
            <AdminButton icon="download" label="백업" onClick={onBackup} />
            <label className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-baeruri-border bg-white px-4 text-sm font-semibold text-baeruri-secondary hover:bg-baeruri-background">
              <Icon name="upload" size={18} />복원
              <input type="file" accept="application/json" className="sr-only" onChange={(event) => onRestore(event.target.files?.[0])} />
            </label>
            <AdminButton icon="database" label="DB 설계" onClick={() => setActiveTab("DB설계")} />
            <AdminButton icon="settings" label="Supabase 연결" onClick={() => setActiveTab("Supabase연결")} />
            <AdminButton icon="trash" label="초기화" onClick={onReset} destructive />
          </div>
        </section>
      )}
    </div>
  );
}

function AdminButton({ icon, label, onClick, destructive = false }) {
  return (
    <button type="button" onClick={onClick} className={`flex min-h-12 items-center justify-center gap-2 rounded-2xl border px-4 text-sm font-semibold ${destructive ? "border-rose-100 bg-rose-50 text-rose-700" : "border-baeruri-border bg-white text-baeruri-secondary hover:bg-baeruri-background"}`}>
      <Icon name={icon} size={18} />{label}
    </button>
  );
}
