import React from "react";
import { BAERURI_LEVELS } from "../../../constants/levels";
import { getProfileAvatarTone } from "./profileAvatarTone";

export function ProfileEditForm({
  member,
  image,
  photo,
  form,
  saving,
  feedback,
  errorMessage,
  onSelectPhoto,
  onChange,
  onSubmit,
  onNavigate,
}) {
  return (
    <form onSubmit={onSubmit} className="baeruri-panel p-5 sm:p-6">
      <div className="flex items-center gap-4 border-b border-baeruri-border pb-5">
        {image ? (
          <img
            src={image}
            alt={`${member.name || "내"} 프로필`}
            width="80"
            height="80"
            className="h-20 w-20 shrink-0 rounded-[20px] object-cover"
          />
        ) : (
          <span className={`flex h-20 w-20 shrink-0 items-center justify-center rounded-[20px] text-xl font-bold ${getProfileAvatarTone(member)}`}>
            {String(member.name || "배").slice(0, 1)}
          </span>
        )}
        <label className="inline-flex min-h-12 cursor-pointer items-center justify-center rounded-2xl border border-baeruri-border bg-white px-4 text-sm font-semibold text-baeruri-secondary focus-within:ring-2 focus-within:ring-baeruri-pink">
          {photo ? "선택한 사진 변경" : "프로필 사진 변경"}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={onSelectPhoto}
            disabled={saving}
            className="sr-only"
          />
        </label>
      </div>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <ProfileField label="실명">
          <input
            autoComplete="name"
            value={form.name}
            onChange={(event) => onChange("name", event.target.value)}
            className="baeruri-input w-full bg-white"
          />
        </ProfileField>
        <ProfileField label="생년월일">
          <input
            type="date"
            min="1900-01-01"
            max={today()}
            value={form.birthDate}
            onChange={(event) => onChange("birthDate", event.target.value)}
            className="baeruri-input w-full bg-white tabular-nums"
          />
        </ProfileField>
        <ProfileField label="성별">
          <select
            value={form.gender}
            onChange={(event) => onChange("gender", event.target.value)}
            className="baeruri-input w-full bg-white"
          >
            <option value="">성별 선택</option>
            <option value="female">여성</option>
            <option value="male">남성</option>
          </select>
        </ProfileField>
        <ProfileField label="급수">
          <select
            value={form.level}
            onChange={(event) => onChange("level", event.target.value)}
            className="baeruri-input w-full bg-white"
          >
            <option value="">급수 선택</option>
            {BAERURI_LEVELS.map((level) => (
              <option key={level}>{level}</option>
            ))}
          </select>
        </ProfileField>
      </div>
      <div className="mt-5 rounded-2xl bg-baeruri-background px-4 py-3">
        <p className="break-keep text-xs leading-5 text-baeruri-secondary">프로필 급수는 기본 급수예요. 정모별 급수·희망 파트너는 각 정모 신청 화면에서 별도로 설정할 수 있어요. 회원 유형과 앱 권한은 운영진 정책에 따라 관리됩니다.</p>
        {onNavigate ? <button type="button" onClick={() => onNavigate("참석투표")}
          className="mt-2 min-h-11 rounded-xl border border-baeruri-pink bg-white px-3 text-xs font-bold text-baeruri-pink">이번 정모 급수·파트너 설정</button> : null}
      </div>
      {errorMessage ? (
        <p
          className="mt-4 rounded-2xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700"
          role="alert"
        >
          {errorMessage}
        </p>
      ) : null}
      {feedback ? (
        <p
          className="mt-4 rounded-2xl bg-baeruri-mint px-4 py-3 text-sm font-semibold text-emerald-800"
          role="status"
        >
          {feedback}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={saving}
        className="mt-5 min-h-12 w-full rounded-2xl bg-baeruri-pink-strong px-5 text-sm font-bold text-white disabled:opacity-60"
      >
        {saving ? "저장 중" : "프로필 저장"}
      </button>
    </form>
  );
}

function ProfileField({ label, children }) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-semibold">
        {label}
        <span className="ml-1 text-baeruri-pink-strong">*</span>
      </span>
      {children}
    </label>
  );
}

function today() {
  return new Date().toISOString().slice(0, 10);
}
