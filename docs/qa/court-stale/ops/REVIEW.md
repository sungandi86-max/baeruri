# PR #4 운영 안정화 최종 검토

후속 실제 함수 backup/격리 복원 결과는 [LAST-PREP.md](LAST-PREP.md)를 우선한다. 이 문서의 snapshot NOT RUN 표기는 d39d934 검토 당시 상태다.

검토 대상 코드: `716c427e627b3e5cf07f8b936b6fab06e93c608b`. 이 후속 검토는 운영 절차/SQL과 그 표적 검증만 추가한다. 제품 코드·원 migration은 변경하지 않는다. **현재 운영 적용 NO-GO / 준비 상태 CONDITIONAL**.

## 1. 범위 및 보존 판정 — PASS

기준 Production `58190bc7357348589c3deb065c6eef74a27dddb6`와 비교한 제품 변경은 아래 세 파일뿐이다.

- `supabase/migrations/20261110153308_court_stale_conflict_no_retry.sql`: 정확한 8인자 `public.mutate_court_match(text,uuid,uuid,bigint,integer,integer,uuid[],text)`에서 stale raise 한 곳의 SQLSTATE만 40001→PT409.
- `src/hooks/useCourtMatches.js`: PT409도 기존 충돌과 동일하게 **조회만** 갱신. mutation 재시도 없음.
- `src/services/courtMatches.js`: PT409의 사용자 안내 추가. 기존 40001도 호환.

기존 migration 파일·result_code 저장·mutation_version 비교/증가·전역/정모 advisory lock·meeting/match/attendance row lock·운영진 권한 검사·security definer·빈 search_path·3초 함수 lock_timeout·ACL·RLS·트리거를 바꾸지 않는다. 함수 definition 전체를 재사용하므로 오류 문자열 외 본문 동일성이 검증됐다. PostgreSQL 예외는 실패 요청을 abort하므로 PT409가 예외를 성공 반환으로 바꾸지 않는다. 실패 시 partially saved match가 없고 advisory lock이 해제된 기존 격리 증거를 재사용한다.

기존 PG17.11/PostgREST14.5 오류 재현·4가지 operation 단일 실행·정상 finish 결과/버전 저장·Node7/7·build PASS 증거를 재사용했다. 최소 schema/Auth stub 테스트의 한계는 이전 README 그대로다. 전체 운영 trigger/RLS/게스트 통합 검증을 새로 완료했다고 주장하지 않는다.

## 2. 운영과 정확한 해시 대조 — PASS

2026-11-11 **00:43:34 KST** 읽기 전용 조회:

| 항목 | 운영 현재 / 검토 기준 |
|---|---|
| 함수 MD5 | `daa5ad7d6227e7f8d0c2fc13ccbdc323` 일치 |
| 수정 후 예상 MD5 | `2922993f4301df8c08607c658cb0eba3` |
| 원본 SHA256 | `17fa46026884ecc3e78b6a96bfa2300d68f7ba38c90a8bfa8865c4c2df51934d` |
| 수정 후 예상 SHA256 | `6af2166c0215ed296a3d6e551d39da4a5bf0635fda4bf877cf76f4a358088cbe` |
| owner / ACL | postgres / `{postgres=X/postgres,authenticated=X/postgres}` |
| security / settings | security definer, 빈 search_path, lock_timeout=3s |
| anon / authenticated EXECUTE | false / true |
| 7인자 overload | 없음 |
| 운영 migration 이력 | 76개, `20261110153308` 미적용 |

해시는 `pg_get_functiondef`의 UTF-8 표현 기준이다. raw migration 파일 hash와 섞지 않는다. SHA256은 보관 무결성용, MD5는 지금 검증한 definition의 정확한 식별용이다. 적용 직전 preflight를 다시 읽어 동일해야 한다.

## 3. 최소 적용 — 준비만 완료

준비 SQL: [apply-prepared.sql](apply-prepared.sql). **실행 승인 전 사용 금지**.

- 원본 함수 MD5, owner, ACL 및 새 migration 미기록을 검사한다. 불일치·이미 기록됨이면 예외로 중단한다.
- 기존 migration의 정확한 SQL 1건만 수행하고 예상 수정 후 MD5/owner/ACL을 검사한다.
- 확인한 운영 `supabase_migrations.schema_migrations(version,statements,name,...)` 구조에 **새 version 1건의 정확한 source**를 기록한다. 기존 76개/누락 8개/게스트 migration을 수정·추가·재적용하지 않는다.
- 함수 변경과 새 이력 기록은 하나의 트랜잭션이다. 바깥 lock_timeout=2s, statement_timeout=10s. 함수 자체의 3초 설정은 보존한다. timeout/SQL 오류/이력 중복이면 전체 rollback된다. 검증한 파일을 `psql -X -v ON_ERROR_STOP=1`로 단 한 번 사용하는 경로다.
- **이 파일과 CLI db push/MCP apply_migration을 함께 사용하지 않는다.** 자동 도구로 적용하려면 같은 파일/같은 version/같은 원자적 이력 계약을 먼저 입증하고 경로를 하나로 확정해야 한다. 광범위 db push는 금지한다.
- PR #3의 보류 guest migration `20261110140346`은 적용하지 않는다. 이후 통합 시 timestamp가 이 수정보다 앞선 pending migration의 처리 순서를 별도로 검토한다. 이력 repair로 임의 정렬하지 않는다.

순서: 승인 → 운영 경기 쓰기/자동화를 일시 중단하고 담당자 공지 → private 함수 snapshot 확보/검증 → 적용 직전 읽기 preflight/관측 baseline → 새 프런트의 양쪽 코드 호환 및 운영 탭 갱신 확인(별도 Production 배포 승인 필요) → 정확한 DB 변경 1건 → 해시/ACL/이력/ordinary traffic 관측 → 승인된 시점에 쓰기 재개.

긴급 **DB-only 안정화**는 별도 선택이다. 기존 프런트는 PT409에서 generic 오류를 표시하고 자동 refresh를 하지 않지만 서버 version/권한 보호는 유지된다. 이 경우 쓰기 중단 유지와 수동 최신 조회 절차, 후속 프런트 전환 시점을 명시적으로 승인해야 한다. 현재 그 예외 승인은 없다. 이 검토에서 새 client contract/cron/guard는 변경하지 않는다.

기존 서버 내부 loop의 종료를 탭 닫기로 보장하지 않는다. function 변경 후에도 오래된 loop가 지속되면 임의 세션 cancel/재시작 없이 중단·보고하고 해당 운영 조치를 별도 승인받는다.

## 4. Free Plan 복구 수단 — 실제 snapshot 확보 대기

이 변경은 함수 DDL 1개뿐이며 기존 데이터의 삭제/갱신/재작성이나 테이블 schema 변경이 없다. 따라서 **검증한 원본 함수·owner/ACL/settings를 보관하고 in-place 복원하는 제한적 복구 수단**을 준비했다. 이는 전체 운영 데이터/Auth 복구 가능성을 보장하는 DB backup이 아니다. Free 자동 backup/PITR 없음은 그대로다.

- [function-backup.sql](function-backup.sql)은 읽기 전용으로 정확한 function DDL, MD5/SHA256, owner/ACL/settings/comment/OID를 JSON 한 줄로 내보낸다. 실제 데이터/role password를 덤프하지 않는다.
- 실행 전 native PG17 psql·GnuPG·접속 자격·신뢰 CA·접근 제한된 Git 밖 저장소·수신자 전체 fingerprint를 준비한다. 비밀번호는 `psql -W`의 로컬 숨김 prompt에서만 입력한다. CLI 인자/URI/채팅/source/log에 쓰지 않는다. TLS verify-full 및 신뢰 CA를 유지한다.
- POSIX 로컬 터미널 예시(실행하지 않음): `umask 077`, `set -o pipefail` 후 비밀값 없는 PGHOST/PGPORT/PGDATABASE/PGUSER/PGSSLMODE/PGSSLROOTCERT 및 읽기 전용 PGOPTIONS(`-c default_transaction_read_only=on -c statement_timeout=5000 -c lock_timeout=2000`)를 설정하고 `psql -X -qAt -W -v ON_ERROR_STOP=1 -f docs/qa/court-stale/ops/function-backup.sql | gpg --batch --encrypt --recipient VERIFIED_FULL_FINGERPRINT --output /PRIVATE_OUTSIDE_GIT/function-before.json.gpg.partial`. **양쪽 프로세스 종료 코드 0 확인 후에만** 완료 파일로 rename한다. 실패 파일은 제거하고 성공으로 간주하지 않는다. Windows PowerShell 파이프는 버전별 text/binary 처리 차이가 있으므로 검증 없이 이 예시를 복사하지 않는다. 기존 보안 helper와 동등한 직접 binary 스트리밍 wrapper를 사용한다.
- encrypted 파일 SHA256/시각/비공개 위치를 별도 기록하고, 제한된 격리 PG17에서 복호화한 JSON의 definition hash와 metadata를 확인한다. 실제 운영 값을 보고서/Git/Actions artifact에 넣지 않는다.
- 같은 기존 함수에 snapshot DDL을 실행하면 owner/ACL은 보존되므로 snapshot과 동일한지 전후 확인한다. drift가 있거나 함수가 없어졌다면 단순 DDL 복원으로 충분하지 않다. 원래 owner/ACL/comment 재설정까지 포함하는 별도 검토 복구가 필요하다. PUBLIC/anon EXECUTE를 임의로 허용하지 않는다.
- 이번에 수행한 것은 **합성 snapshot의 함수 복원 + rollback SQL 표적 검증**이다. 실제 운영 snapshot 파일 생성/암호화/격리 복원은 **NOT RUN** (credential/native client 미준비). 운영 함수 정의는 저장소 historical source와 해시가 일치하는 복구 근거가 있지만, 이를 실제 암호화 backup 완료라고 부르지 않는다.

전체 DB backup이 없는 상태에서 이 제한적 DDL 복구 수단으로 긴급 변경을 허용할지는 **사용자의 명시적 위험 수용 승인 사항**이다. 승인 전 적용하지 않는다. 유료 plan 변경 없음.

## 5. 전후 관측

- [preflight.sql](preflight.sql): 함수/권한/이력 동일성. 운영 read-only SHA 검증 완료.
- [monitor.sql](monitor.sql): 독립 표본을 30~60초 간격으로 2개 이상 수집한다. 동일 datid/stats_reset과 증가 counter에서만 `rollback/s = Δxact_rollback / Δseconds` 계산. 통계 reset/장기 idle transaction 금지. 소규모 세션/lock 집계만 수행.
- [logs.sql](logs.sql): bounded ClickHouse 로그에서 정확한 RPC context의 40001/PT409 건수를 분 단위로 집계한다. 로그 샘플링/수집 지연과 다른 RPC의 진짜 serialization conflict를 구분한다.
- [http409-template.sql](http409-template.sql): **실제 HTTP 로그 schema 확인 후에만** placeholder를 치환할 수 있는 template이다. 00:43~00:46 KST 조회에서는 edge_logs/postgrest_logs가 없어 현재 HTTP409 운영 집계는 **NOT OBSERVABLE**이다. DB PT409 로그나 프로젝트 전체409를 HTTP 응답 증거로 대체하지 않는다. 승인된 운영진의 일반 사용에서 Network의 endpoint/상태/code만 확인하고 토큰·payload·PII를 저장하지 않는 대안이 필요하다.
- CPU%는 표준 PostgreSQL SQL로 조회할 수 없다. Dashboard CPU 그래프 또는 승인된 Metrics 접근에서 UTC/KST 시각과 1~5분 구간을 맞춰 비교한다. rollback/s를 CPU%로 환산하지 않는다. 현재 정확한 CPU 수치 미확인이다.

이전 baseline: 00:28:52~00:29:49 KST 약966 rollback/s, 00:30~00:33 KST 해당40001 60/min. 적용 시점과 멀면 **직전 baseline을 새로 읽어야 한다**. 운영 적용 후 증거는 아직 없으며 감소/성공을 예측값으로 기록하지 않는다.

## 6. 중단 및 즉시 복구 기준

즉시 중단(추가 배포/쓰기 재개/자동 재실행 금지):

- 원본/수정 후 hash, owner, ACL, signature, 이력 건수 중 하나라도 불일치. snapshot 복호화/복원 검증 실패.
- lock 2초 또는 statement 10초 timeout, SQL 오류, 예기치 않은 5xx/42501, 정상 경기 작업 저장 실패, 중복/부분 저장 징후.
- 수정 후 동일 stale raise의40001이 로그 수집 지연을 고려한 **완료된 두 1분 구간**에도 계속 발생. 내부 loop/다른 stale 클라이언트를 구분해 조사한다.
- **운영 목표(제안):** 쓰기 중단·일반 traffic 조건에서 rollback/s가 직전대비90% 이상 줄지 않거나, Dashboard CPU가 두 5분 구간에도 High CPU 상태라면 안정화 완료를 선언하지 않는다. 절대 % 임계값은 실제 그래프/동시 traffic을 보고 적용 전 합의한다. 조기 부담 증가/가용성 저하는 10분을 기다리지 않고 즉시 중단한다.
- HTTP409는 올바른 충돌 응답이므로 개수0 자체가 목표가 아니다. 유효한 충돌이 있는 상황에서 즉시409 + refresh, 자동 mutation 재전송 없음이 목표다. 보안/결과 저장 실패가 없어야 한다.

복구 SQL: [rollback.sql](rollback.sql), 준비만 완료. 알려진 수정 후 MD5와 ACL/owner에서만 원래 raise 한 곳을 복원하고 원본 MD5를 확인한다. 잘못된 baseline이면 거부한다. 트랜잭션 내에서 완료하며 실패하면 전체 rollback된다. **반드시 경기 쓰기 중단을 유지하고 수행**한다. 원래40001 재시도 결함도 돌아오므로 부하 악화만을 이유로 자동 rollback하지 않는다. 새 코드에 기능 회귀가 확인됐을 때 제한적으로 승인된 복구를 검토한다.

rollback SQL은 기존 migration 이력을 삭제·수정하지 않는다. 실제 실행했다면 즉시 시간/결과/hash를 incident 기록에 남기고, 검토한 reverse migration을 새 version으로 작성·적용해 source/이력을 정합화해야 한다. 동일 forward version 재실행·기존76개 repair 금지. 이력 조정까지 포함한 롤백 경로 승인 없이 운영에 적용하지 않는다.

새 절차의 격리 표적 검증 `python3 tests/court-stale/ops-review.py`: **5/5 PASS** (단일 migration+정확한 이력, 중복 거부, 합성 snapshot 복원, guarded rollback, 잘못된 baseline 거부). preflight/monitor SQL도 로컬 PG17.11에서 실행 확인했다. 소유한 network=none 테스트 DB는 정리했다. 기존 PASS 테스트와 빌드는 변경이 없어 반복하지 않았다.

## 7. 게스트 PR #3 분리 — PASS

두 head의 merge-base는 Production `58190bc...`이며 PR #4에는 PR #3의 게스트 source/migration/privacy/backup helper가 없다. 기준 SHA의 변경 파일은 제품3개 + 독립 테스트/조사문서3개다. PR #3 head는 `674f654...` 그대로이며 두 PR 모두 Draft/미병합이다. 카카오 URL·게스트 권한·회원 데이터·migration8개 source 복구를 이 변경에 포함하지 않는다.

## 승인 필요 사항

1. 실제 암호화된 원본 함수 snapshot/격리 복원 확보 후, 전체 DB backup 없이 제한적 함수 복구를 전제로 한 긴급 적용의 위험 수용 여부.
2. 운영 쓰기 중단 시간·담당자·관측 기준·내부 loop 지속 시 조치 및 **정확한 단일 migration 적용** 승인.
3. PT409 프런트 배포/운영 탭 갱신 승인 또는 DB-only 긴급 안정화 예외 승인.
4. 회귀 시 쓰기 중단 상태의 조건부 rollback 및 후속 corrective migration 이력 정합화 승인.

이번 작업에서 운영 DDL/DML·migration·세션 cancel·설정 변경·PR 병합·Production 배포는 **NOT RUN**.
