# 최종 준비 결과 — CONDITIONAL

기준 `d39d9343ab29c921dc941a1ac719aa8632a7aa2f`. 제품 코드 및 migration은 그대로이며 실제 운영 적용은 중단한다.

| 완료 조건 | 결과 |
|---|---|
| 원본 함수 정의·권한 backup | **PASS** — 실제 운영 SELECT로 확보, private 복구 SQL/JSON 및 암호화 사본 보관 |
| 격리 함수 복원 | **PASS** — PG17.11/network=none, 실제 확보한 SQL로 patched contract→원본 복원, MD5/SHA256/owner/ACL/settings/security/comment 일치 |
| 운영 MD5 | **PASS** — 2026-11-11 00:53:49 KST `daa5ad7d6227e7f8d0c2fc13ccbdc323` |
| 경기 쓰기 중단 | **CONDITIONAL** — 기존 lock/trigger 경로는 확인했으나 지속적인 native 관리 연결/현장 담당자 확인 미확보; 운영 pause 미실행 |
| 전후 관측 | **CONDITIONAL** — DB/log SQL 준비, 실제 HTTP source와 CPU Dashboard 접근/관측 담당 미확보 |
| PR #3 분리 | **PASS** — 게스트 source/migration 없이 독립 PR #4, 이후 변경도 절차/표적 복원만 |

## 실제 함수 backup의 범위와 보관

- 위치: `/workspace/private-baeruri-recovery/pr4-20261110T155349Z/`
- `recover-function.sql`: 실제 `pg_get_functiondef`를 사용한 **완전한 CREATE OR REPLACE + owner/REVOKE/GRANT/comment + 전후 hash guard**. 기존/검증한 patched definition에서만 복구하며 임의 함수나 ACL drift는 거부한다.
- `function-before.json`: 실제 읽은 definition/owner/ACL/settings/security/comment와 hash.
- 각 파일 `.gpg`: AES256 암호화 사본. 암호화 키는 별도의 owner-only 디렉터리에 보관하고 채팅·Git에 넣지 않았다. 복호화 결과와 원본 bytes 동일 PASS. 로컬 SQL/JSON도 owner-only 접근 제한을 유지한다.
- `manifest.json`: 파일 SHA256과 실제 함수 복원 검증 결과. SQL SHA256: `8e9e074c1192de4efb47a7e2b30150b000a83e1b019fbd372e1edc7aa7c4139f`.
- definition SHA256 `17fa46026884ecc3e78b6a96bfa2300d68f7ba38c90a8bfa8865c4c2df51934d`; owner postgres, ACL `{postgres=X/postgres,authenticated=X/postgres}`, security definer/빈 search_path/3초 lock_timeout.
- 이 private snapshot/SQL은 Git·Actions artifact·공개 로그에 올리지 않았다. 환경 수명이 끝나기 전 접근 제한된 별도 보관소로 암호화 사본과 복호화 수단을 안전하게 인계해야 한다. Cloud 파일만으로 장기 보관을 보장하지 않는다.
- **운영 데이터/Auth 전체 backup이 아니다.** 복원 시험은 함수 DDL/metadata만 대상으로 하며 실제 회원/정모/출석 데이터를 가져오지 않았다. 기존 전체 QA/경기 retry 재현을 반복하지 않았다.

실행한 새 검증: `python3 tests/court-stale/restore-private-snapshot.py --private-dir <PRIVATE_DIRECTORY>` PASS. 실제 운영 함수 snapshot을 사용했고, 최소 return-type schema/roles만 만든 전용 DB에서 정의 복원만 검증했다. 보안 기능/trigger 전체 재실행 증거와 혼동하지 않는다. 소유한 DB는 정리했다.

## 현실적인 경기 쓰기 중단 방식과 현재 한계

운영 catalog 읽기 결과:

- `mutate_court_match`와 `manage_court_manual_plan`은 `baeruri.court_match.operations.v1` advisory key를 사용한다.
- 자동대진 `create_preferred_partner_match` 자체에는 이 key가 없지만, 실제 `court_matches`의 **enabled BEFORE INSERT/UPDATE/DELETE** trigger `court_matches_lock_operations`가 `baeruri_match_private.lock_match_operations()`에서 같은 key를 사용한다.
- 따라서 승인된 **전용 native DB 연결**이 같은 session advisory lock을 유지하면 정상적인 경기 DML과 manual-plan mutation을 대기/timeout시키는 현실적인 barrier가 된다. 기존 guard/cron/권한을 바꾸지 않는다. 다른 정모의 경기 쓰기도 함께 잠시 중단되며 참석·대기열 sync·조회 전체를 멈추는 장치는 아니다.
- 이미 열린 interactive psql prompt에서 `\i`로 로드해야 하며 `psql -f/-c`로 실행하면 프로세스 종료 시 잠금이 풀리므로 금지한다. 준비 파일 [write-pause-prepared.sql](write-pause-prepared.sql)은 `pg_try_advisory_lock` 1회만 시도하며 실패 시 즉시 종료한다. 자동 대기/재시도/적용/해제는 없다. **이번에는 운영에서 실행하지 않았다.**
- 운영진의 경기 버튼 사용 중단·중복 탭/자동화 중단 공지와 확인을 먼저 받는다. 이미 서버에서 반복 중인 요청이 있는 만큼 공지만으로 차단됐다고 판정하지 않는다.
- MCP/일반 Dashboard SQL은 다음 호출까지 동일 세션을 보장하지 않아 이 용도로 사용하지 않는다. 비밀번호를 숨김 입력하는 TLS 검증 native psql 연결을 확보하고 connection 종료 여부를 관측할 담당자가 필요하다. 현재 환경에는 native PG client/DB credential이 없다.
- 연결이 끊기면 session lock이 자동 해제되므로 적용/쓰기를 계속하지 않는다. lock 확보가 불가능하거나 영향이 예상 범위를 넘으면 **자동 중단**한다. 세션 kill·서비스 재시작은 승인되지 않았고 준비 절차에 자동 실행을 넣지 않았다.

## 승인 후 정확한 순서 — 현재 미실행

1. 안전한 backup 인계·복호화/restore 증거·현장 담당·관측 접근·쓰기 중단 시간을 확인한다. 전체 DB backup 부재의 제한적 함수 복구 위험 수용도 명시한다.
2. 운영 project/TLS/현재 MD5·ACL·새 migration 이력0을 다시 확인한다. 기존76개 migration/게스트 migration은 적용하지 않는다.
3. 모든 운영진/자동화의 경기 쓰기를 중지하고 전용 native 연결에서 lock barrier를 확보한다. 실패하면 적용하지 않는다.
4. 읽기 baseline/CPU 그래프를 확보한다. 프런트 PT409 호환 전환 또는 DB-only 예외 적용 방식을 승인받는다.
5. **정방향은 `apply-prepared.sql` 1회만**: 새 migration `20261110153308`과 이력1건을 한 transaction에 적용. 함수 backup/rollback 파일을 먼저 실행하지 않는다.
6. 수정 후 MD5 `2922993f4301df8c08607c658cb0eba3`, ACL/owner/이력1건 확인. 실제 적용 후 관측을 완료한 뒤 승인된 시점에 barrier를 같은 native session에서 해제한다. 정상 traffic의409·최신조회·재시도 없음·기능 오류 없음과 CPU/rollback/s를 확인한다.
7. 실패하면 쓰기 중단 유지. 트랜잭션 commit 전 실패는 자동 rollback. commit 후 실제 기능 회귀가 있을 때만 `recover-function.sql` 또는 `rollback.sql` 중 **한 파일만** 명시적으로 승인해 실행한다. 이력 삭제/동일 migration 재적용 금지, 새 corrective migration으로 이력을 정합화한다. 원본40001로 복귀하면 retry 결함도 재발하므로 부하 감소 실패만으로 자동 롤백하지 않는다.

## 관측·자동 중단 기준

기존 [REVIEW.md](REVIEW.md), `preflight.sql`, `monitor.sql`, `logs.sql`, `http409-template.sql`을 재사용한다.

- **40001:** 정확한 RPC context의 완료된 1분 구간 두 개를 전후 비교. 다른 RPC/진짜 serialization 오류와 구분. 수집 지연 고려 후 stale40001 지속이면 완료 판정 중단.
- **HTTP409:** DB PT409와 실제 HTTP 응답을 동일시하지 않는다. 현재 HTTP log source가 없어 template만 준비됐다. URL/path·method·status·code만 볼 수 있는 승인된 운영진 Network 관측 또는 HTTP 로그 접근이 필요하다. 토큰/개인정보/payload 저장 금지.
- **rollback/s:** 동일 stats_reset의 독립 표본을 30~60초 간격으로 비교. 이전966/s를 현재값으로 재사용하지 않는다. 적용 직전 baseline 필요.
- **CPU:** Dashboard 실제 CPU%를 같은 UTC/KST 구간에 기록할 사람이 필요하다. SQL로 CPU%를 대신하지 않는다. 낮은 session 수를 안정 증거로 삼지 않는다.
- **즉시 중단:** MD5/ACL/owner/파일 hash/이력 불일치, restore 실패, native pause connection 상실·lock 획득 실패, lock2초/statement10초 timeout, 예기치 않은5xx/권한 오류/저장 실패/부분 저장/중복, 관측 접근 부재. 자동 재실행·무관 세션 종료·guard 제거 없음.
- **안정화 미완료:** 제안 기준 rollback/s 90% 감소 미달 또는 CPU High 경고가 두5분 구간 지속. 악화/가용성 저하는 기다리지 말고 즉시 중단한다. 실제 임계값/현장 담당은 실행 승인 전에 확정해야 한다.

운영 DB 수정·lock 획득·신규 migration·병합·Production 배포 모두 **NOT RUN**.
