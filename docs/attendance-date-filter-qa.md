# 참석 신청 정모 필터 검증

- 작업 브랜치: codex/attendance-date-filter
- 기준: 1330a71f05abd1a515a0ced3d140dec939205162 (운영 원격 main)
- 운영 main, Phase 1 Draft PR, QA 및 Snapshot 브랜치는 변경하지 않음. commit/push/배포 없음.

## 동작

PollView만 필터링한다. 전체 정모 조회와 과거 경기/통계 데이터는 유지한다.
Asia/Seoul 오늘 날짜 이상이며 scheduled/open 상태만 노출한다. 로컬 일정의 status 미지정은 기존 scheduled 일정으로 취급한다. closed/finished/cancelled/미지원 상태와 잘못된 날짜는 제외한다.
현재 스키마에는 신청 마감 시각 필드가 없으므로 경기 시작/종료 시각으로 임의 마감하지 않는다. 오늘 일정도 명시적 상태 마감 전에는 노출한다. 정원 초과 일정은 대기 신청을 위해 유지한다.
날짜/시작 시간순 기본 선택, 기존 유효 선택 보존, 무효 선택 대체, 지연 조회된 알림 대상 선택과 수동 선택 보존을 처리한다. 서울 날짜 전환은 주기 검사와 focus/visibility 재진입 시 반영한다. 제출 직전 날짜/상태도 재확인한다.

## 확인 결과

- node --test tests/meetingAvailability.test.mjs: 12 PASS / 0 FAIL.
- npm run build: PASS (기존 모듈 형식/번들 크기 경고 유지).
- 실제 PollView 브라우저 렌더링 + 합성 props: 과거/마감 미노출, 오늘 기본 선택, 미래 노출, 정원 초과 대기신청, 마감 후 다음 일정 전환, 빈 목록 disabled/안내 PASS.
- 초기 빈 목록 + 미래 정모 알림 -> 목록 도착 시 해당 정모 선택 PASS; 이후 수동 선택은 갱신 시 보존 PASS.
- 모바일 viewport 360/390/430px: 가로 넘침 없음, select 높이 48px. 모바일 실기기 실행은 NOT RUN.
- 신규 helper/tests와 변경 diff 비밀값 검사: 패턴 및 수동 검토, 전문 scanner는 사용하지 않음.
- 운영 DB/Auth/RPC 실동작·DB 동시성·실제 모바일 기기 및 첨부 화면 대조: NOT RUN. 이번 메시지에서 참조용 첨부 이미지가 확인되지 않음.

## 보안 경계와 재실행

이 수정은 UX 필터다. 기존 서버 RPC가 날짜/상태 제한을 원자적으로 보장한다는 의미가 아니다. SQL/RLS/권한/승인/정원 로직은 수정하지 않았다. 운영 Supabase 접근 없음.

Node 22에서 기존 lockfile 의존성 사용. 새 환경 설치는 이 작업에서 수행하지 않았다.

```powershell
node --test tests/meetingAvailability.test.mjs
npm run build
```

합성 브라우저 검증 harness와 원본 스크린샷은 작업 공간 `.omo/attendance-filter/`에 로컬 보존했다(ignored, 제품 코드에 포함하지 않음). 실제 Auth 및 Supabase를 import하지 않고 PollView만 렌더링한다. 다른 PC로 이전한 증거로 간주하지 않는다.

## 최종 화면 추가 점검 (2026-11-04)

- JSON 디버그 출력은 ignored harness에만 존재했음. 제품 src에는 해당 출력이나 synthetic-other/오늘 정모 fixture 문구가 없으며, 혼동 방지를 위해 harness 출력도 제거함.
- 선택 항목은 실제 event.date에서 서울 기준 요일을 계산하여 `YYYY-MM-DD (요일) · 제목` 표시. 제품에 fixture 제목을 하드코딩하지 않음.
- 기존 12개 회귀 테스트 전부 PASS + 날짜/요일 표시 1개 추가 PASS = 13 PASS / 0 FAIL.
- build 및 diff --check PASS. 기존 번들 크기/모듈 형식 경고 유지.
- 합성 실제 PollView 모바일 360/390/430px 재확인: JSON 미노출, 날짜/요일 표시, 가로 넘침 없음, selector 48px.
- 만석 open 정모 목록 유지 및 신청 후 대기 표시 확인. 필터 조건과 대기/정원/승인 코드 변경 없음.
- 최신 화면 증거: `.omo/attendance-filter/final-360.png`, `final-390.png`, `final-430.png` (합성, 로컬 전용).
- 운영 배포 판단: 로컬 UX 검사 통과. 미배포/미승인 상태이며 실제 운영 데이터·모바일 실기기 검증은 NOT RUN. commit/push/main merge/Vercel 배포 없음.

## 원격 체크포인트 사전 점검 (2026-11-04)

이전 절의 commit/push 미수행 표시는 각 검증 시점의 기록이다. 이번에는 제품 코드 2개, 테스트 1개, 본 문서만 하나의 로컬 체크포인트 커밋 대상으로 승인됐다. ignored harness/스크린샷/dist/node_modules는 제외한다.

최종 재검증: 13 PASS / 0 FAIL, Production build PASS, staged diff --check PASS. 패턴/수동 검사에서 비밀값·개인정보 발견 없음(전문 secret scanner 미설치).

Vercel 환경 설정 읽기 전용 확인: Production Branch Tracking = main, Preview = All unassigned git branches, Preview custom domain 없음. 프로젝트 Git 연결은 유지 중이며 Deploy Hook은 없음. 현재 vercel.json에는 이 브랜치의 배포 차단 규칙이 없다. 따라서 push 시 Preview 자동 배포 가능성을 확인했으며, 앞서 승인된 자동 배포 금지 조건에 따라 원격 push는 BLOCKED로 보류한다. Vercel 설정/배포 규칙 변경은 이번 범위에서 수행하지 않는다.

다음 통합 전 조건: 자동 Preview 배포를 발생시키지 않는 원격 보존 방식을 승인·확정해야 한다. main/통합/QA/Snapshot 변경, PR 생성, Supabase 접근 없음.
