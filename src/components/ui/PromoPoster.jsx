import React from "react";

const TRANSPARENT_PIXEL = "data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=";

export function PromoPoster({ className = "", desktopHidden = false }) {
  return (
    <figure className={`overflow-hidden rounded-[24px] border border-baeruri-border bg-white ${className}`}>
      <picture>
        {desktopHidden ? <source media="(min-width: 1200px)" srcSet={TRANSPARENT_PIXEL} /> : null}
        <source
          type="image/webp"
          srcSet="/brand/baeruri-promo-poster-420.webp 420w, /brand/baeruri-promo-poster-768.webp 768w"
          sizes="(min-width: 1280px) 620px, (min-width: 1024px) 52vw, (min-width: 560px) 512px, calc(100vw - 32px)"
        />
        <img
          src="/brand/baeruri-promo-poster.png"
          alt="TEAM BAERURI 서울 동북권 2030·40 여자복식 배드민턴 모임 홍보 포스터"
          width="768"
          height="960"
          fetchPriority="high"
          className="block h-auto w-full"
        />
      </picture>
      <figcaption className="sr-only">
        TEAM BAERURI는 서울 동북권에서 매주 토요일 15:00~18:00 공릉로 265에서 활동하는 2030·40 여자복식 배드민턴 모임입니다. 게스트는 여자복식 D조 이상 또는 초심 우승·D조 입상자부터 신청할 수 있으며, 정회원은 정모 1회 참여 후 여자복식 C조 이상 기준으로 신청할 수 있습니다.
      </figcaption>
    </figure>
  );
}
