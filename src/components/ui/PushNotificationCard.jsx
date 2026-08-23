import React, { useState } from "react";
import { usePushNotifications } from "../../hooks/usePushNotifications";
import { Icon } from "./Icon";

export function PushNotificationCard({ memberId }) {
  const push = usePushNotifications({ memberId });
  const [showIphoneGuide, setShowIphoneGuide] = useState(false);
  const state = getPushState(push.status);
  const canEnable = ["off", "error"].includes(push.status);

  return (
    <section aria-labelledby="push-notification-title" className="baeruri-panel p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-baeruri-pink-soft text-baeruri-pink-strong">
          <Icon name="bell" size={21} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="push-notification-title" className="text-base font-bold text-baeruri-text">휴대폰 알림</h2>
            <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${state.badgeClass}`}>
              <span className={`h-2 w-2 rounded-full ${state.dotClass}`} />
              {state.label}
            </span>
          </div>
          <p className="mt-1.5 break-keep text-sm leading-5 text-baeruri-secondary">게임 배정, 다음 경기 준비와 중요 공지를 앱을 보고 있지 않을 때도 알려드려요.</p>
        </div>
      </div>

      {push.status === "denied" ? (
        <p className="mt-4 break-keep rounded-2xl bg-baeruri-yellow px-4 py-3 text-sm leading-5 text-amber-900">휴대폰 알림이 차단되어 있어요. 브라우저 설정에서 TEAM BAERURI 알림을 허용해주세요.</p>
      ) : null}
      {push.status === "unsupported" ? (
        <p className="mt-4 break-keep rounded-2xl bg-baeruri-background px-4 py-3 text-sm leading-5 text-baeruri-secondary">이 브라우저에서는 Web Push 알림을 사용할 수 없어요.</p>
      ) : null}
      {push.status === "ios_install_required" ? (
        <div className="mt-4 rounded-2xl bg-baeruri-background px-4 py-3">
          <p className="break-keep text-sm leading-5 text-baeruri-secondary">iPhone에서는 TEAM BAERURI를 홈 화면에 추가한 뒤 알림을 켤 수 있어요.</p>
          <button type="button" onClick={() => setShowIphoneGuide((current) => !current)} className="mt-2 min-h-11 text-sm font-bold text-baeruri-pink-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-baeruri-pink">
            홈 화면 추가 방법 {showIphoneGuide ? "닫기" : "보기"}
          </button>
          {showIphoneGuide ? <p className="mt-2 border-t border-baeruri-border pt-3 text-xs leading-5 text-baeruri-secondary">Safari 하단의 공유 버튼을 누른 뒤 ‘홈 화면에 추가’를 선택하세요. 추가된 TEAM BAERURI 앱을 열면 알림을 켤 수 있어요.</p> : null}
        </div>
      ) : null}
      {push.errorMessage && !["denied", "ios_install_required"].includes(push.status) ? <p role="alert" className="mt-4 text-sm font-semibold text-rose-700">{push.errorMessage}</p> : null}

      <div className="mt-4 flex justify-end">
        {push.status === "on" ? (
          <button type="button" onClick={push.disable} disabled={push.busy} className="min-h-12 rounded-2xl border border-baeruri-border bg-white px-4 text-sm font-bold text-baeruri-secondary disabled:opacity-60">
            {push.busy ? "끄는 중" : "이 기기 알림 끄기"}
          </button>
        ) : null}
        {canEnable ? (
          <button type="button" onClick={push.enable} disabled={push.busy} className="min-h-12 rounded-2xl bg-baeruri-pink-strong px-4 text-sm font-bold text-white disabled:opacity-60">
            {push.busy ? "연결 중" : "휴대폰 알림 켜기"}
          </button>
        ) : null}
      </div>
    </section>
  );
}

function getPushState(status) {
  if (status === "on") return { label: "사용 중", badgeClass: "bg-baeruri-mint text-emerald-800", dotClass: "bg-emerald-600" };
  if (status === "loading") return { label: "확인 중", badgeClass: "bg-baeruri-background text-baeruri-secondary", dotClass: "bg-baeruri-muted" };
  if (status === "denied") return { label: "차단됨", badgeClass: "bg-baeruri-yellow text-amber-900", dotClass: "bg-amber-600" };
  return { label: "사용 안 함", badgeClass: "bg-baeruri-background text-baeruri-secondary", dotClass: "bg-baeruri-muted" };
}
