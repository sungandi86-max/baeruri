import React, { useState } from "react";
import { Button } from "../ui/Button";
import { Card, CardContent } from "../ui/Card";
import { PromoPoster } from "../ui/PromoPoster";
import { CopyrightFooter } from "../layout/CopyrightFooter";

export function AuthStatusScreen({ mode, configured = true, errorMessage = "", onPrimary, onSignOut }) {
  const [working, setWorking] = useState(false);
  const content = getContent(mode, configured, errorMessage);
  const runPrimary = async () => {
    if (!onPrimary || working) return;
    setWorking(true);
    try { await onPrimary(); }
    finally { setWorking(false); }
  };

  if (mode === "signedOut") {
    return (
      <main className="flex min-h-[100dvh] flex-col bg-baeruri-background px-4 py-3 text-baeruri-text sm:px-6 sm:py-6 min-[1024px]:py-5">
        <section className="mx-auto w-full max-w-lg flex-1 min-[1024px]:max-w-[1320px]" aria-live="polite">
          <header className="flex h-12 items-center min-[1024px]:h-14">
            <span className="baeruri-logo-crop baeruri-logo-crop-landing">
              <img src="/brand/baeruri-logo.png" alt="TEAM BAERURI" width="800" height="800" />
            </span>
          </header>

          <div className="min-[1024px]:mt-3 min-[1024px]:grid min-[1024px]:grid-cols-[minmax(0,clamp(520px,48vw,620px))_minmax(0,1fr)] min-[1024px]:items-start min-[1024px]:gap-10">
            <PromoPoster className="mt-2 min-[1024px]:mt-0" />

            <div className="min-[1024px]:max-w-2xl min-[1024px]:pt-8">
              <h1 className="sr-only min-[1024px]:hidden">TEAM BAERURI 서울 동북권 2030·40 여자복식 배드민턴 모임</h1>
              <div className="hidden px-1 pb-4 text-left min-[1024px]:block">
                <p className="text-sm font-semibold text-baeruri-pink-strong">TEAM BAERURI 팀 배루리</p>
                <h1 className="font-baeruri-display mt-3 break-keep text-[30px] leading-[1.35]"><span className="block">서울 동북권 2030·40</span><span className="block">여자복식 배드민턴 모임</span></h1>
                <p className="mt-4 break-keep text-[15px] leading-6 text-baeruri-secondary">가입 기준과 모임 안내는 포스터에서 확인해보세요.</p>
              </div>

              <p className="mt-3 break-keep text-center text-sm leading-6 text-baeruri-secondary min-[1024px]:hidden">
                {configured ? "함께하고 싶다면 카카오로 간단히 시작해보세요." : content.description}
              </p>

              {configured ? (
                <div className="mt-3 min-[1024px]:mt-0 min-[1024px]:border-t min-[1024px]:border-baeruri-border min-[1024px]:pt-5">
                  <Button type="button" onClick={runPrimary} disabled={working || !onPrimary} className="min-h-[52px] w-full !bg-kakao-yellow !text-kakao-text">
                    {working ? "잠시만요" : "카카오로 시작하기"}
                  </Button>
                  <p className="mt-4 hidden break-keep text-sm leading-6 text-baeruri-secondary min-[1024px]:block">카카오 로그인 후 가입 신청을 완료해주세요. 초대 게스트는 운영진에게 받은 정모별 공유 링크를 이용합니다.</p>
                </div>
              ) : (
                <p className="mt-2 hidden rounded-2xl bg-baeruri-pink-soft px-4 py-3 text-center text-sm leading-6 text-baeruri-secondary min-[1024px]:block">{content.description}</p>
              )}
            </div>
          </div>
        </section>
        <div className="mx-auto w-full max-w-lg min-[1024px]:max-w-[1320px]"><CopyrightFooter /></div>
      </main>
    );
  }

  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center bg-baeruri-background px-4 py-8 text-baeruri-text">
      <section className="w-full max-w-md" aria-live="polite">
        <Card className="rounded-[24px] shadow-sm">
          <CardContent className="p-6 text-center sm:p-8">
            <img src={content.image} alt={content.imageAlt} className="mx-auto h-24 w-24 object-contain" />
            <p className="mt-5 text-sm font-semibold text-baeruri-pink-strong">TEAM BAERURI</p>
            <h1 className="font-baeruri-display mt-2 break-keep text-[25px] leading-[1.35]">{content.title}</h1>
            <p className="mt-3 break-keep text-sm leading-6 text-baeruri-secondary">{content.description}</p>
            {content.primaryLabel ? (
              <Button type="button" onClick={runPrimary} disabled={working || !onPrimary} className="mt-6 w-full !bg-baeruri-pink-strong font-bold !text-white">
                {working ? "잠시만요" : content.primaryLabel}
              </Button>
            ) : null}
            {onSignOut ? <Button type="button" variant="outline" onClick={onSignOut} className="mt-3 w-full">로그아웃</Button> : null}
          </CardContent>
        </Card>
      </section>
      <div className="w-full max-w-md"><CopyrightFooter /></div>
    </main>
  );
}

function getContent(mode, configured, errorMessage) {
  if (mode === "loading") return { image: "/brand/baeruri-logo.png", imageAlt: "TEAM BAERURI", title: "로그인 상태를 확인하고 있어요", description: "잠시만 기다려주세요." };
  if (mode === "pending") return { image: "/brand/baeruri-bear.png", imageAlt: "TEAM BAERURI 곰돌이 캐릭터", title: "가입 신청이 완료되었어요 🏸", description: "운영진이 가입 정보를 확인하고 있어요. 승인 후 TEAM BAERURI 기능을 이용할 수 있습니다." };
  if (mode === "rejected") return { image: "/brand/baeruri-bear.png", imageAlt: "TEAM BAERURI 곰돌이 캐릭터", title: "가입 신청이 승인되지 않았어요", description: "필요한 경우 운영진에게 문의해주세요." };
  if (mode === "error") return { image: "/brand/baeruri-bear.png", imageAlt: "TEAM BAERURI 곰돌이 캐릭터", title: "회원 정보를 확인하지 못했어요", description: errorMessage || "잠시 후 다시 시도해주세요.", primaryLabel: "다시 확인" };
  return {
    image: "/brand/baeruri-logo.png",
    imageAlt: "TEAM BAERURI",
    title: "서울 동북권 여자복식 배드민턴 모임",
    description: configured ? "카카오 로그인 후 가입 정보를 작성하고 운영진 승인을 받아주세요." : "앱 연결 정보가 아직 설정되지 않았어요. 운영진에게 문의해주세요.",
    primaryLabel: configured ? "카카오로 시작하기" : null,
  };
}
