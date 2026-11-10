# 경기 stale-version 반복 요청 조사 — 별도 수정

최신 실제 운영 함수 backup/복원 상태: [ops/LAST-PREP.md](ops/LAST-PREP.md).

후속 운영 적용/백업/관측/롤백 검토: [ops/REVIEW.md](ops/REVIEW.md). 검토 기준 제품 코드는 `716c427`이며 후속 변경은 운영 절차와 그 검증뿐이다.

PR #3의 게스트 기능 변경과 분리한다. 기준은 Production 소스 `58190bc7357348589c3deb065c6eef74a27dddb6`이다. 운영 DB/설정/데이터/배포를 변경하지 않았다.

## 확정한 증폭 원인과 미확정 사항

- 2026-11-11 **00:10:00.410~00:12:59.411 KST** (UTC 전날 15:10~15:13)의 40001 180건은 전부 PostgREST14.5의 `public.mutate_court_match` 오류다. 분당 60건. 로그 간격 min **506ms**, median **1000ms**, max **1494ms**, 4개 DB session/process에서 관측했다. 이는 **로그 간격**이며 HTTP 재전송 간격/요청 건수와 같다고 해석하지 않는다.
- 전부 parameterized SQL이어서 요청의 `p_operation` 값, expected/current version, 원 클라이언트는 로그에서 확인하지 못했다. 원문 SQL/파라미터/PII/주소/토큰은 출력·보관하지 않았다. `create`는 해당 version 검사 분기를 지나지 않으므로 이 오류는 start/replace/finish/cancel 경로다.
- 운영 RPC 정의의 md5는 `daa5ad7d6227e7f8d0c2fc13ccbdc323`. 이 정의와 정확히 동일한 historical SQL을 격리 DB에 로드했다.
- PostgREST14.5는 Hasql transaction을 호출한다. Hasql의 40001 처리에는 트랜잭션 즉시 재실행 루프가 있다. 업무상 고정된 version 불일치는 재실행해도 해소되지 않는다. 실제 **PG17.11/PostgREST14.5**에서 오래된 version의 HTTP 요청 **1건**만으로 **300ms 동안 811회** 내부 실행을 재현했다 (최종 표적 실행). 경합 횟수는 장비에 따라 달라지며 테스트는 `>1`만 요구한다. baseline 요청은 소유한 API 컨테이너를 종료하여 중지했고 DB/컨테이너를 정리했다.
- 따라서 **업무 충돌을 40001로 발생시키는 코드가 내부 반복을 증폭시키는 원인은 확정**했다. 운영 요청의 최초 출처, 1초 로그 주기의 생성 원인 및 CPU 부하 중 정확한 기여율은 미확정이다. 일반 경기 동시 수정은 정당하게 stale을 발생시킬 수 있으며 데이터 오류라는 뜻은 아니다.

## 클라이언트 및 자동·자유대진 경로

- `useCourtMatches.runMutation`: 동일 경기 key의 in-flight 중복 차단, matchesRef의 version 전달. conflict 후 조회 갱신만 수행하고 mutation을 자동 재전송하지 않는다. 탭 간/운영진 간 경합은 가능하다.
- `courtMatches.mutateCourtMatch`: RPC 한 번, 성공 시 joined row 한 번 조회. compatibilityFetch도 fetch 한 번뿐이다.
- 실제 lockfile SDK2.112.3로 HTTP409 모의 응답을 검증해 POST RPC **1회**임을 확인했다. 문서의 일반 자동 retry 안내와 설치 버전의 세부 정책은 차이가 있어 실제 코드를 기준으로 했다. SDK 업그레이드 시 재검증한다.
- 1초 timer는 UI 시간 표시다. 자유대진 예정 목록의 5초 polling은 SELECT 조회, 게스트 초대의 15초 polling도 상태 조회이며 경기 mutation을 호출하지 않는다.
- 자동 신규 생성은 `create_preferred_partner_match`, 직접 자유대진/예정 자유대진 시작은 내부 `mutate_court_match('create',...)` 경로로서 stale guard와 직접 관계없다. 기존 waiting 경기 시작, 양쪽 경기의 교체·종료·취소는 stale guard를 공유한다. 180건이 이 중 어떤 operation인지는 parameterized 로그로 구분할 수 없다.

## CPU / 운영 부하

- 실제 CPU % 시계열을 제공하는 도구/인증 Dashboard가 현재 연결돼 있지 않다. 사용자 Dashboard High CPU 경고와 SQL 카운터를 동일 지표로 취급하지 않는다.
- 00:28:52.087~00:29:49.032 KST: rollback **55,009 / 56.944초 ≈966/s**, commit36, backend10, deadlocks누계25 유지.
- 00:30~00:33 KST에도 40001이 분당60건씩 총180건 지속됐다. 별도 사전 검사/set_config 카운터도 증가하고 있다. 낮은 backend 수가 낮은 CPU를 뜻하지 않는다. **안정 판정 불가 / 백업·운영 적용 보류**.
- 정확한 CPU 상관관계를 확정하려면 Dashboard CPU 그래프를 위 KST 구간과 대조하고 요청 유입원을 확인해야 한다. 통계 reset/세션 cancel/cron 변경/guard 제거/운영 시험 요청은 하지 않았다. 오래된 화면이나 자동화를 확인하되, 이미 서버에서 도는 내부 반복은 탭 닫기만으로 반드시 종료된다고 보장하지 않는다. 운영 세션 중단/재시작/수정 적용은 별도 승인이 필요하다.

## 최소 수정

- 새 migration `20261110153308_court_stale_conflict_no_retry.sql`: 설치된 **8인자 함수**의 정확한 stale raise 문장 1곳만 `40001`→`PT409`로 변경한다. 예상 문장이 정확히 한 번 없으면 fail-closed. 기존 함수 본문을 사용하므로 다른 SQL·잠금·version 비교·owner/ACL/security definer/search_path/lock_timeout을 보존한다. 기존 migration 파일 수정/재적용 없음.
- 프런트는 `PT409`에도 기존 안전한 안내 + 최신 조회 갱신을 수행한다. 40001 호환도 유지한다. 자동 재시도/엔진 변경/새 기능 없음.

## 표적 검증

`python3 tests/court-stale/reproduce.py`, `node --test tests/court-stale/client.test.mjs tests/meeting-safety/court-rpc-boundaries.test.mjs`, `npm run build`.

- 격리 baseline 반복 재현 PASS → 수정 후 start/replace/finish/cancel 각각 HTTP409/PT409, **한 번 실행**, match row 불변, advisory lock 해제 PASS.
- 정상 version 종료의 결과 저장·version 1회 증가 PASS.
- 변경 전후 함수 본문은 오류 코드 외 완전 동일, ACL/security attributes 동일 PASS.
- operator 자격 거부(42501), anon EXECUTE 없음 PASS.
- Node **7/7 PASS**, build PASS (기존 chunk/module 경고). 화면 구조 변경이 없어 별도 시각 GUI를 반복하지 않았다.
- 이 harness는 **최소 schema 및 Auth/permission stub**을 사용해 정확한 함수의 오류 경로를 검증한다. 전체 운영 trigger/RLS/대진 엔진/게스트 회귀를 재검증했다고 주장하지 않는다. 해당 부분은 본문 동일성 및 기존 증거를 보존했다.
- DB network=none, API 동일 network namespace, 공개 포트 없음. 소유 label/name/network를 확인해 두 컨테이너 모두 cleanup PASS.

## 운영 반영 / PR #3 인계

이 수정은 배포 준비안이다. 현재 운영에 적용하지 않았으며 PR #3 브랜치에 섞지 않았다. 별도 PR 검토·승인 전에는 신규 migration이나 배포를 실행하지 않는다. 저장소의 과거 8개 migration source 정합성 복구는 PR #3의 별도 완료 작업이며 이 PR에서 중복 적용하지 않는다.

향후 승인 시 쓰기 중단·검증된 backup/restore를 먼저 확보한다. 새 프런트는 구40001/신PT409 모두 지원하므로 프런트 준비 및 운영 탭 갱신을 확인하고 DB 오류 계약을 전환한다. 장기 실행 request/내부 loop의 처리도 승인된 운영 절차로 확인해야 한다. 구40001로 자동 rollback하면 반복을 재발시킬 수 있어 자동 롤백하지 않는다. 격리에서 검증한 roll-forward를 우선 검토한다. 별도 수정과 PR #3를 통합할 때 기존 QA의 stale 오류 기대값도 새 계약으로 조정하되 version/원자성/보안 조건은 유지해야 한다.

참고 공식 소스:
- https://github.com/PostgREST/postgrest/blob/v14.5/src/PostgREST/MainTx.hs
- https://github.com/nikita-volkov/hasql-transaction/blob/1.0.1/library/Hasql/Transaction/Private/Sessions.hs

백업은 PR #3의 무료 암호화 도구 prerequisites만 재확인했다. native pg_dump/pg_dumpall/pg_restore/psql 및 DB credential 없음 → 실제 backup/restore **NOT RUN**. OAuth Redirect는 마지막 사용자 Dashboard 확인이 빈 목록이며 현재 재조회 가능한 Auth config 도구/인증 브라우저가 없다. 실제 `redirectTo`는 origin + `/guest/invite/<64 hex token>`으로 후보 allow-list와 일치한다. URL 등록, 한 링크 발급→Kakao 로그인→해당 경로 복귀→본인 정모 범위/만료 확인 절차만 준비했으며 실계정 시험은 NOT RUN이다. 비밀번호·토큰은 채팅에 전달하지 않는다.
