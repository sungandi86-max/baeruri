# 회원 자율 휴식·운동 종료 / 희망 파트너 통합 후보

2026-11-04. 구현·로컬 검증 완료, 운영 적용 **CONDITIONAL**. 실제 PostgreSQL/RLS/동시성 검증 전 배포 불가.

## 기준과 보호 범위

- 운영 main 및 기능 브랜치 HEAD: `2b37b17c2610a6dd4e3f012e614b3e701d8e5118`. 날짜 필터 13건 회귀 포함.
- 작업: `codex/preferred-partner`, 운영 main에서 분리한 독립 worktree. 이전 희망 파트너 미커밋 구현에 연동했다. 기존 제품 통합 worktree/merge, QA 저장소와 snapshot은 수정하지 않았다.
- QA-4E HOLD 유지. Actions/Gate A/B/C, Docker, DB, SQL 실행 없음. migration 후보 작성만 수행했다.
- commit/push/main 병합/운영 배포 없음. 설치 없이 기존 의존성으로 실행했다.

## 실제 앱 경로

- `AttendanceManage` → `manage_member_attendance` RPC가 현장 출석을 `attendance.checked_in`으로 저장한다. 게스트도 이 행을 생성한다. `attended_at`만으로 현장 출석을 추측하지 않는다.
- 게스트 자격: 기존 RPC와 같이 approved/attended 또는 selected + confirmed_at, 승인·활성 member를 요구한다. 확정되지 않은 게스트는 제외한다.
- `useCourt` → 실제 `drawEngine.makeNext`(기존 점수/공정성 계산 유지) → `createGameActions` → `useCourtMatches`.
- 현재 main은 기존 직접 court_matches mutation 경로다. 미래 UI/서버 통합 snapshot의 mutation_version/RPC를 가져오거나 교체하지 않았다.

## 데이터와 동작

`meeting_participation`은 `(meeting_id, member_id)` PK, state, return_requested, version, updated_at을 저장한다. 상태는 ACTIVE/RESTING/FINISHED_TODAY. 행이 없으면 논리적으로 ACTIVE지만, 실제 현장 출석이 확인되어야 편성 가능하다. 다른 정모 상태에는 영향을 주지 않는다.

- 본인만 `set_my_meeting_participation`으로 변경. 호출자 ID는 auth에서 도출하며 클라이언트가 대리 회원 ID를 보내지 않는다.
- ACTIVE→RESTING/FINISHED, RESTING→ACTIVE/FINISHED 지원. 종료 확인 UI 제공.
- waiting/playing 확정 경기의 선수는 모든 변경을 거절한다. 경기 자동 취소/삭제/임의 종료를 하지 않는다. 운영진의 기존 취소·교체 절차를 안내한다.
- RESTING→ACTIVE는 기존 queue 행을 제거한 뒤 max(queue_position)+1, joined_at=now()로 마지막에 합류한다. ACTIVE no-op은 순서를 바꾸지 않는다.
- FINISHED→ACTIVE 요청은 FINISHED 유지 + return_requested=true. 운영진 승인 전 신규 후보에서 제외한다.
- `approve_meeting_participation_return`은 기존 queue pause/resume에 쓰는 attendance_manage 권한만 재사용한다. 회원이 요청한 FINISHED 상태의 정확한 버전만 승인하며 임의 상태 변경 기능은 추가하지 않았다. 출석/배정/오늘 날짜를 재검사하고 대기열 마지막에 넣는다.
- 마감/취소/종료 정모 및 서울 기준 오늘이 아닌 정모의 상태 변경/복귀 승인을 거절한다.
- 저장 ACK 전 성공 표시하지 않는다. 응답 실패는 성공으로 간주하지 않고 조회로 재확인한다. 저장 성공 후 재조회 실패는 두 결과를 구분해 안내한다. 자동 재시도 없음.

## 자동 대진 및 희망 파트너

신규 후보 = 현장 출석 + ACTIVE + 원격 waiting queue + 기존 waiting/playing 경기 미배정. queue/참여 상태 조회 실패나 참여 상태 Realtime 연결 미확인/단절 시 신규 추천 후보를 비운다. 대기열 채널만 단절된 경우에는 마지막 원격 queue가 유지될 수 있으므로 서버 재검사와 별도로 실제 재연결 검증이 필요하다. 기존 확정 경기 표시는 보존하고 시작 시 서버 trigger가 재검사한다.

희망 파트너 계획에도 같은 ACTIVE/출석 집합을 넣는다. 파트너가 휴식·종료·미출석이면 우선 요청만 제외하고 신청자의 일반 후보 자격은 유지한다. 복귀하면 기존 이력으로 남은 상한을 계산한다. 대기/진행/완료 경기 집계, 취소 제외, 경기 ID 중복 제거, 팀 A/B 독립, 정모별 최대 3회 규칙은 유지했다. 요청 없는 일반 대진의 파트너 정책은 바꾸지 않았다.

회원 게임 화면과 운영진 게임 화면에 본인 패널을 제공한다. 운영진 집계는 ACTIVE/RESTING/FINISHED/미출석을 구분하며 실제 신규 추천 후보 수를 별도로 표시한다. 기존 `MemberGameStatus`도 canonical 상태를 사용한다.

## 신규 서버 후보와 보안

기존 원본 54개 migration은 수정하지 않았다. 새 기능 후보 4개를 순서대로 검토해야 한다:

1. `20261104100000_add_meeting_partner_requests.sql`: 희망 요청/RLS/조회·저장/공통 meeting 잠금.
2. `20261104101000_guard_preferred_partner_matches.sql`: 기존 경기 mutation 검사 + 새 자동 생성 RPC.
3. `20261104102000_add_member_participation.sql`: 참여 상태/RLS/본인 RPC/조회 RPC/출석 helper/신규 경기 trigger/Realtime publication.
4. `20261104103000_approve_participation_return.sql`: 제한된 운영진 복귀 승인.

참여 테이블은 authenticated에 SELECT만 부여하며 RLS는 본인 또는 attendance_manage 운영진이다. 모든 변경은 security definer RPC(빈 search_path, auth 검사, meeting 행 잠금, version CAS)를 통한다. 직접 authenticated DML은 허용하지 않는다. 경기 trigger는 신규 waiting/playing 편성과 waiting→playing 시작·선수 교체 시 ACTIVE/현장 출석을 검사한다. 기존 종료/취소/기록은 변경하지 않는다.

Realtime은 참여 상태/attendance/guest_applications/court_matches 변경 시 재조회한다. 재연결·focus·화면 복귀 때도 재조회한다. 이전 정모의 늦은 응답·subscription 콜백과 중복 저장을 차단한다. 실제 두 기기의 이벤트 전달은 아직 검증하지 않았다.

## 실행 결과

| 검증 | 결과 | 수준 |
|---|---|---|
| 지정 Node 테스트 8개 파일 | 92 PASS / 0 FAIL / 0 SKIP | 순수 로직·실제 엔진·모의 서비스·SQL 문자열 계약 |
| 날짜 필터 | 13 PASS (위 92에 포함) | 기존 회귀 |
| 참여 전환/출석/예약 보호/후보 필터/희망 파트너 | PASS | 순수 로직 + 모의 API |
| 20명 2코트 30라운드 | 60경기, 중복 선수·비ACTIVE/미출석 배정 0 | 실제 엔진 + 모의 상태/경기 완료 |
| 20명 3코트 30라운드 | 90경기, 중복 선수·비ACTIVE/미출석 배정 0 | 실제 엔진 + 모의 상태/경기 완료 |
| 실제 React 화면 조작 | 12 PASS | 모의 API, 실제 제품 컴포넌트·hook |
| 회원·운영진 5개 폭 | 10화면 PASS, 가로 넘침 0, 버튼 48–50px | 360/390/430/768/1440px |
| Production build | PASS | 기존 큰 chunk 경고 유지 |
| JS 문법·diff whitespace·보안 패턴 | PASS 범위별 별도 로그 | 설치 없는 정적 검사 |
| 실제 SQL 파싱/컴파일·RLS·본인 외 변경 차단 | NOT RUN | 실제 PostgreSQL 필요 |
| 휴식/취소/경기 생성·운영진 동시 생성 | NOT RUN | 독립 실제 세션 필요 |
| 실제 Auth·두 사용자 Realtime·결과 영속화·통계 재로딩 | NOT RUN | 격리 통합 환경 필요 |
| 실제 게스트 신청/승인·정원 대기·서버/Legacy 통합 E2E | NOT RUN | 기존 관련 소스/일부 모의 회귀만 확인 |

92개를 전체 서버 안전성 PASS로 해석하면 안 된다. SQL 테스트는 텍스트 검사이며 실행 증거가 아니다. 대진 30라운드 테스트는 실제 DB 완료 RPC를 호출하지 않는다.

로컬 실행 명령:

```powershell
node --test tests/meetingAvailability.test.mjs tests/preferredPartners.test.mjs tests/preferredDraw.test.mjs tests/meetingPartnersService.test.mjs tests/preferredPartnerSqlContract.test.mjs tests/preferredGameActions.test.mjs tests/participation.test.mjs tests/participationContract.test.mjs
node node_modules/vite/bin/vite.js build
git diff --check
```

화면 재현은 로컬 Vite에서 `/tests/ui/participation.html` 사용. API/회원 20명은 합성이고 테스트 페이지는 제품 route가 아니다. 휴식→복귀→종료 확인 취소→종료→복귀 요청→운영진 승인, 예약 보호 전환, 통신 실패, 미출석 회원18, 휴식 회원19 종료, B 정모 전환 후 이전 A 연결 지연을 조작했다. CSP가 외부 API 연결을 허용하지 않는다.

로컬 증거(미추적·미게시): `.omo/participation/tests.log`, `build.log`, `browser-checks.json`, `screenshots/` 10장. 이는 다른 PC에 이전 완료된 증거가 아니다.

## 운영 적용 전 차단 항목

1. 승인된 격리 PostgreSQL에서 네 후보 컴파일·RLS·권한·동시성·롤백 테스트가 필요하다. 운영 DB에 직접 적용하지 않는다.
2. 기존 child-row→meeting 잠금과 새 meeting→queue 잠금 순서의 교착 가능성이 있다. SQLSTATE 40P01/40001은 오류로 안내하고 자동 재시도하지 않는다. 실제 롤백/다른 세션 진행/회원 복구를 확인하기 전 동시성 안전을 선언하지 않는다.
3. 실제 Auth/Realtime와 기존 참석/게스트/정원/기록·통계, 모바일 전체 회원 동선을 격리 환경에서 검증해야 한다.
4. 사용자 상태 버튼은 미래/지난 정모에서도 조회될 수 있으나 변경은 서버가 오늘 정모로 제한한다. 운영 적용 시 일정 선택 UX까지 통합 확인한다.
5. 향후 UI/서버 통합 시 기존 mutation_version/RPC와 두 기능을 다시 연결하고 날짜 필터 긴급 수정이 빠지지 않도록 재검증한다. QA-4E snapshot은 날짜 필터 이전 버전이다.
6. 클라이언트만 먼저 배포하면 미존재 RPC 때문에 추천이 안전하게 중단된다. 별도 승인된 서버/클라이언트 적용 순서와 rollback 계획이 필요하다.

운영 DB·main·Vercel 적용은 별도 승인 사항이다.

## 변경 파일 목록 (희망 파트너 포함 전체 37개)

- src/components/layout/AppScreenRouter.jsx
- src/components/screens/AttendanceManage.jsx
- src/components/screens/LiveCourt/DrawRecommend.jsx
- src/components/screens/LiveCourt/MemberGameStatus.jsx
- src/components/screens/LiveCourt/index.jsx
- src/components/screens/PollView.jsx
- src/hooks/court/createGameActions.js
- src/hooks/useCourt.js
- src/hooks/useCourtMatches.js
- src/utils/drawEngine.js
- docs/member-participation-implementation.md
- docs/preferred-partner-implementation.md
- src/components/ui/ParticipationPanel.jsx
- src/components/ui/PreferredPartnerField.jsx
- src/components/ui/PreferredPartnerRequests.jsx
- src/hooks/useMeetingPartners.js
- src/hooks/useParticipation.js
- src/services/meetingPartners.js
- src/services/participation.js
- src/utils/participation.js
- src/utils/preferredPartners.js
- supabase/migrations/20261104100000_add_meeting_partner_requests.sql
- supabase/migrations/20261104101000_guard_preferred_partner_matches.sql
- supabase/migrations/20261104102000_add_member_participation.sql
- supabase/migrations/20261104103000_approve_participation_return.sql
- tests/helpers/loadPure.mjs
- tests/meetingPartnersService.test.mjs
- tests/participation.test.mjs
- tests/participationContract.test.mjs
- tests/preferredDraw.test.mjs
- tests/preferredGameActions.test.mjs
- tests/preferredPartnerSqlContract.test.mjs
- tests/preferredPartners.test.mjs
- tests/ui/participation.html
- tests/ui/participation.jsx
- tests/ui/preferred-partner.html
- tests/ui/preferred-partner.jsx

보안 검사: 변경 파일 37개 전체의 토큰·JWT·개인키·전화번호·주민번호 패턴 0건. 전문 secret scanner가 없어 패턴 검사와 수동 검토만 수행했으며 완전한 탐지를 보장하지 않는다. .env 파일은 반입하지 않았고 합성 UI 캡처만 보존했다. 원본 migration 54개는 Git 정규화 내용 기준 모두 동일하다(Windows CRLF 차이와 구분).
