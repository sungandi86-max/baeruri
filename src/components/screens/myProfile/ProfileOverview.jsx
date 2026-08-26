import React from "react";
import { isStaffRole } from "../../../constants/roles";
import { isFormalMember } from "../../../services/myProfileSummary";
import { Icon } from "../../ui/Icon";
import {
  GuestCompactCard,
  MonthlyCompactCard,
  ProfileSummaryCard,
} from "./ProfileOverviewCards";

export function ProfileOverview({
  member,
  image,
  memberType,
  genderLabel,
  age,
  role,
  monthly,
  currentRoles,
  onOpen,
  onSignOut,
  hasQaPreview,
}) {
  const formalMember = isFormalMember(member);
  const staff = isStaffRole(currentRoles);
  const menuItems = [
    {
      id: "profile",
      label: "내 프로필 수정",
      caption: "사진과 기본 정보",
      icon: "edit",
      visible: true,
    },
    {
      id: "attendance",
      label: "출석·불참 내역",
      caption: "월별 참석 기록",
      icon: "calendar",
      visible: formalMember,
    },
    {
      id: "fees",
      label: "회비 내역",
      caption: "내 월회비 상태",
      icon: "wallet",
      visible: formalMember,
    },
    {
      id: "notifications",
      label: "알림 설정",
      caption: "게임과 공지 알림",
      icon: "bell",
      visible: true,
    },
    {
      id: "guest",
      label: "게스트 이용 안내",
      caption: "모집과 신청 현황",
      icon: "users",
      visible: memberType === "게스트",
    },
    {
      id: "management",
      label: "운영 관리",
      caption: "내 권한별 관리 메뉴",
      icon: "settings",
      visible: staff,
    },
    {
      id: "qa",
      label: "마이페이지 미리보기",
      caption: "QA 사용자 유형 전환",
      icon: "shield",
      visible: hasQaPreview,
    },
  ].filter((item) => item.visible);

  return (
    <>
      <ProfileSummaryCard
        member={member}
        image={image}
        memberType={memberType}
        genderLabel={genderLabel}
        age={age}
        role={role}
        onOpen={onOpen}
        onSignOut={onSignOut}
      />
      {formalMember ? (
        <MonthlyCompactCard monthly={monthly} onOpen={onOpen} />
      ) : (
        <GuestCompactCard />
      )}
      <section
        className="baeruri-panel overflow-hidden"
        aria-labelledby="my-profile-menu-title"
      >
        <h2 id="my-profile-menu-title" className="sr-only">
          마이페이지 메뉴
        </h2>
        <div className="divide-y divide-baeruri-border">
          {menuItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onOpen(item.id)}
              className="flex min-h-16 w-full items-center gap-3 px-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-baeruri-pink"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-baeruri-background text-baeruri-secondary">
                <Icon name={item.icon} size={19} />
              </span>
              <span className="min-w-0 flex-1">
                <strong className="block text-sm text-baeruri-text">
                  {item.label}
                </strong>
                <span className="mt-0.5 block text-xs text-baeruri-muted">
                  {item.caption}
                </span>
              </span>
              <Icon
                name="chevronRight"
                size={18}
                className="shrink-0 text-baeruri-muted"
              />
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
