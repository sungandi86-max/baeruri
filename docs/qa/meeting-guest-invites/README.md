# Issue #2 — 정모 한정 게스트 초대

## 기준과 범위

- Issue: https://github.com/sungandi86-max/baeruri/issues/2
- 실제 Production / 개발 기준: `58190bc7357348589c3deb065c6eef74a27dddb6`, `codex/field-sync-refresh-single-row-20261107`.
- 기존 main `2b37b17…`는 오래된 상태이므로 기준으로 사용하지 않음. Draft PR도 최신 제품 브랜치에 대해 작성함.
- QA 저장소 최신 전용 브랜치 `codex/cloud-urgent-results-qa-20261107`: `981a592ed00ed9bb3bed090eb9e7dffb66d2b910` 확인. 기존 checkpoint를 이번 기능의 PASS로 간주하거나 Actions를 실행하지 않음.
- Supabase 운영 프로젝트는 버전·migration·RLS·함수·확장 메타데이터만 읽음. 개인 데이터 조회, DML/DDL, migration 적용, 배포, main 병합 없음.
- 최초 검증 SHA 기준은 운영 PostgreSQL 17.6 / 이력 76개, 제품 소스 68개였다. 후속 배포 준비에서 기존 8개 소스를 복원했고, PR #4의 `20261110153308`도 이미 적용된 77번째 이력으로 보존한다. 현재 소스는 적용 이력 77개와 신규 pending 1개, 총 78개다. 검증 fixture는 대조용으로 보존하고 runner가 각 version을 한 번만 실행한다. [최종 준비 보고서](../../release/pr3/README.md)와 [대조 증빙](source-reconciliation.json)을 참조한다. 운영 이력/데이터는 변경하지 않았다.

## 동작과 권한

운영진의 실제 `attendance_manage` 권한으로 초대 생성/철회/재발급. 256비트 토큰을 생성하고 DB에는 SHA-256만 저장한다. 발급 화면 메모리에서 한 번만 원문을 보여주며 새로고침 후 복구하지 않는다. 한 링크는 카카오 계정 한 명에게 귀속된다. 기본 만료는 KST 정모 종료이며 짧은 만료도 RPC에서 지원한다. 취소·종료·만료·철회를 모든 token RPC 호출 때 다시 검사한다.

`/guest/invite/:token`은 정식 회원 가입 화면을 거치지 않는다. 기존 Kakao OAuth를 그대로 쓰고, 엄격히 허용한 동일 출처 초대 경로만 redirectTo로 전달한다. 승인 회원은 기존 앱으로 안내하고 회원 유형·역할을 변경하지 않는다. 브라우저 Referrer는 전송하지 않는다.

게스트 자격은 `(auth.uid(), meeting_id)` admission에 저장한다. 기존 FK 기반 게스트 선정·비용·출석·대진 엔진과 연결하기 위해 **Auth와 연결되지 않은 정모별 members projection**을 만든다. 이 row는 엔진 호환용 approved guest이며 앱 계정이 아니다. Auth ID 없음, 정모 범위, guest 유형, member role, 관리 권한 false를 제약으로 고정한다. `is_approved_member()`, `current_member_id()`, 관리 권한은 게스트에게 부여되지 않는다. 실제 생년월일/출생연도를 만들지 않고 입력한 연령대만 보관한다.

모든 public table에 외부 게스트용 restrictive RLS를 추가한다. 전체 정모의 익명 조회는 최소 token preview RPC로 대체한다. 자격 원장은 직접 조회할 수 없고 내부 helper schema의 USAGE/EXECUTE도 철회한다. RPC는 고정 search_path와 호출자 UID/서버 권한 확인을 사용한다. 기존 내부 fee resolver·queue normalization의 직접 EXECUTE를 회수하되 기존 definer 업무 RPC의 호출은 유지한다. 기존 개인정보 member directory는 정모 한정 projection을 일반 회원 전체 명단에 공개하지 않으며, 운영진과 해당 정모 당일 참석자에게 필요한 경기 표시만 허용한다.

신청은 기존 `guest_applications`의 waiting으로 저장한다. 기존 batch selection → selected/예약석 → 기존 입금 확인 → confirmed attendance → 체크인 → 대기열 → 기존 자동·자유대진을 재사용한다. 대기 신청 취소도 기존 pending/waiting 정책만 허용한다. 선정 이후 취소/환불은 기존 운영진 절차를 따른다. 재시도는 profile/fee/decision을 초기화하지 않는다. 사용한 링크 재발급은 동일 admission을 새 링크에 옮기고 이전 링크를 철회한다. 다른 초대를 갖고 있어도 자동으로 참가 자격이 생기지 않는다.

게스트 조회는 본인 신청·입금/출석 상태와, 본인이 포함된 현재 waiting/playing 코트만 반환한다. 후속 개인정보 보완에서 다른 게스트의 이름·급수는 서버에서 마스킹하고 필요한 정식 회원 코트 표시만 유지한다. [최신 개인정보 표적 검증](../../release/pr3/privacy-review.md)을 참조한다. 회원 명단·다른 정모·다른 게스트·과거 경기·통계는 반환하지 않는다. 기록은 삭제하지 않으며 종료/철회 후 게스트 접근은 즉시 거부한다. 보관 정보는 이름·성별·급수·연령대·Auth 연결과 기존 업무 기록뿐이다. 운영자 조회 이외의 사용 및 구체적인 보관 기간/익명화 일정은 운영 정책 승인 대상이며 자동 삭제 job을 만들지 않았다.

## 실제 검증

| 검증 | 결과 |
|---|---|
| PostgreSQL 17.11, network=none, 미공개 포트, 읽기 전용 컨테이너 | PASS |
| 기존 68 + 운영 추가 8 + 신규 1 migration SQL 적용 | PASS |
| SQL/RPC 보안·선정·결제·출석·경기 lifecycle 48 assertions | PASS |
| RLS·ACL·search_path 카탈로그 7 assertions | PASS |
| 두 계정이 한 링크 경합 / 한 계정 중복 탭 경합 2종 | PASS (하나의 application/projection, 부분 저장 없음) |
| 실제 PostgREST HTTP preview·직접 table/RPC 거부·격리 13 checks | PASS |
| 관련 Node 테스트 (redirect, 기존 정원·DML·경기 모드·참여·클라이언트 계약) 30건 | PASS |
| Vite build | PASS (기존 chunk-size / module-type 경고) |
| Chromium 360/390/430/768/1280/1440px, 가로 overflow 없음 | PASS |
| 로그인 복귀 전달·신청/취소·만료 시 개인정보 제거·기존 회원 안내·운영진 발급/철회/재발급 합성 GUI | PASS |
| 실제 카카오 서비스 로그인/콜백 왕복 | NOT RUN |
| 운영 migration / main merge / Vercel Production | NOT RUN |

DB 테스트의 auth.users/identities와 JWT는 전부 합성이다. PostgREST는 network=none DB 컨테이너의 네트워크 namespace만 공유한다. 실제 Supabase Auth/Storage/pg_cron/pg_net 서비스는 실행하지 않으며 해당 플랫폼 함수만 fixture로 대체했다. 업무 SQL·RLS·트리거는 원문을 실행했다. 과거 소스의 중복 push index를 테스트 fixture에서 제거 후 원문으로 다시 만들었고, 검증 조건이나 비즈니스 migration은 생략하지 않았다. 테스트용 컨테이너는 고유 이름 및 `baeruri.qa=issue2` 라벨을 확인해 정리했다.

## 재현

Docker에 runner에서 고정한 PostgreSQL 17.11 / PostgREST v13.0.8 digest가 필요하다.

```bash
python3 tests/guest-invites/run.py
python3 tests/guest-invites/concurrency.py
python3 tests/guest-invites/rest.py
python3 tests/guest-invites/cleanup.py
node --test tests/guestInviteRoute.test.mjs tests/guestReservedSeatCapacity.test.mjs tests/attendanceDirectDmlContract.test.mjs tests/courtModeBoundary.test.mjs tests/participationContract.test.mjs tests/clientCompatibility.test.mjs
npm run build
npm run dev -- --host 127.0.0.1 --port 4194
# 별도 터미널, QA 환경의 Playwright/Chromium 사용
node tests/browser/meeting-guest-invite.cjs
```

[390px 신청 화면](guest-form-390.png) · [390px 운영진 화면](operator-390.png). 나머지 해상도 캡처도 이 폴더에 보관한다. 합성 데이터이며 운영 개인정보나 실제 초대 토큰은 없다.

## 배포 전 조건 / 적용 순서 (미실행)

1. 기존 8개와 `20261110153308` 소스 정합성 확인 완료. 운영 적용 직전 이력을 다시 대조하고 기존 77개를 재적용하지 않는다. 현재 미적용은 신규 1개뿐이다.
2. 이 Draft PR을 검토하고 운영 적용을 별도 승인한다. 보관/익명화 정책도 확정한다.
3. 검증된 운영 백업과 복구 경로를 확인하고 **신규 `20261110235405_meeting_guest_invitations.sql` 한 개만 트랜잭션으로 적용**한다. 기존 행 삭제·초기화·일괄 역할 변환은 없다. RLS 변경을 함께 커밋한다.
4. Supabase OAuth Redirect allow list에 배포 출처의 `/guest/invite/*`가 허용되는지 확인한다. 기존 Kakao provider/callback과 로그인 scope를 유지한다. 아직 설정을 조회·변경하지 않았으므로 현재 허용 여부는 미확인이다.
5. 이후 승인된 프런트를 배포하고 별도 게스트 계정으로 실제 Kakao 왕복·운영진 선정·입금·체크인·본인 코트 조회·철회 거부를 확인한다. 실제 개인정보를 QA artifact에 담지 않는다.
6. 실패 시 새 초대 발급을 중단하고 활성 링크를 운영 RPC로 철회한다. 프런트는 이전 Production으로 복귀 가능하다. 추가된 테이블/columns와 기존 결제·출석·경기 기록을 삭제하지 않으며, RLS/권한 보호도 유지한다. 이전 JWT가 정모 자격을 확대하지 않는다.

Supabase 최신 문서는 MCP로 Kakao 및 RLS 안내를 확인했다. changelog.md 직접 조회는 환경의 HTTP 403 제한으로 완료하지 못했다. 운영 advisor를 로컬 검증 대신 PASS로 인용하지 않는다.
