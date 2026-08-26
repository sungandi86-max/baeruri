import React from "react";
import { Icon } from "../../ui/Icon";

export function ProfileHeader({ eyebrow, title, description, onBack }) {
  return (
    <header className="flex items-start justify-between gap-4 border-b border-baeruri-border pb-4">
      <div>
        <p className="text-sm font-semibold text-baeruri-pink">{eyebrow}</p>
        <h1 className="font-baeruri-display mt-1 text-[25px]">{title}</h1>
        <p className="mt-1.5 break-keep text-sm leading-6 text-baeruri-secondary">
          {description}
        </p>
      </div>
      <button
        type="button"
        onClick={onBack}
        aria-label="이전 화면으로"
        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-baeruri-border bg-white text-baeruri-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink"
      >
        <Icon name="chevronLeft" />
      </button>
    </header>
  );
}

export function getInitialForm(member) {
  return {
    name: member?.name || "",
    birthDate: member?.birthDate || member?.supabaseMember?.birth_date || "",
    gender: member?.genderCode || member?.supabaseMember?.gender || "",
    level: member?.level || "",
  };
}

export function getGenderLabel(member) {
  const value =
    member?.genderCode || member?.supabaseMember?.gender || member?.gender;
  if (value === "female" || value === "여") return "여성";
  if (value === "male" || value === "남") return "남성";
  return "";
}

export function getMemberTypeLabel(member) {
  const value = member?.supabaseMember?.member_type || member?.memberType;
  if (value === "sponsor" || value === "스폰") return "스폰";
  if (value === "non_sponsor" || value === "미스폰") return "미스폰";
  return "게스트";
}

export function getRoleLabel(member, currentRoles) {
  const currentRole = Array.isArray(currentRoles)
    ? currentRoles.find((role) => role && role !== "회원")
    : "";
  if (currentRole) return currentRole;

  const value =
    member?.supabaseMember?.role ||
    (Array.isArray(member?.role) ? member.role[0] : member?.role);
  if (value === "representative_operator") return "대표운영진";
  if (value === "operator") return "운영진";
  return "";
}

export function rejectPhoto(event, message, setErrorMessage) {
  setErrorMessage(message);
  event.target.value = "";
}
