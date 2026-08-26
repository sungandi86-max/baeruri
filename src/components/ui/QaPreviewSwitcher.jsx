import React from "react";
import {
  QA_PREVIEW_GROUPS,
  QA_PREVIEW_MODE,
  QA_PROFILE_PREVIEW_OPTIONS,
  getQaPreviewLabel,
  getQaPreviewViewingLabel,
} from "../../constants/qaPreview";
import { Icon } from "./Icon";

export function QaPreviewSwitcher({
  mode,
  onChange,
  onOpenProfile = null,
  profileOnly = false,
}) {
  return (
    <section
      className="baeruri-panel p-5 min-[1200px]:hidden"
      aria-labelledby="qa-preview-title"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-baeruri-lavender text-baeruri-secondary">
          <Icon name="shield" size={20} />
        </span>
        <div className="min-w-0">
          <h2
            id="qa-preview-title"
            className="font-baeruri-display text-[18px]"
          >
            {profileOnly ? "마이페이지 미리보기" : "테스트 화면 전환"}
          </h2>
          <p className="mt-1 break-keep text-xs leading-5 text-baeruri-secondary">
            화면과 모바일 메뉴만 바뀝니다. 실제 회원 유형과 서버 권한은 그대로
            유지됩니다.
          </p>
        </div>
      </div>
      <div className="mt-4 space-y-4">
        {!profileOnly
          ? QA_PREVIEW_GROUPS.map((group) => (
              <div key={group.id}>
                <p className="mb-2 text-xs font-semibold text-baeruri-muted">
                  {group.title}
                </p>
                <div className="grid gap-2">
                  {group.options.map((option) => {
                    const selected = mode === option.mode;
                    return (
                      <button
                        key={option.mode}
                        type="button"
                        onClick={() => onChange(option.mode)}
                        aria-pressed={selected}
                        className={`flex min-h-12 w-full items-center justify-between rounded-2xl border px-4 text-left text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink ${selected ? "border-baeruri-pink bg-baeruri-pink-soft text-baeruri-pink" : "border-baeruri-border bg-white text-baeruri-secondary"}`}
                      >
                        <span>{option.label}</span>
                        {selected ? (
                          <span className="text-xs">현재 화면</span>
                        ) : (
                          <Icon name="chevronRight" size={18} />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          : null}
        {onOpenProfile ? (
          <div>
            {!profileOnly ? (
              <p className="mb-2 text-xs font-semibold text-baeruri-muted">
                마이페이지 미리보기
              </p>
            ) : null}
            <div className="grid gap-2">
              {QA_PROFILE_PREVIEW_OPTIONS.map((option) => (
                <button
                  key={`profile-${option.mode}`}
                  type="button"
                  onClick={() => onOpenProfile(option.mode)}
                  aria-pressed={profileOnly && mode === option.mode}
                  className={`flex min-h-12 w-full items-center justify-between rounded-2xl border px-4 text-left text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink ${profileOnly && mode === option.mode ? "border-baeruri-pink bg-baeruri-pink-soft text-baeruri-pink" : "border-baeruri-border bg-white text-baeruri-secondary"}`}
                >
                  <span>{option.label}</span>
                  {profileOnly && mode === option.mode ? (
                    <span className="text-xs">현재 화면</span>
                  ) : (
                    <Icon name="chevronRight" size={18} />
                  )}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        {mode !== QA_PREVIEW_MODE.actual ? (
          <button
            type="button"
            onClick={() => onChange(QA_PREVIEW_MODE.actual)}
            className="min-h-12 rounded-2xl border border-baeruri-border bg-white px-4 text-sm font-semibold text-baeruri-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink"
          >
            실제 권한으로 돌아가기
          </button>
        ) : null}
      </div>
      <p className="mt-3 text-center text-xs text-baeruri-muted">
        현재 · {getQaPreviewLabel(mode)}
      </p>
    </section>
  );
}

export function QaPreviewBanner({ mode, profilePreview = false, onReset }) {
  if (mode === QA_PREVIEW_MODE.actual) return null;
  return (
    <div
      className="shrink-0 border-b border-baeruri-border bg-baeruri-lavender px-4 min-[1200px]:hidden"
      role="status"
    >
      <div className="mx-auto flex min-h-11 max-w-5xl items-center justify-between gap-3 py-1.5 text-xs">
        <strong className="min-w-0 flex-1 break-keep text-baeruri-text">
          QA 테스트 ·{" "}
          {profilePreview
            ? `${getQaPreviewLabel(mode)} 마이페이지`
            : `${getQaPreviewViewingLabel(mode)} 보는 중`}
        </strong>
        <button
          type="button"
          onClick={onReset}
          aria-label="실제 권한으로 돌아가기"
          className="min-h-12 shrink-0 rounded-xl bg-white px-3 font-semibold text-baeruri-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink"
        >
          실제 권한
        </button>
      </div>
    </div>
  );
}
