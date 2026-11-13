# 정모 참가급수 저장 및 현장운영 이어받기 — 2026-11-13

판정: 구현 완료, 제한된 검증 완료. 운영 적용 전 실제 브라우저 및 전체 경기 흐름 검증 필요.

## 이어받은 상태

- GitHub `main`: `56752a3a2e628b284d725c623648af0258c9f4a6`.
- `feature/meeting-level-and-field-tabs-20261113`도 같은 SHA. 운영진 설정 UI가 있으나 `update_participant_level(uuid,text)`가 **members.level을 수정**하고 있었음.
- 현장운영 3개 영역/세로 대기열은 `feature/meeting-level-and-field-layout-20261113`, `3e1ce95b190e73f9117d30d8933918952412ec2b`에만 있었음. 해당 두 파일을 이어받음.
- 새 환경은 이전 로컬 작업본이 없는 빈 디렉터리였음. 따라서 이전 미커밋 변경의 존재/내용은 확인 불가. 기존 원격 브랜치는 변경하지 않음.
- Git 직접 복제 인증이 없어 연결된 GitHub로 커밋의 파일을 내려받음. 로컬 Git의 첫 커밋은 원격 SHA를 기록한 스냅샷이며 원격 이력과 동일한 커밋이 아님. 최종 GitHub 커밋은 원격 main을 실제 부모로 생성.
- 운영 DB를 읽기 전용으로 확인: attendance 참가급수 열 없음. 기존 참가급수 RPC는 프로필을 수정함.

## 구현

- 신청 화면: 정모별 S~F 선택 및 기존 신청의 참가급수 수정. 저장된 참가급수 우선, 이전 데이터는 프로필 급수 대체값.
- 참가급수는 `attendance.participant_level`에 저장. 회원 프로필을 수정하는 기존 클라이언트 경로 제거.
- 참가자 목록, 신청 현황, 참석관리, 대기열, 자동 점수/편성, 자유대진 후보/예정 경기 표시는 정모별 급수를 사용.
- 운영진 급수 변경은 `attendance_manage` 실제 권한 사용. 회원은 자신의 기존 참가급수만 수정 가능.
- 변경 전 급수 비교로 동시 수정 충돌을 PT409로 반환. 중복 신청은 체크인/기존 급수를 초기화하지 않음.
- 새 경기의 급수는 `court_matches.participant_levels` JSON에 저장. 시작 시 최신 참가급수 확정, 진행/완료 후 참가급수 수정이 경기 스냅샷에 반영되지 않음. 선수 교체는 새 선수만 새 급수 반영.
- 기존 경기의 과거 급수는 추정해서 채우지 않음. 기존 진행 경기는 프로필 조회값으로 대체하고, 과거 완료 기록의 미기록 급수는 그대로 미기록.
- 기록 표시용 이름/급수와 집계용 원래 이름/ID를 분리해 급수가 달라도 승패 집계가 갈라지지 않도록 함.
- 자동 추천은 기존 4명이 유효하면 팀을 유지하고 빈 코트만 갱신. 정모/종목/참가급수/파트너 요청 변경이나 선수 이탈 시 다시 편성.
- 현장운영 코트·대기열·경기기록, 세로 대기행 복구. 일반 회원은 기존 개인 경기/휴식·복귀·귀가 화면 유지.

## DB/RPC 변경안

파일: `supabase/migrations/20261113051501_meeting_participant_level.sql` (CLI로 생성).

| 구분 | 변경 |
|---|---|
| attendance | participant_level 열 및 S~F 제약 |
| court_matches | participant_levels JSON 열 및 급수 캡처 트리거 |
| get_meeting_attendance_v2 | 기존 공개 범위·불참 사유 가림·확정 게스트 처리 유지 + 참가급수 |
| submit_member_attendance_with_level | 기존 신청 RPC의 정원/대기 처리 재사용 + 원자적 급수 저장 |
| update_meeting_participant_level | 본인/실제 운영진 권한·정모 상태·수정 충돌 검증 |
| get_court_wait_queue | 동일 반환 형태의 member_level에 정모 참가급수 사용 |
| update_participant_level | 프로필을 수정하던 구 RPC의 authenticated 실행 권한 회수 |

기존 신청 RPC를 제거하거나 기존 getter의 반환 타입을 바꾸지 않음. 새 쓰기 RPC는 anon/PUBLIC 실행 차단, 명시적 인증 및 권한 확인, 빈 search_path 사용. 기존 attendance 직접 DML 금지 유지.

운영 적용은 **미실행**. 테이블 삭제/초기화 및 운영 참가 데이터 수정 없음. 기존 행을 전부 갱신하는 backfill 없음. 프런트가 새 RPC/열을 사용하므로 DB 적용이 프런트 배포보다 먼저 필요. 전체 `db push` 대신 운영 migration 이력을 대조하고 이 변경만 적용해야 함. 운영 백업, 잠금 영향, 현재 경기 여부 확인 후 적용 필요.

## 검증 결과

| 항목 | 결과 | 실제 범위 |
|---|---|---|
| Vite 제품 빌드 | PASS | 실제 production build |
| 타입 검사 | 해당 없음 | 기존 프로젝트는 JS/JSX, 타입 검사 스크립트 없음 |
| 새 참가급수 단위 테스트 | 4/4 PASS | 정모 분리/프로필 보존, 팀 유지, 스냅샷, 실제 drawEngine의 급수 반영 |
| 격리 PostgreSQL | 25/25 PASS | PGlite의 실제 PostgreSQL 엔진, 합성 회원, 운영에서 읽은 기존 신청/조회/관리 함수 + 새 마이그레이션 실행 |
| 컴포넌트 렌더링 | 3/3 PASS | 실제 PollView 저장값, 운영진 설정 노출, LiveCourt 3개 영역 SSR |
| 기존 전체 tests/*.test.mjs | 276 PASS / 6 FAIL | 282개. 수정 전 272 PASS / 동일 6 FAIL(278개). 신규 실패 없음 |
| 경기기록·RPC 경계·라이프사이클 계약 + 새 테스트 | 16/16 PASS | Node `--experimental-vm-modules`, 소스/모델/계약 검사이며 실제 경기 DB 흐름 아님 |
| 추가 client-rpc-contract | FAIL, 기존 문제 | mock에 emitFieldOperationsRefresh export 누락. 제품 코드의 신규 실패로 간주하지 않음 |
| PC/모바일 브라우저 | NOT RUN | Chromium 시작 시 socket Operation not permitted로 종료. 스크린샷 없음 |
| 브라우저 신청→DB→새로고침→대진 전체 흐름 | NOT RUN | 테스트 준비는 포함했으나 Chromium 실행 차단 |
| 실제 두 DB 세션 동시 실행 | NOT RUN | PGlite 단일 세션. 순차 stale CAS 및 중복 제출은 검증 |
| 자유대진 저장→시작→예정 목록 제거 | 실제 DB/GUI NOT RUN | 기존 수정을 보존. 계약 검증과 코드 확인만 수행 |
| 휴식·복귀·귀가 | 기존 단위 테스트 PASS | 실제 로그인 회원/운영진의 GUI 조작은 미실행 |
| 운영 데이터 저장/재조회 | NOT RUN | 운영 쓰기 금지 원칙에 따라 격리 DB에서 수행 |
| 운영 배포/마이그레이션 | 미실행 | main 병합 안 함 |

격리 DB 25개는 신청 B 저장, 다른 정모 F 저장/재조회, 프로필 C 보존, 다른 회원/미승인/익명 차단, 직접 DML 차단, 구 프로필 RPC 차단, 중복 신청, stale 요청, 운영진 수정/출석 보존, 자기 급수 수정, 대기열 반영, 생성/시작/종료 스냅샷 보존, 레거시 null 대체, 상태 수정 후 급수 보존, 종료 정모 차단을 포함.

기존 6개 실패: 모바일 코트 선택 탭 소스 기대, 데스크톱 코트 grid 소스 기대, 회원/게스트 하단 내비게이션 기대, 과거 rollout migration hash 기대, preferredDraw의 미보유 과거 Git SHA, 게스트 회원가입/관리 소스 기대. 이번 범위와 무관한 변경은 하지 않음.

## 재실행

```sh
npm ci
npm run build
node --test tests/*.test.mjs
node --test tests/meetingParticipantLevel.test.mjs
node tests/meeting-level/render.mjs
node --experimental-vm-modules --test tests/meeting-safety/court-db-lifecycle-contract.mjs tests/meeting-safety/court-match-history-contract.mjs tests/meeting-safety/court-rpc-boundaries.test.mjs
```

격리 SQL 테스트는 저장소 의존성을 바꾸지 않고 별도 설치한 `@electric-sql/pglite@0.3.14`로 실행:

```sh
PGLITE_MODULE=/absolute/path/to/pglite/dist/index.js node tests/meeting-level/postgres.mjs
```

미실행 브라우저 테스트 준비 파일: `tests/browser/meeting-level.cjs`, `tests/ui/meeting-level.{html,jsx}`. `UI_DB_SERVER=1`로 SQL 테스트를 실행하면 합성 DB HTTP 어댑터가 localhost:55401에 열림. Vite는 localhost:55400에 테스트 전용 URL/키 환경변수로 기동해야 함. 실제 Auth/PostgREST를 대체하는 합성 어댑터이므로 실행하더라도 운영 OAuth 검증으로 간주하면 안 됨.
