import React from "react";
import { OPERATIONS_MENU_GROUPS } from "../../constants/navigation";
import { MEMBER_ROLE, OPERATOR_ROLE, isStaffRole } from "../../constants/roles";
import { useLocalStorageState } from "../../hooks/useLocalStorage";
import { Icon } from "../ui/Icon";
import { getBaeruriMemberType } from "../../utils/baeruriFees";
import { QaPreviewSwitcher } from "../ui/QaPreviewSwitcher";

const DEFAULT_PERMISSIONS = Object.freeze({
  memberManage: false,
  attendanceManage: false,
  feeManage: false,
});

export function MoreMenu({ visibleTabs = [], onNavigate, currentRoles, handleRoleSelect, onBackup, onRestore, onReset, authenticated = false, currentMember = null, permissions = DEFAULT_PERMISSIONS, onSignOut, pendingJoinCount: pendingJoinCountProp, qaPreview = null }) {
  const [joinRequests] = useLocalStorageState("funcock-join-requests", []);
  const visibleNames = visibleTabs.map((tab) => tab.name);
  const isMemberMode = !isStaffRole(currentRoles);
  const pendingJoinCount = pendingJoinCountProp ?? joinRequests.filter((request) => request.status === "대기").length;
  const isGuestAccount = Boolean(currentMember && getBaeruriMemberType(currentMember) === "게스트");
  const allowedPermissions = { ...DEFAULT_PERMISSIONS, ...permissions };
  const mobileMenuGroups = filterMenuByPermissions(filterAttendanceMenu(isMemberMode ? MEMBER_MENU_GROUPS : STAFF_MOBILE_MENU_GROUPS, isGuestAccount), allowedPermissions);

  return (
    <div className="space-y-6">
      <section className="px-1">
        <p className="text-sm font-semibold text-baeruri-pink">{isMemberMode ? "전체" : "전체 메뉴"}</p>
        <h1 className="font-baeruri-display mt-1 text-[24px]">{isMemberMode ? "내게 필요한 메뉴만 모았어요" : "운영에 필요한 메뉴를 모아두었어요"}</h1>
        <p className="mt-2 break-keep text-sm leading-6 text-baeruri-secondary">현재 권한에서 사용할 수 있는 기능만 보여드립니다.</p>
      </section>

      <MenuGroups groups={mobileMenuGroups} visibleNames={visibleNames} onNavigate={onNavigate} badges={{ "가입 승인": pendingJoinCount }} className="grid gap-4 min-[1200px]:hidden" />

      <MenuGroups groups={filterMenuByPermissions(filterAttendanceMenu(isMemberMode ? MEMBER_MENU_GROUPS : OPERATIONS_MENU_GROUPS, isGuestAccount), allowedPermissions)} visibleNames={visibleNames} onNavigate={onNavigate} className="hidden gap-4 min-[1200px]:grid min-[1200px]:grid-cols-3" />

      {qaPreview ? <QaPreviewSwitcher {...qaPreview} /> : null}

      <section className="baeruri-panel p-5 sm:p-6" aria-labelledby="admin-mode-title">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-baeruri-pink-soft text-baeruri-pink"><Icon name="shield" /></span>
            <div>
              <h2 id="admin-mode-title" className="font-baeruri-display text-[18px]">{authenticated ? "내 계정" : "운영진 모드"}</h2>
              <p className="mt-1 break-keep text-sm leading-6 text-baeruri-secondary">{authenticated ? `${currentRoles.join(" · ")} 권한으로 로그인되어 있습니다.` : isMemberMode ? "운영 권한이 있는 경우 인증 후 관리 화면으로 전환할 수 있어요." : `${currentRoles.join(" · ")} 권한으로 사용 중입니다.`}</p>
            </div>
          </div>
          {authenticated ? (
            <button type="button" onClick={onSignOut} className="min-h-12 rounded-2xl border border-baeruri-border bg-white px-5 text-sm font-semibold text-baeruri-secondary">로그아웃</button>
          ) : isMemberMode ? (
            <button type="button" onClick={() => handleRoleSelect(OPERATOR_ROLE)} className="min-h-12 rounded-2xl bg-baeruri-text px-5 text-sm font-semibold text-white">운영진 로그인</button>
          ) : (
            <button type="button" onClick={() => handleRoleSelect(MEMBER_ROLE)} className="min-h-12 rounded-2xl border border-baeruri-border bg-white px-5 text-sm font-semibold text-baeruri-secondary">회원 모드로 전환</button>
          )}
        </div>
      </section>

      {!isMemberMode && (
        <section className="baeruri-panel p-5 sm:p-6" aria-labelledby="system-tools-title">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-baeruri-background text-baeruri-secondary"><Icon name="settings" size={20} /></span>
            <div>
              <h2 id="system-tools-title" className="font-baeruri-display text-[18px]">관리자 설정</h2>
              <p className="mt-1 break-keep text-xs leading-5 text-baeruri-muted">백업, 복원과 시스템 연결은 운영진에게만 표시됩니다.</p>
            </div>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 min-[1200px]:grid-cols-5">
            <AdminButton icon="download" label="백업" onClick={onBackup} />
            <label className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-baeruri-border bg-white px-4 text-sm font-semibold text-baeruri-secondary hover:bg-baeruri-background">
              <Icon name="upload" size={18} />복원
              <input type="file" accept="application/json" className="sr-only" onChange={(event) => onRestore(event.target.files?.[0])} />
            </label>
            <AdminButton icon="database" label="DB 설계" onClick={() => onNavigate("DB설계")} />
            <AdminButton icon="settings" label="Supabase 연결" onClick={() => onNavigate("Supabase연결")} />
            <AdminButton icon="trash" label="초기화" onClick={onReset} destructive />
          </div>
        </section>
      )}
    </div>
  );
}

const MEMBER_MENU_GROUPS = [
  {
    id: "personal",
    title: "내 메뉴",
    icon: "heart",
    description: "내 신청과 이용에 필요한 안내",
    items: [
      { label: "마이페이지", targets: ["마이페이지", "내정보"] },
      { label: "팀원 프로필", targets: ["팀원"] },
      { label: "게시판", targets: ["게시판", "공지사항"] },
      { label: "운동", targets: ["운동"] },
      { label: "정모 신청", targets: ["참석투표"] },
      { label: "사용 가이드", targets: ["사용가이드"] },
      { label: "문의 / 요청", targets: ["문의/요청"] },
    ],
  },
];

const STAFF_MOBILE_MENU_GROUPS = [
  {
    id: "member-approval",
    title: "회원",
    icon: "users",
    description: "신규 신청자 승인과 회원 확인",
    items: [
      { label: "가입 승인", targets: ["가입신청"], permission: "memberManage" },
      { label: "회원 관리", targets: ["회원"], permission: "memberManage" },
    ],
  },
  {
    id: "field-operations",
    title: "현장 운영",
    icon: "calendar",
    description: "정모 당일 자주 쓰는 기능",
    items: [
      { label: "정모 일정", targets: ["일정등록", "예약현황"] },
      { label: "참석자 관리", targets: ["참석관리"], permission: "attendanceManage" },
      { label: "게임 운영", targets: ["현장모드"], permission: "attendanceManage" },
      { label: "게스트 모집", targets: ["게스트모집"] },
    ],
  },
  {
    id: "staff-support",
    title: "내 메뉴",
    icon: "book",
    description: "내 신청과 이용 안내",
    items: [
      { label: "마이페이지", targets: ["마이페이지", "내정보"] },
      { label: "팀원 프로필", targets: ["팀원"] },
      { label: "게시판", targets: ["게시판", "공지사항"] },
      { label: "운동", targets: ["운동"] },
      { label: "정모 신청", targets: ["참석투표"] },
      { label: "사용 가이드", targets: ["사용가이드"] },
      { label: "문의 / 요청", targets: ["문의/요청"] },
    ],
  },
  {
    id: "operator-management",
    title: "운영 관리",
    icon: "shield",
    description: "회비, 대회와 기록 관리",
    items: [
      { label: "회비 관리", targets: ["회비관리"], permission: "feeManage" },
      { label: "자체대회", targets: ["대회"] },
      { label: "기록 · 통계", targets: ["통계"] },
      { label: "가입 링크", targets: ["가입링크"], permission: "memberManage" },
    ],
  },
];

function MenuGroups({ groups, visibleNames, onNavigate, badges = {}, className }) {
  return (
    <div className={className}>
      {groups.map((group) => {
        const items = group.items.map((item) => ({ ...item, target: item.targets.find((name) => visibleNames.includes(name)) })).filter((item) => item.target);
        if (items.length === 0) return null;
        return (
          <section key={group.id} className="baeruri-panel p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-baeruri-background text-baeruri-secondary"><Icon name={group.icon} size={20} /></span>
              <div><h2 className="font-baeruri-display text-[18px]">{group.title}</h2><p className="mt-1 break-keep text-xs text-baeruri-muted">{group.description}</p></div>
            </div>
            <div className="mt-4 divide-y divide-baeruri-border">
              {items.map((item) => (
                <button key={item.label} type="button" onClick={() => onNavigate(item.target)} className="flex min-h-14 w-full items-center justify-between rounded-xl px-1 text-left text-sm font-medium text-baeruri-text transition-colors hover:text-baeruri-pink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">
                  <span className="flex items-center gap-2">{item.label}{badges[item.label] > 0 ? <span className="inline-flex min-w-6 items-center justify-center rounded-full bg-baeruri-pink-soft px-2 py-1 text-xs font-bold tabular-nums text-baeruri-pink">{badges[item.label]}</span> : null}</span>
                  <Icon name="chevronRight" size={18} className="text-baeruri-muted" />
                </button>
              ))}
            </div>
          </section>
        );
      })}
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

function filterAttendanceMenu(groups, isGuestAccount) {
  if (!isGuestAccount) return groups;
  return groups.map((group) => ({ ...group, items: group.items.filter((item) => item.label !== "정모 신청") }));
}

function filterMenuByPermissions(groups, permissions) {
  return groups.map((group) => ({ ...group, items: group.items.filter((item) => !item.permission || permissions[item.permission]) }));
}
