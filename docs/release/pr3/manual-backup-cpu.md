# Free 수동 백업 준비 · 빈 Redirect 목록 · CPU 읽기 전용 점검

2026-11-11 KST 사용자 Dashboard 확인을 반영한다. 요금제·설정·운영 데이터는 변경하지 않았다.

## 확인 상태

| 항목 | 결과 |
|---|---|
| 요금제 | Free (조직 API 및 사용자 Dashboard 확인) |
| Scheduled Backup | 사용자 Dashboard에서 미제공 확인. 이용 가능한 자동 backup으로 간주하지 않음 |
| PITR | Free에서 미지원 확인. 업그레이드/과금 없음 |
| 최신 수동 backup 시각·파일/hash | 아직 증거 없음 |
| 실제 운영 backup 격리 restore | **NOT RUN** — DB 접속 credential/실제 backup 파일이 환경에 없음 |
| Redirect URLs | 사용자 Dashboard 확인: 현재 **빈 목록** |
| 후보 초대 URL | `https://baeruri.vercel.app/guest/invite/*`는 구현과 **일치** |
| High CPU 경고 | 사용자 Dashboard 확인 + 아래 SQL/로그 정황. 정확한 CPU %는 현재 도구로 측정하지 못함 |

후보의 `*`는 **Supabase allow list의 패턴**이다. 실제 OAuth `redirectTo`는 `https://baeruri.vercel.app/guest/invite/<64자리 hex token>`이며 문자 `*`를 전송하지 않는다. 현재 빈 allow list로는 이 초대 경로 복귀가 보장되지 않는다. 등록과 실제 왕복은 아직 실행하지 않았다. 기존 Kakao callback은 `https://zbdnvdjleipnrprpwqyd.supabase.co/auth/v1/callback`이며 앱 초대 URL과 서로 다른 설정이다. Site URL/기존 회원 로그인 경로는 임의 변경하지 않는다.

## CPU 점검 — 관측과 추정 구분

쿼리 원문/파라미터/요청 URL/IP/사용자 식별자를 출력하지 않고 pg_stat_database, pg_stat_activity, pg_stat_statements 및 별도 로그 스트림 집계만 조회했다. 통계 reset, EXPLAIN ANALYZE, 연결 종료, guard/cron/설정 변경은 하지 않았다.

- 00:07:07.255~00:07:49.412 KST, 약 42.16초 동안 `xact_rollback`이 **39,134** 증가(약 **928/s**), commit은 80 증가. rollback은 의도적 rollback도 포함하므로 오류 건수와 같다고 해석하지 않는다.
- 인증 role의 세션 `set_config`와 `check_client_write_contract`를 포함한 사전 검사 호출이 각각 약 **916/s** 증가한 구간을 확인했다. 사전 검사 호출량 자체만으로 그 함수가 CPU 원인이라고 단정하지 않는다.
- 00:10~00:13 KST Postgres 로그에는 **PostgREST 14.5 / SELECT / ERROR / SQLSTATE 40001 180건**이 있었고, 모두 `public.mutate_court_match`의 RAISE 지점(line 70) 문맥이다. 해당 RPC에서 40001로 발생시키는 업무 오류는 **COURT_MATCH_STALE_VERSION**임을 코드 메타데이터로 확인했다.
- 즉, 오래된 경기 version의 변경 요청이 반복되는 정황이 강하다. 원 클라이언트/자동화, HTTP 응답별 빈도, PostgREST 내부 재시도인지 클라이언트 재시도인지까지는 확정하지 못했다. 로그 180건과 약 900/s의 SQL 호출 사이에 일대일 대응을 가정하지 않는다.
- 관측 중 DB backend 약 15~18개, 미승인 lock 0~1개로 변동, 30초 초과 transaction은 없었다. deadlock 누계 25는 관측 사이 증가하지 않았다. 지속적인 장기 차단을 확인한 것은 아니다.
- 같은 로그 창의 Realtime replication 프로토콜 로그 1건(08P01)도 있었으나 CPU의 주원인이라고 판정하지 않는다. 이 창에 edge_logs가 없어 HTTP 유입원은 확인되지 않았다.

**현재 조치 권장:** 경기 작업을 수행하는 중복 탭/오래된 운영 화면, 자동 재시도/실행 중 자동화를 사용자가 확인한다. 불필요한 재시도를 중지하고 최신 경기 상태를 다시 읽는 절차를 우선한다. 실제 요청 재전송, 데이터 수정, backend 함수/SQLSTATE 변경은 이번 읽기 전용 범위에서 하지 않았다. client conflict를 PostgreSQL serialization failure(40001)와 구분하는 설계 검토 및 격리 재현은 별도 수정 작업으로 다룬다. 보호 guard를 제거해 부하를 피하지 않는다.

CPU %/요청률이 Dashboard에서 안정되고 쓰기/신청이 적은 시간에 **직렬 backup 한 번만** 수행한다. 현재 경고가 해소되지 않은 상태에서 full dump·반복 dump·병렬 backup·전체 QA를 시작하지 않는다. 새 운영 migration과 Production 배포도 NO-GO다.

## 무료 도구와 실행 준비

- PostgreSQL 17 클라이언트: `pg_dump`, `pg_dumpall`, `pg_restore`, `psql` (무료, [Windows 안내](https://www.postgresql.org/download/windows/)). 서버는 17.6이므로 검증한 17.11 등 **17.x 클라이언트**를 사용한다.
- Python 3 및 GnuPG ([Gpg4win](https://www.gpg4win.org/)은 Windows에서 무료 사용 가능).
- 현재 Cloud에는 PostgreSQL 17.11 Docker 클라이언트 이미지와 GnuPG 2.4.7이 있으나 native PG 도구는 PATH에 없다. DB 접속 credential도 없다. `npx supabase 3.1.0 db dump --help`는 확인했지만 명령 옵션/권한이 구버전 문서와 달라 연결하지 않았다.

준비한 [secure_manual_backup.py](../../../tools/secure_manual_backup.py)는 **기본 실행 시 버전/설치 여부만 확인**하고 DB에 접속하지 않는다. native PG17 도구가 준비된 사용자의 PC에서 실행하는 경로를 우선한다.

```powershell
python .\tools\secure_manual_backup.py
```

`MISSING`이면 준비되지 않은 것이다. PATH 설정 후 재확인한다. 실행 전 다음을 사람이 확인해야 한다.

1. High CPU와 반복 conflict 요청이 진정됐고 저부하 시간을 확보했는가.
2. Dashboard Connect의 session pooler가 코드의 host/user와 일치하는가. 현재 준비 값은 `aws-0-ap-northeast-2.pooler.supabase.com:5432`, database `postgres`, user `postgres.zbdnvdjleipnrprpwqyd`다. 다르면 추측으로 실행하지 않는다. transaction pooler는 사용하지 않는다.
3. Git/공유 폴더/OneDrive 등 자동 동기화 경로 밖의 로컬 폴더에 본인만 접근 가능한 ACL을 설정했는가. Windows의 chmod만으로 ACL이 안전하다고 간주하지 않는다.
4. GPG 공개키의 전체 fingerprint를 실제 수신자와 별도 확인했고, 복호화 private key가 안전한 다른 위치에 보관돼 있는가. 키/DB 비밀번호는 채팅에 보내지 않는다.
5. TLS verify-full용 신뢰 CA/system trust가 준비됐는가. SSL 실패를 `disable`/`no-verify`로 우회하지 않는다.

그 뒤의 실제 backup은 이 예처럼 사용자가 로컬에서 시작한다. fingerprint는 공개값이며 DB 비밀번호는 **숨김 프롬프트에서만** 입력한다. 명령줄에 비밀번호/연결 URI를 넣지 않는다.

```powershell
python .\tools\secure_manual_backup.py --execute --low-load-confirmed --output-dir "C:\BAERURI-PrivateBackup" --recipient "REPLACE_WITH_VERIFIED_FULL_FINGERPRINT" --windows-private-dir-confirmed
```

이 명령은 이번 작업에서 실행하지 않았다. 필요하면 `--ssl-root-cert "C:\private\trusted-ca.crt"`로 검증한 CA 파일을 지정한다. 인증/호스트 검증에 실패하면 멈추고 로컬에서만 원인을 확인한다.

### 도구가 지키는 경계

- source connection을 읽기 전용으로 고정하고 단일 pg_dump 프로세스만 실행한다. 병렬 jobs/role password export/clean/restore/데이터 수정 명령이 없다.
- `roles.sql.gpg`(비밀번호 없는 역할/권한 근거)와 `database.dump.gpg`(custom archive)를 생성한다. public schema만으로 한정하지 않아 Auth/data/FK/RLS/grants도 보존할 수 있도록 한다. 권한 부족/누락/종료 코드는 성공으로 바꾸지 않는다.
- dump stdout을 GPG로 직접 흘려보내 평문 dump를 디스크에 저장하지 않는다. DB 비밀번호는 private temp pgpass에만 잠시 기록하고 실행 후 삭제한다. process argv/로그/소스에는 넣지 않는다.
- 출력은 새 private 디렉터리에 보관한다. 기존 archive 덮어쓰기 금지, export/encryption 실패 시 완료 파일로 rename하지 않음, Git 안 저장 거부. manifest에는 암호화 파일 hash·시각·크기 및 **restoreVerified=false**를 기록한다.
- custom archive는 한 일관된 데이터 snapshot이지만 roles export와는 별도 시점이다. 역할/DDL 변경을 중단하고, 실제 snapshot 이후 쓰기분의 RPO를 별도로 기록해야 한다.

이 방식은 **보존용 원본 archive 준비**다. raw pg_dump에는 Supabase 관리 schema/역할도 있으므로 새 Supabase 프로젝트에 무조건 import하지 않는다. 공식 CLI의 필터링과 달리 managed schema 권한/extension/기존 role 충돌이 있을 수 있다. 그 차이를 검토한 격리 복원 성공 전에는 배포 가능한 backup이라고 판정하지 않는다.

## 실제 격리 복원 절차 — 아직 미실행

1. encrypted archive의 hash와 manifest를 확인한다. private key와 backup 파일은 Git/Actions artifact에 올리지 않는다. 복호화도 제한된 환경에서 스트리밍하며 password를 명령줄에 넣지 않는다.
2. **운영과 다른** 전용 PostgreSQL 17/Supabase 호환 대상만 만든다. Docker network=none/공개 포트 없음, 외부 push/SMTP/OAuth/cron 실행 차단. 역할·Auth/Storage schema 및 extensions가 맞는 검증된 이미지/초기 schema가 필요하다. 실제 운영 host/connection은 복원 대상 설정에 넣지 않는다.
3. `gpg --decrypt` 출력을 `pg_restore --list`에 연결해 archive에 필요한 public/Auth 데이터와 schema/RLS/RPC/FK가 포함돼 있는지 확인한다. migration 이력, auth.users/identities 및 FK 연결, Storage metadata 포함 여부를 manifest로 체크한다. 목록 출력도 private하게 다룬다.
4. roles.sql.gpg를 private하게 검토해 target의 이미 존재하는 Supabase reserved role과 충돌하지 않는 **custom role/필요 grants**만 복원한다. 원본 role dump를 초기화된 Supabase에 맹목적으로 실행하지 않는다. DB role password는 포함하지 않았으므로 필요한 경우 target 전용 값으로 별도 구성한다.
5. 검증된 전용 target에만 `pg_restore`의 pre-data→data→post-data/ACL 순서와 공식 Supabase 절차를 적용한다. owner/grants, FK/트리거 및 확장 오류가 하나라도 나면 실패다. auth나 trigger를 생략해서 PASS로 처리하지 않는다. source 운영 role의 권한을 낮추거나 guard를 제거하지 않는다.
6. 회원·게스트 신청·납부·출석·경기 행 수/참조와 `auth.uid()` 연결, RLS/RPC/ACL, 운영 기능 read model을 확인한다. source snapshot 이후 변경분을 구분하고 일치시킨다. 실제 데이터/개인정보는 테스트 보고서에 출력하지 않는다.
7. DB dump에 들어 있지 않은 **Storage 파일 바이트**, OAuth/SMTP/JWT/API 설정은 별도 보관·복구해야 한다. 현재 운영 키를 격리 환경에 그대로 활성화하지 않는다. 새 대상의 JWT가 달라 기존 session은 재인증이 필요할 수 있다.
8. 성공 시 실제 복구 snapshot 시각, 암호화 파일 hash·비공개 위치, 검증 범위, restore 소요 시간(RTO)과 데이터 손실 구간(RPO)을 기록한다. 격리 자원은 소유권을 확인해 정리한다. 실패/미검증 상태이면 운영 migration을 적용하지 않는다.

운영 Dashboard의 Restore/PITR 복원 버튼이나 운영 restore RPC는 사용하지 않는다. 복원이 필요하다는 것은 운영 복원 승인이 있다는 뜻이 아니다.

## 이번에 실행한 검증과 남은 승인

- 무료 backup 준비 도구: 합성 데이터 + 일회성 GPG 키로 6/6 보안 테스트 PASS (암호화 binary roundtrip, dump 실패 시 미완성 처리, 덮어쓰기 거부, Git/공유 디렉터리 거부, Auth/ACL 보존 옵션).
- 실제 운영 dump/restore: **NOT RUN**. 위 테스트는 운영 backup 복원 성공 증거가 아니다.
- 개인정보 보완 SQL20/REST6/변경 GUI/build는 이전 결과를 재사용한다. 추가 변경은 backup 준비 도구/문서뿐이며 프런트·DB 기능 QA를 다시 반복하지 않았다.

남은 사람의 조치/승인: conflict 재시도 유입원 확인·중지/새 상태 조회, 저부하 backup 시간과 private 저장/복호화 수단 준비, 실제 수동 backup의 격리 복원 확인, exact Redirect allow list 등록 및 실제 OAuth 시험 승인, 개인정보 보관안 최종 확정. 이후에도 **운영 migration 1개와 Production 배포는 별도 승인**이다. 비용이 발생하는 요금제 변경은 하지 않는다.
