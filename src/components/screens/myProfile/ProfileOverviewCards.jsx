import React from "react";
import { getMemberDisplayName } from "../../../utils/identity";
import { Badge } from "../../ui/Badge";
import { Icon } from "../../ui/Icon";
import { getProfileAvatarTone } from "./profileAvatarTone";

export function ProfileSummaryCard({
  member,
  image,
  memberType,
  genderLabel,
  age,
  role,
  onOpen,
  onSignOut,
}) {
  const displayName = getMemberDisplayName(member, { fallback: "내 프로필" });
  const secondary = [genderLabel, age === null ? null : `${age}세`]
    .filter(Boolean)
    .join(" · ");
  const tone =
    memberType === "게스트" ? "blue" : memberType === "스폰" ? "green" : "pink";

  return (
    <section
      className="baeruri-panel p-5 sm:p-6"
      aria-labelledby="profile-summary-title"
    >
      <div className="flex items-start gap-4">
        {image ? (
          <img
            src={image}
            alt={`${member?.name || "내"} 프로필`}
            width="72"
            height="72"
            className="h-[72px] w-[72px] shrink-0 rounded-[20px] object-cover"
          />
        ) : (
          <span className={`flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-[20px] text-xl font-bold ${getProfileAvatarTone(member)}`}>
            {String(member?.name || "배").slice(0, 1)}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-baeruri-pink">내 프로필</p>
          <h2
            id="profile-summary-title"
            className="font-baeruri-display mt-1 truncate text-[22px]"
          >
            {displayName}
          </h2>
          <div className="mt-2 flex flex-wrap gap-2">
            <Badge tone={tone}>{memberType}</Badge>
            {role && role !== "회원" ? <Badge tone="blue">{role}</Badge> : null}
            {member?.level ? <Badge tone="slate">{member.level}</Badge> : null}
          </div>
          <p className="mt-2 text-xs text-baeruri-muted">
            {secondary || "기본 정보를 확인해주세요"}
          </p>
        </div>
      </div>
      <div className="mt-4 flex gap-2 border-t border-baeruri-border pt-3">
        <button
          type="button"
          onClick={() => onOpen("profile")}
          className="flex min-h-12 flex-1 items-center justify-between rounded-2xl px-3 text-sm font-semibold text-baeruri-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink"
        >
          <span>내 프로필 수정</span>
          <Icon name="chevronRight" size={18} />
        </button>
        {onSignOut ? (
          <button
            type="button"
            onClick={onSignOut}
            className="min-h-12 shrink-0 rounded-2xl px-3 text-sm font-semibold text-baeruri-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink"
          >
            로그아웃
          </button>
        ) : null}
      </div>
    </section>
  );
}

export function MonthlyCompactCard({ monthly, onOpen }) {
  const { summary, loading, errorMessage } = monthly;
  return (
    <section
      className="baeruri-panel p-5 sm:p-6"
      aria-labelledby="monthly-compact-title"
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-baeruri-pink">이번 달</p>
          <h2
            id="monthly-compact-title"
            className="font-baeruri-display mt-1 text-[20px]"
          >
            활동과 회비 요약
          </h2>
        </div>
        {!loading ? (
          <Badge tone={summary.fee.paid ? "green" : "red"}>
            {summary.fee.paid ? "납부 완료" : "미입금"}
          </Badge>
        ) : null}
      </div>
      {loading ? (
        <p className="mt-4 text-sm text-baeruri-secondary" role="status">
          월별 요약을 불러오고 있어요.
        </p>
      ) : null}
      {!loading && errorMessage ? (
        <p className="mt-4 break-keep text-sm text-amber-900" role="alert">
          {errorMessage}
        </p>
      ) : null}
      {!loading && !errorMessage ? (
        <dl className="mt-4 grid grid-cols-4 gap-2 text-center">
          <CompactStat label="신청" value={summary.attendanceCount} />
          <CompactStat label="출석" value={summary.checkedInCount} />
          <CompactStat label="불참" value={summary.absenceCount} />
          <CompactStat
            label="회비"
            value={summary.fee.paid ? "완료" : "확인 전"}
          />
        </dl>
      ) : null}
      <button
        type="button"
        onClick={() => onOpen("attendance")}
        className="mt-3 flex min-h-12 w-full items-center justify-between border-t border-baeruri-border px-1 pt-3 text-sm font-semibold text-baeruri-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink"
      >
        <span>이번 달 상세 보기</span>
        <Icon name="chevronRight" size={18} />
      </button>
    </section>
  );
}

export function GuestCompactCard() {
  return (
    <section className="baeruri-panel p-5 sm:p-6">
      <p className="text-xs font-semibold text-baeruri-pink">게스트 이용</p>
      <h2 className="font-baeruri-display mt-1 text-[20px]">
        모집 중인 정모를 확인해보세요
      </h2>
      <p className="mt-2 break-keep text-sm leading-6 text-baeruri-secondary">
        승인된 게스트 회원은 정모별 모집과 신청 상태를 확인할 수 있어요.
      </p>
    </section>
  );
}

function CompactStat({ label, value }) {
  return (
    <div className="min-w-0 rounded-2xl bg-baeruri-background px-1 py-3">
      <dt className="text-[11px] text-baeruri-muted">{label}</dt>
      <dd className="mt-1 truncate text-sm font-bold tabular-nums text-baeruri-text">
        {typeof value === "number" ? `${value}회` : value}
      </dd>
    </div>
  );
}
