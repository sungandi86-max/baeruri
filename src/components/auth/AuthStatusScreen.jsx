import React, { useState } from "react";
import { Button } from "../ui/Button";
import { Card, CardContent } from "../ui/Card";

export function AuthStatusScreen({ mode, configured = true, errorMessage = "", onPrimary, onSignOut }) {
  const [working, setWorking] = useState(false);
  const content = getContent(mode, configured, errorMessage);
  const runPrimary = async () => {
    if (!onPrimary || working) return;
    setWorking(true);
    try { await onPrimary(); }
    finally { setWorking(false); }
  };

  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-baeruri-background px-4 py-8 text-baeruri-text">
      <section className="w-full max-w-md" aria-live="polite">
        <Card className="rounded-[24px] shadow-sm">
          <CardContent className="p-6 text-center sm:p-8">
            <img src={content.image} alt={content.imageAlt} className="mx-auto h-24 w-24 object-contain" />
            <p className="mt-5 text-sm font-semibold text-baeruri-pink-strong">TEAM BAERURI</p>
            <h1 className="font-baeruri-display mt-2 break-keep text-[25px] leading-[1.35]">{content.title}</h1>
            <p className="mt-3 break-keep text-sm leading-6 text-baeruri-secondary">{content.description}</p>
            {content.primaryLabel ? (
              <Button type="button" onClick={runPrimary} disabled={working || !onPrimary} className={`mt-6 w-full font-bold ${mode === "signedOut" ? "!bg-kakao-yellow !text-kakao-text" : "!bg-baeruri-pink-strong !text-white"}`}>
                {working ? "잠시만요" : content.primaryLabel}
              </Button>
            ) : null}
            {onSignOut ? <Button type="button" variant="outline" onClick={onSignOut} className="mt-3 w-full">로그아웃</Button> : null}
          </CardContent>
        </Card>
      </section>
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
