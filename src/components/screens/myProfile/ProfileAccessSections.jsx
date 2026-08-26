import React from "react";
import { isRepresentativeOperatorRole, isStaffRole } from "../../../constants/roles";
import { Icon } from "../../ui/Icon";

export function GuestProfileNotice({ onNavigate }) {
  return (
    <section className="baeruri-panel p-5 sm:p-6">
      <p className="text-sm font-semibold text-baeruri-pink">게스트 이용 안내</p>
      <h2 className="font-baeruri-display mt-1 text-[21px]">모집 중인 정모에 신청할 수 있어요</h2>
      <p className="mt-2 break-keep text-sm leading-6 text-baeruri-secondary">게스트 회원은 정모별 모집 현황과 승인 상태를 게스트 메뉴에서 확인합니다.</p>
      {onNavigate ? <button type="button" onClick={() => onNavigate("게스트모집")} className="mt-4 min-h-12 w-full rounded-2xl border border-baeruri-border bg-white px-4 text-sm font-semibold text-baeruri-secondary">게스트 모집 보기</button> : null}
    </section>
  );
}

export function ProfileManagementLinks({ member, permissions, currentRoles, onNavigate }) {
  if (!onNavigate || !isStaffRole(currentRoles)) return null;
  const links = [
    { label: "정모 일정", target: "일정등록", visible: true },
    { label: "회원 관리", target: "회원", visible: permissions.memberManage },
    { label: "가입 승인", target: "가입신청", visible: permissions.memberManage },
    { label: "참석자 관리", target: "참석관리", visible: permissions.attendanceManage },
    { label: "게임 운영", target: "현장모드", visible: permissions.attendanceManage },
    { label: "회비 관리", target: "회비관리", visible: permissions.feeManage },
    { label: "게스트 입금 관리", target: "게스트모집", visible: permissions.guestPaymentManage },
    { label: "가입 링크", target: "가입링크", visible: isRepresentativeMember(member) },
  ].filter((link) => link.visible);

  return (
    <section className="baeruri-panel p-5 sm:p-6">
      <p className="text-sm font-semibold text-baeruri-pink">운영 바로가기</p>
      <h2 className="font-baeruri-display mt-1 text-[21px]">현재 권한으로 관리하기</h2>
      <div className="mt-4 divide-y divide-baeruri-border">
        {links.map((link) => <button key={link.label} type="button" onClick={() => onNavigate(link.target)} className="flex min-h-14 w-full items-center justify-between rounded-xl px-1 text-left text-sm font-semibold text-baeruri-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink"><span>{link.label}</span><Icon name="chevronRight" size={18} className="text-baeruri-muted" /></button>)}
      </div>
    </section>
  );
}

function isRepresentativeMember(member) {
  return Boolean(member?.isRepresentativeOperator || isRepresentativeOperatorRole(member?.supabaseMember?.role || member?.role));
}
