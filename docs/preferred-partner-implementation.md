# 희망 파트너 자동 대진 구현 및 검증

판정: **CONDITIONAL — 로컬 구현·모의 검증 완료, 실제 PostgreSQL 검증 및 운영 적용 미승인**.

## 기준과 작업 보호

- 브랜치 `codex/preferred-partner`, 기준 HEAD `2b37b17c2610a6dd4e3f012e614b3e701d8e5118`.
- 날짜 필터 긴급 수정 포함. `meetingAvailability.js` 및 기존 13개 테스트는 변경하지 않았다.
- 운영 main 및 기존 통합 worktree/merge, QA 저장소와 제품 snapshot은 변경하지 않았다. commit/push/병합/배포 없음.
- QA-4E HOLD. Run `41803841114`, attempt 1은 제품 checkout 인증 오류(exit128/terminal prompts disabled)로 종료. cleanup도 PRODUCT_SHA_MISMATCH로 실패. DB/egress/migration/browser는 NOT RUN. 임시 승인 변수 두 개 삭제 확인. 추가 실행 없음.
- QA `08c4c64d0c3eee407dadbbbafa14f97fee4bdb8c`, 제품 snapshot `76b3e515ba460c8ad26fc6c20517f3c550321692` (tree `c5139a02498654a25efdce258500253ad21b488a`) 보존. snapshot은 날짜 필터를 포함한 최종 통합본 검증이 아니다.

## 실제 코드 및 데이터 구조

`src/utils/drawEngine.js:makeNext`가 기존 대진 엔진이다. 대기열 앞 10명에서 4인 조합을 만들고 급수 차이, 최근 파트너/상대, 직전 경기, 순서 및 대기 시간을 기존 가중 점수로 평가한다. 기존 운영진 파트너 조합은 별도의 localStorage 자료이며 새 회원 희망 요청과 혼합 저장하지 않는다.

`useCourt` → `createGameActions` → `useCourtMatches` → `services/courtMatches.js`가 실제 운영 경기 경로다. **이 기준 main은 경기 생성/시작/완료/교체가 직접 테이블 insert/update이며 최신 snapshot의 mutation_version/8인자 완료 RPC가 아직 없다.** 그 미완료 통합 코드는 반입하지 않았다. 완료 결과·통계 코드와 기존 경기 기록 표시는 유지했다.

참석은 `attendance.attendance_type`의 attending/waiting/absent/cancelled, 회원은 UUID `members.id`, 활성·가입 승인과 sponsor/non_sponsor/guest 구분을 사용한다. 게스트는 별도 `guest_applications` 승인 상태를 사용한다.

## 회원과 운영진 UI

- PollView에 선택형 희망 파트너 필드 추가. 기존 비고·참석·정원·승인 경로는 유지한다. 비고 이름을 파싱하지 않는다.
- 이름·급수·회원 ID 검색, 본인 제외, 동명이인 식별을 위한 고유 ID 접미사 표시(충돌 시 길이 확대), 선택 후 전체 ID 표시.
- 일반 회원 attending/waiting 신청자와 승인된 등록 게스트가 대상이다. 아직 waiting인 상대는 확정 전 안내. 요청자는 기존 정모 신청 자격과 동일하게 sponsor/non_sponsor만 허용한다.
- 참석 신청 후 요청을 별도 저장한다. 선택 미사용 가능. 기존 요청 변경/취소 지원. 파트너 참석 취소 시 저장 차단/변경 안내, 요청 취소 가능.
- 최대 3게임은 보장이 아님을 명시한다. 운영진 참석 관리에 요청·ID·횟수 표시, 추천 화면에 반영/불참·배정 불가/상한 도달/조건 불충족 표시.
- localStorage에 새 요청을 확정 저장하지 않는다. 서버 조회 실패 시 요청 저장·새 자동 경기 생성은 거부한다. 기존 Legacy 데이터를 서버 요청으로 대체 사용하지 않는다.

## 우선순위와 3게임 계산

- `preferredPartners.js`가 상호 → 일방 → 기존 일반 대진 순서로 요청을 정리한다. 충돌은 기존 경기 참여 수, 대기열 순위, 정렬된 ID로 결정적으로 처리한다.
- 일반 대진 점수 공식 및 앞 10명 공정성 창은 유지한다. 창 밖 요청을 위해 무조건 줄을 건너뛰지 않는다. 조건이 불가능하면 기존 일반 대진으로 대체한다.
- 같은 정모의 court_matches 전체 이력에서 waiting/playing/finished를 집계하고 cancelled는 제외한다. PK/동일 ID 중복 제거, A/B 팀 반전 동일 취급. 과거 완료 이력도 포함한다.
- 현재 활성 희망 조합이 이미 3회이면 그 조합을 추가 추천 후보에서 제외한다. 서버 trigger에서도 동일 이력으로 재검사한다. 취소/변경 후 다시 원래 상대를 선택해도 이력은 초기화하지 않는다.
- 요청이 없는 조합의 기존 일반 대진에 전역 3회 상한은 새로 적용하지 않았다. 요청 취소 시 일반 대진 정책으로 돌아간다.

## 신규 migration 후보 — 미적용

1. `20261104100000_add_meeting_partner_requests.sql`
   - `(meeting_id, requester_id)` PK, partner_id, request_version, updated_at. partner null은 취소 tombstone.
   - RLS: 본인 요청 또는 attendance_manage 권한 운영진 조회. authenticated 직접 요청 DML 금지. SECURITY DEFINER RPC는 auth 회원 ID를 직접 사용한다.
   - `get_meeting_partner_context`, `set_meeting_partner_request`, 비공개 이력 집계/revision 함수.
   - 본인 수정 CAS, NULL expected_version 거부, 동일 정모의 신청 상태·서울 날짜·마감 검사. 일반 회원에게는 자신의 revision만, 운영진에게만 전체 요청 revision 제공.
   - 참석·대기열·게스트 신청 변경의 동일 정모 행 잠금 및 자기 참석 취소 시 자기 희망 요청 취소. 새 요청 테이블만 Realtime publication 추가.
2. `20261104101000_guard_preferred_partner_matches.sql`
   - 새 자동 생성 RPC `create_preferred_partner_match`: 정모 잠금, 운영진 권한, 최신 요청 revision, 정원 코트 수, 유효한 서로 다른 4명, 최신 대기·참석/게스트 승인 재검사. 경기 번호를 잠금 내 계산한다.
   - court_matches trigger에서 active 선수/코트 충돌·희망 조합 상한·현재 참여 자격·권한을 재검사한다. 기존 court RLS와 함수/버전 필드는 제거하지 않는다.
   - 권한 없는 요청자/다른 회원 수정 허용 없음. 기존 운영 migrations 수정 없음. migration 실행 없음.

## 검증 수준과 결과

`node --test tests/*.test.mjs`: **71 PASS / 0 FAIL / 0 SKIP**.

- 날짜 필터 13개 유지.
- 이력 집계·우선순위·동명이인·취소/타 정모 제외 helper.
- 실제 makeNext 재사용: 8/12/16/20명 × 2/3코트 일반 대진의 원본 SHA 결과 동일, 혼복/성별무관/초보 지원/기존 운영진 요청 결과 동일.
- 실제 엔진의 1~3회 우선 편성, 4번째 조합 제외, 대기 예약·중복 이력, 상호/일방, 창 밖 요청/대체 대진, 20명 2/3코트 중복 선수·코트 방지, 30라운드 상한 검사.
- 실제 game action + 모의 서버: revision 전달, 서버 거절 시 상태 보존, context 미확인 시 Legacy 우회 거부, 기존 시작/종료(A/B/무기록) 동작.
- RPC mock: 정확한 ID·취소 null·CAS 전달, 정제된 실패 안내. SQL 테스트는 텍스트 계약 검사이며 SQL 컴파일·실제 RLS 증명이 아니다.

`npm run build`: PASS. 기존 모듈 형식/번들 크기 경고 유지. `git diff --check`: PASS.

실제 React 컴포넌트 + 모의 서버 브라우저:
- 검색·동명이인·본인 제외·확정 전 안내·저장/변경/취소 PASS.
- 선택 파트너 참석 취소 시 새 저장 거부/요청 취소 가능 PASS.
- 실제 useMeetingPartners hook의 A 저장 대기 → B 전환 → A 실패에서 B READY 유지, 이전 A fetch 추가 없음 PASS.
- 회원/운영진 화면 각각 360/390/430/768/1440px: 가로 넘침 없음, 선택 48px, 한국어/ID 읽기 및 반영 표시 PASS. 실기기 NOT RUN.

**NOT RUN:** 실제 Auth/Supabase/RLS/RPC, SQL 파싱·컴파일·migration, 여러 운영진의 독립 PostgreSQL 세션, Realtime 두 기기, 실제 게스트 승인, 서버 경기 결과/통계 영속화 및 reload 통합 E2E. 기존 원본의 알려진 동시성/로컬 상태 결함이 이번 기능으로 모두 해결됐다는 의미가 아니다.

## 운영 적용 전 차단 조건

- 격리된 PostgreSQL에서 후보 SQL을 적용·컴파일한 뒤 소유권/RLS/권한 회수/NULL CAS/상호 요청/취소 경합/대기열 pause·삭제/게스트 승인 취소/동시 경기 생성/세 번째와 네 번째 경합/rollback을 검증해야 한다.
- 현재 child-row trigger 잠금과 기존 함수의 잠금 순서가 경합하면 deadlock(40P01)이 발생할 수 있다. DB의 안전한 rollback과 잔여 상태 보존을 실제로 검증해야 한다. 앱은 자동 재시도하지 않고 최신 상태 확인을 안내한다.
- 새 RPC 미적용 상태에서 이 클라이언트만 배포하면 자동 경기 시작이 차단될 수 있다. 검증 및 승인된 migration/클라이언트 배포 순서를 별도로 확정해야 한다.
- UI·서버 통합 snapshot의 mutation_version/RPC/Server-Legacy 구조와 합칠 때 새 RPC/trigger와 잠금·버전 계약을 다시 맞춰야 한다. 날짜 필터 commit 및 이 feature를 누락하지 않는다.
- QA-4E는 HOLD 유지. 재실행·코드 수정·운영 반영 승인으로 간주하지 않는다.

## 재현 명령과 로컬 증거

Node 22.23.3, 기존 package-lock 의존성 재사용. 패키지/Docker/DB 설치·기동 없음.

```powershell
node --test tests/*.test.mjs
npm run build
npm run dev -- --host 127.0.0.1 --port 4185 --strictPort
```

모의 UI 주소: `http://127.0.0.1:4185/tests/ui/preferred-partner.html`. CSP가 외부 connect를 허용하지 않는 합성 테스트 페이지이며 제품 라우터에는 등록하지 않았다.

`.omo/evidence/preferred-red.log`, `preferred-green.log`, `preferred-build.log`, `.omo/preferred-partner/mobile-metrics.json`, `screenshots/`는 로컬 ignored 증거다. 원격 보존 또는 다른 PC 인계 완료로 간주하지 않는다. 비밀값·개인정보는 패턴/수동 검사하며 전문 scanner 미설치에 따른 잔여 위험이 있다.
# 후속 통합 안내

이 문서의 71 PASS는 희망 파트너 단독 단계 결과다. 이후 회원 휴식·종료·복귀와 통합한 최신 구현/검증(92 PASS, 실제 DB NOT RUN)은 [회원 참여 상태 통합 보고서](member-participation-implementation.md)를 따른다. 새 migration 후보는 총 4개이며 원본 54개와 구분한다.
