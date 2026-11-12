import React, { useState } from "react";
import { Card, CardContent } from "../ui/Card";
import { Button } from "../ui/Button";
import { Badge } from "../ui/Badge";
import { EmptyState } from "../ui/EmptyState";
import { useLocalStorageState } from "../../hooks/useLocalStorage";
import { useToast } from "../../hooks/useToast";
import { getMemberDisplayName, hasRequiredMemberProfile } from "../../utils/identity";
import { formatReferralSource } from "../../constants/referrals";
import { getDatabaseMemberType, getLegacyMemberType } from "../../lib/memberAdapter";
import { supabase } from "../../lib/supabase";

const MEMBER_TYPES = ["게스트", "스폰", "미스폰"];
const APPROVABLE_MEMBER_TYPES = ["스폰", "미스폰"];

export function JoinRequests({ members, setMembers, supabaseRequests = null, supabaseLoading = false, supabaseError = "", onSupabaseRefresh, canMutate = true }) {
  const showToast = useToast();
  const [filter, setFilter] = useState("전체");
  const [approvalMemberTypes, setApprovalMemberTypes] = useState({});
  const [localRequests, setRequests] = useLocalStorageState("funcock-join-requests", []);
  const isSupabaseMode = Array.isArray(supabaseRequests);
  const requests = isSupabaseMode ? supabaseRequests.map(mapSupabaseRequest) : localRequests;

  const approve = async (request) => {
    if (!canMutate) return showToast("실제 회원관리 권한이 필요한 작업이에요.", "amber");
    const memberType = approvalMemberTypes[request.id] || (APPROVABLE_MEMBER_TYPES.includes(request.memberType) ? request.memberType : "스폰");
    if (!hasRequiredMemberProfile({ ...request, memberType }, { requireExtended: isSupabaseMode, requireReferral: isSupabaseMode }) || (isSupabaseMode && !request.avatar_path)) return showToast("사진·실명·생년월일·성별·급수·유입 경로·회원 유형을 확인해주세요", "amber");
    if (isSupabaseMode) {
      const { error } = await supabase.rpc("approve_member", { target_member_id: request.id, target_member_type: getDatabaseMemberType(memberType) });
      if (error) return showToast("가입 승인을 완료하지 못했어요. 권한과 연결 상태를 확인해주세요", "amber");
      await onSupabaseRefresh?.();
      showToast(`${getMemberDisplayName(request)} 승인 완료`, "green");
      return;
    }
    const exists = members.some((m) =>
      (request.nick && String(m.nick).trim().toLowerCase() === String(request.nick).trim().toLowerCase()) ||
      String(m.name).trim().toLowerCase() === String(request.name).trim().toLowerCase()
    );
    if (exists) return showToast("이미 등록된 회원입니다", "amber");

    setMembers((prev) => [
      {
        id: Date.now(),
        nick: String(request.nick || "").trim(),
        name: request.name.trim(),
        gender: request.gender || "여",
        birthYear: request.birthYear || request.birth,
        birth: request.birth || request.birthYear,
        level: request.level,
        profileImage: request.profileImage || request.avatarUrl || request.imageUrl || "",
        memberType,
        feeType: memberType,
        role: ["회원"],
        status: "활동중",
      },
      ...prev,
    ]);

    setRequests((prev) => prev.map((item) => item.id === request.id ? { ...item, memberType, status: "승인", approvedAt: new Date().toISOString() } : item));
    showToast(`${getMemberDisplayName(request)} 승인 완료`, "green");
  };

  const reject = async (request) => {
    if (!canMutate) return showToast("실제 회원관리 권한이 필요한 작업이에요.", "amber");
    if (isSupabaseMode) {
      const { error } = await supabase.rpc("reject_member", { target_member_id: request.id });
      if (error) return showToast("가입 거절을 처리하지 못했어요. 권한과 연결 상태를 확인해주세요", "amber");
      await onSupabaseRefresh?.();
      showToast(`${getMemberDisplayName(request)} 거절 처리`, "amber");
      return;
    }
    setRequests((prev) => prev.map((item) => item.id === request.id ? { ...item, status: "거절" } : item));
    showToast(`${getMemberDisplayName(request)} 거절 처리`, "amber");
  };

  const filteredRequests = requests.filter((request) => {
    if (filter === "전체") return true;
    return request.status === filter;
  });

  return (
    <div className="space-y-6">
      <section className="baeruri-panel p-5 sm:p-6">
        <p className="text-sm font-semibold text-baeruri-pink">회원 관리</p>
        <h1 className="font-baeruri-display mt-1 text-[24px]">가입 승인</h1>
        <p className="mt-2 break-keep text-sm text-baeruri-secondary">사진, 실명, 생년월일, 성별, 급수와 유입 경로를 확인하고 <span className="whitespace-nowrap">회원 유형을 지정합니다.</span></p>
        <dl className="mt-5 flex flex-wrap gap-x-6 gap-y-2 rounded-2xl bg-baeruri-background px-4 py-3 text-sm"><RequestSummary label="전체 신청" value={requests.length} /><RequestSummary label="대기" value={requests.filter((request) => request.status === "대기").length} /><RequestSummary label="승인" value={requests.filter((request) => request.status === "승인").length} /><RequestSummary label="거절" value={requests.filter((request) => request.status === "거절").length} /></dl>
      </section>

      <Card className="rounded-[24px] border-baeruri-border shadow-sm">
        <CardContent className="p-6">
          {!canMutate ? <p className="mb-4 rounded-2xl bg-baeruri-lavender px-4 py-3 text-xs leading-5 text-baeruri-secondary">QA 화면 미리보기입니다. 실제 회원관리 권한이 없어 승인·거절 작업은 비활성화됩니다.</p> : null}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              {["전체", "대기", "승인", "거절"].map((item) => (
                <Button
                  key={item}
                  onClick={() => setFilter(item)}
                  variant="outline"
                  className={`rounded-full ${filter === item ? "border-baeruri-pink bg-baeruri-pink-soft text-baeruri-pink" : ""}`}
                >
                  {item}
                </Button>
              ))}
            </div>
            {!isSupabaseMode && requests.length > 0 && (
              <Button
                variant="outline"
                className="rounded-full border-red-200 text-red-500 hover:bg-red-50"
                onClick={() => { if (window.confirm("가입 승인 대기 목록을 전체 삭제할까요?")) { setRequests([]); showToast("목록이 초기화되었습니다", "amber"); } }}
              >
                목록 초기화
              </Button>
            )}
          </div>

          <p className="text-sm font-semibold text-baeruri-pink">신청 목록</p>
          <h2 className="font-baeruri-display mb-4 text-xl">신규 가입 요청</h2>

          {supabaseLoading ? <p className="py-12 text-center text-sm text-baeruri-secondary">가입 승인 목록을 불러오고 있어요.</p> : supabaseError ? <p className="rounded-2xl bg-rose-50 px-4 py-4 text-sm font-semibold text-rose-700" role="alert">{supabaseError}</p> : filteredRequests.length === 0 ? (
            <EmptyState title="가입 신청이 없습니다" />
          ) : (
            <div className="space-y-3">
              {filteredRequests.map((request) => {
                const approvalMemberType = request.status === "승인" && MEMBER_TYPES.includes(request.memberType)
                  ? request.memberType
                  : approvalMemberTypes[request.id] || (APPROVABLE_MEMBER_TYPES.includes(request.memberType) ? request.memberType : "스폰");
                const canApprove = hasRequiredMemberProfile({ ...request, memberType: approvalMemberType }, { requireExtended: isSupabaseMode, requireReferral: isSupabaseMode }) && (!isSupabaseMode || Boolean(request.avatar_path));
                return (
                  <div key={request.id} className="rounded-2xl border border-baeruri-border p-5">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                      <div className="flex min-w-0 items-start gap-4">
                        <RequestPhoto request={request} />
                        <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <b className="text-lg">{request.name || "실명 누락"}</b>
                          <Badge tone={request.status === "승인" ? "green" : request.status === "거절" ? "red" : "amber"}>{request.status}</Badge>
                          <Badge tone="blue">{request.level}</Badge>
                        </div>
                        <p className="mt-2 break-keep text-sm text-baeruri-secondary">{request.birthDate || request.birthYear || request.birth || "생년월일 미입력"} · {request.gender === "female" || request.gender === "여" ? "여성" : request.gender === "male" || request.gender === "남" ? "남성" : "성별 미입력"} · 급수 {request.level || "미입력"}</p>
                        <p className="mt-1 break-keep text-xs text-baeruri-muted">신청일 {formatRequestDate(request.createdAt)}</p>
                        {isSupabaseMode ? <p className="mt-2 flex min-w-0 flex-col gap-0.5 text-sm text-baeruri-secondary sm:flex-row sm:items-baseline sm:gap-2"><span className="text-xs font-semibold text-baeruri-muted">유입 경로</span><strong className="break-keep font-semibold text-baeruri-text [overflow-wrap:anywhere]">{formatReferralSource(request.referralSource, request.referralSourceDetail)}</strong></p> : null}
                        {request.memo ? <p className="mt-1 break-keep text-sm text-baeruri-muted">{request.memo}</p> : null}
                        </div>
                      </div>

                      <div className="grid gap-2 sm:grid-cols-[minmax(140px,1fr)_auto_auto] lg:w-auto">
                        <label className="block">
                          <span className="mb-1.5 block text-xs font-semibold text-baeruri-secondary">회원 유형</span>
                          <select
                            aria-label={`${getMemberDisplayName(request)} 승인 회원 유형`}
                            value={approvalMemberType}
                            onChange={(event) => setApprovalMemberTypes((current) => ({ ...current, [request.id]: event.target.value }))}
                            disabled={request.status === "승인" || !canMutate}
                            className="baeruri-input w-full min-w-36 bg-white disabled:bg-baeruri-background disabled:text-baeruri-secondary"
                          >
                            {(request.status === "승인" && request.memberType === "게스트" ? MEMBER_TYPES : APPROVABLE_MEMBER_TYPES).map((type) => <option key={type}>{type}</option>)}
                          </select>
                        </label>
                        <Button
                          onClick={() => approve(request)}
                          disabled={request.status === "승인" || !canApprove || !canMutate}
                          className="min-h-12 self-end rounded-full bg-baeruri-pink text-white disabled:opacity-40"
                        >
                          승인
                        </Button>
                        <Button
                          onClick={() => reject(request)}
                          disabled={request.status === "거절" || request.status === "승인" || !canMutate}
                          variant="outline"
                          className="min-h-12 self-end rounded-full disabled:opacity-40"
                        >
                          거절
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function RequestSummary({ label, value }) { return <div className="flex items-center gap-1.5"><dt className="text-baeruri-secondary">{label}</dt><dd className="font-bold tabular-nums text-baeruri-text">{value}건</dd></div>; }

function RequestPhoto({ request }) {
  const image = request.profileImage || request.avatarUrl || request.imageUrl;
  if (image) return <img src={image} alt={`${request.name || "가입 신청자"} 사진`} width="72" height="72" className="h-16 w-16 shrink-0 rounded-2xl object-cover" />;
  return <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-baeruri-background text-xs font-semibold text-baeruri-muted">사진 없음</span>;
}

function mapSupabaseRequest(request) {
  return {
    ...request,
    birthDate: request.birth_date || "",
    birthYear: request.birth_date ? String(request.birth_date).slice(0, 4) : request.birth_year ? String(request.birth_year) : "",
    gender: request.gender || "",
    profileImage: request.avatarUrl || "",
    referralSource: request.referral_source || "",
    referralSourceDetail: request.referral_source_detail || "",
    memberType: request.member_type ? getLegacyMemberType(request.member_type) : "",
    status: request.approval_status === "pending" ? "대기" : request.approval_status === "approved" ? "승인" : "거절",
    createdAt: request.created_at,
  };
}

function formatRequestDate(value) {
  if (!value) return "미기록";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString("ko-KR", { year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
}
