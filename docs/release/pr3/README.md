# Draft PR #3 배포 전 준비 — CONDITIONAL

후속 개인정보 보완 결과와 현재 승인 조건은 [privacy-review.md](privacy-review.md)를 우선 참조한다.

## 이번 통합의 미실행 항목과 배포 순서

- `20261110153308_court_stale_conflict_no_retry.sql`은 Production에 이미 적용된 역사 소스이며 재실행하지 않는다.
- 신규 게스트 migration, Supabase Redirect URL 변경, 실제 Kakao 왕복, Production migration, Vercel Production 배포는 모두 **NOT RUN**이며 각각 별도 승인이 필요하다.
- Supabase Redirect URL 후보는 정확히 `https://baeruri.vercel.app/guest/invite/*`이고, Kakao callback은 기존 `https://zbdnvdjleipnrprpwqyd.supabase.co/auth/v1/callback`을 유지한다. 광범위한 `*.vercel.app/**` wildcard는 허용하지 않는다.
- 승인 후 순서는 서버 migration → 읽기 전용 postflight → 호환 프런트 배포 → 실제 smoke다. smoke는 초대 생성 → Kakao 로그인 → 원 초대 경로 복귀 → 초대 정모 신청/본인 코트 → 다른 정모·회원 정보 거부를 확인하며 token/session/개인정보를 증거에서 가린다.
- 실패 시 신규 초대 발급을 중지하고 승인된 철회 절차를 사용한다. additive schema와 기록을 자동 삭제하거나 RLS를 완화하지 않으며, 프런트 복귀도 별도 승인 후 수행한다.

최종 배포 준비 기준: `259ce599263b535897daa00dc120804728bf7342`. 이 준비 변경은 이미 운영에 적용된 migration 소스 8개를 복구하고, 미적용 게스트 migration 하나에 운영진 공통 권한과 초대 철회 처리자 감사 필드를 포함한다. 운영 DML/DDL, Auth 설정 변경, 백업 생성/복원, Production 배포, main 병합은 실행하지 않았다.

## 판정

| 항목 | 판정 | 근거 / 남은 조건 |
|---|---|---|
| migration 소스 정합성 | PASS | 운영 이력 77개 대조. 원 version/name 8개와 이미 적용된 `20261110153308` 소스를 보존. 저장소 78개 중 신규 pending은 `20261110235405` 한 개. history repair/재적용 없음 |
| 변경 경로 검증 | CONDITIONAL | migration 계획 테스트 4/4 및 운영 77개/local 78개/pending 1개 대조 PASS. 최종 게스트 SQL SHA-256은 `25d6c3cfbfd476b0d0706642e67d0f3e07549679f0a36bafc3399de85ed01159`. 운영진 공통 권한과 `revoked_by` 추가 전 격리 DB 증거는 재사용하되, 이 두 변경의 PostgreSQL 실행 검증은 Docker daemon 부재로 NOT RUN |
| 기존 기능 호환성 | PASS / 조건부 운영 확인 | 선정·결제·출석·회원/게스트 신청·경기·자유대진·체크인 RPC 8종 정의 해시가 운영과 격리 DB에서 일치. 기존 기능/보안/REST/경합/Node/build/GUI 증거 재사용. 실제 운영에 새 기능을 실행한 것은 아님 |
| 운영 데이터 사전 정합성 | PASS | 집계만 조회. 게스트 신청/결제 중복 및 신청/결제/출석 고아 참조 0, 미검증 public 제약 0, public RLS 비활성 테이블 0. 개인별 원문 조회 없음 |
| 게스트 최소 수집·만료 | PASS / 정책 조건 | 앱 입력은 실명·성별·급수·연령대. 생년월일/연락처/사진 입력 없음. DB는 매 RPC에 만료/철회/정모 상태를 확인. 기존 JWT로도 차단 검증됨. OAuth 공급자 메타데이터 및 익명화는 아래 별도 조건 |
| 백업·복구 | CONDITIONAL — 배포 차단 | 프로젝트 ACTIVE_HEALTHY는 확인. 백업 존재/생성 시각/복원 검증/PITR 범위는 확인 불가. 복구 가능하다고 판정하지 않음 |
| 실제 OAuth 설정/왕복 | CONDITIONAL — 배포 차단 | 필요한 URL/절차·기존 코드 점검 완료. 실제 allow list/provider 설정은 미확인, 실제 로그인 왕복 미실행 |
| 운영 적용·롤백·점검표 | PASS (준비만) | 아래 절차 작성. 실행 승인은 없음 |

소스 대조 증빙: [source-reconciliation.json](../../qa/meeting-guest-invites/source-reconciliation.json). 기존 검증: [QA 보고서](../../qa/meeting-guest-invites/README.md). 합성 DB 복원은 운영 개인정보 백업의 실제 복원 증거를 대신하지 않는다.

## Migration 대조와 중복 방지

복구한 이력은 다음 8개다. 파일명은 운영 `schema_migrations`의 version/name을 그대로 사용했다. SQL 문장 순서·내용은 일치하며 파일 끝 공백만 정규화했다. history 원문 hash와 복구 파일 hash를 모두 기록했다.

| Version | 운영 이름 |
|---|---|
| 20261107062848 | undo_member_checkin_guarded_20261107 |
| 20261107063449 | court_manual_plans_shared_safe_20261107 |
| 20261107063929 | guard_pending_manual_match_players_20261107 |
| 20261107064358 | allow_future_manual_plans_with_current_players_20261107 |
| 20261107070929 | fix_manual_plan_start_composite_return_20261107 |
| 20261107072438 | fix_manual_match_start_partner_limit_and_swap_20261107 |
| 20261107073016 | allow_pending_court_plan_start_after_play_without_queue_sync_20261107 |
| 20261107080453 | link_exact_manual_plans_to_started_matches_20261107 |

운영에는 이미 적용되어 있으므로 새 timestamp로 만들거나 다시 실행하지 않는다. `migration repair`, 이력 삭제/수정, 전체 `db push`를 이번 준비 작업에서 실행하지 않았다. 기존 QA fixture 8개도 보존하되 runner는 동일 version의 복구 파일과 내용을 비교하고 **한 번만** 선택한다. 내용 차이/중복 version은 실패 처리한다.

운영 적용 직전에 새 읽기 전용 이력을 다시 받아 local versions와 비교한다. 현재 기대 결과는 remote=77/local=78/pending=`20261110235405`이다. 누락/추가/해시 변화 또는 다른 pending이 있으면 NO-GO. `20261110153308`은 이미 적용된 이력이며 재실행하지 않는다.

최종 migration에는 `meeting_guest_invites.revoked_by`와 기존 `revoked_at`이 함께 있으며, 초대 생성·조회·철회 RPC는 `public.is_baeruri_operator()`로 승인·활성 `operator`와 `representative_operator`를 동일하게 허용한다. 테이블 직접 권한은 `public`, `anon`, `authenticated`에서 모두 회수된 상태를 유지한다. 최종 SQL로 격리 PostgreSQL에서 대표 운영진 생성/조회/철회, 일반 회원 `42501`, 철회 처리자·시각 기록을 확인하지 못하면 운영 적용을 시작하지 않는다.

## 승인된 개인정보 운영 기준 — 수동 처리

### 현재 구현과 한계

- UI 입력은 4개 필드뿐이며 초대 원문은 DB에 저장하지 않는다. identity/admission은 정모별로 분리하고 관리 원장 직접 조회를 금지한다.
- 종료/철회/만료 후 RPC는 이전 JWT에도 거부한다. 이는 접근 차단이며 **데이터 삭제·익명화는 아니다**. 이미 본 데이터나 사용자가 복사한 링크/화면까지 회수할 수는 없다.
- 기존 Kakao 로그인은 `profile_nickname profile_image` scope를 공통 사용한다. 게스트 UI에 사진 입력이 없어도 Auth 공급자 ID/닉네임/사진 등 공급자 메타데이터가 남을 수 있다. 별도 동의 안내에 이를 포함하고, 게스트에 불필요한 scope 축소는 Kakao 설정/기존 회원 회귀를 확인한 후 별도 승인한다. 이메일/전화번호를 추가 요구하지 않는다.
- 후속 별도 브랜치에서 `get_member_directory`를 확정·attending 게스트/동일 정모 당일/정식 참가자 범위로 좁히고, 외부 게스트 본인 코트 응답의 다른 게스트 신원도 마스킹했다. [개인정보 보완 및 표적 검증](privacy-review.md)을 참조한다. 30일 수동 삭제·가명화 정책과 운영진 공통 관리 권한은 승인됐다.
- 정모가 종료되면 일반 참가자 directory 경로도 종료 시각 조건으로 닫히며 운영진 업무 조회만 남는다. 자동 보관 만료/익명화 작업은 구현되어 있지 않다.

### 제안할 보관 기준 (법정 보존기간으로 단정하지 않는 운영안)

1. 미선정·신청 취소·미납/미참석 게스트: 정모 종료 후 30일 이내 문의 처리를 마치고 불필요한 PII를 삭제하거나 가명화한다.
2. 실제 참석/납부 게스트: 정모 종료 후 30일 이내 불필요한 PII를 삭제하거나 가명화한다. 정산·환불/분쟁 때문에 예외가 필요하면 목적/담당자/기한을 기록하고 필요한 항목만 제한 보관한다.
3. 금액·납부일·결과·경기 구조는 회계/운영 필요 기간을 따로 승인한다. 필요한 경우 식별이 분리된 참가자 키로 남기며 해당 키를 실명 목록과 함께 보관하지 않는다.
4. 백업에도 개인정보가 있으므로 암호화·보관기간·삭제/복원 시 재익명화 정책을 같이 정한다.
5. 승인된 모든 활성 운영진은 직책 구분 없이 초대 발급·철회, 신청 조회·선정·거절과 수동 개인정보 처리를 수행한다. 일반 회원·게스트는 서버 권한 검사로 차단한다.
6. 처리 이력에는 작업 종류·처리자·시각과 비식별 대상 키만 남기며 삭제한 개인정보 원문, 토큰, 세션은 남기지 않는다.

### 안전한 익명화 원칙

현재 projection `members.id`는 신청·결제·출석·경기 및 자유대진 계획과 연결된다. 행 DELETE나 Auth 계정 일괄 삭제는 cascade/SET NULL/기록 손상을 일으킬 수 있으므로 금지한다. 현재 FK 구조에서 먼저 삭제하지 않고 이름 대체, 불필요한 성별·급수·연령대/메모 제거 등 **가명화**를 별도 검증한다. 관련 operator notification 본문/metadata, Auth 사용자 메타데이터, 로그/백업도 범위에 포함한다. `members.name`만 바꾸고 완전 익명화됐다고 보고하지 않는다.

Auth UID 연결을 admission에 남기면 재연결 가능한 **가명화**다. 반대로 admission만 먼저 지우면 `is_meeting_invite_guest()`의 계정 분류가 달라질 수 있다. 활성/다른 정모·정식 회원 전환 여부를 확인하고 접근 제한 유지 방법을 함께 설계한 별도 익명화 작업이 필요하다. 진정한 익명화/계정 삭제는 이 관계와 모든 참조를 검증한 후 별도 승인·실행한다. 이번 작업에서는 실제 개인정보를 변경하지 않았다.

## 백업·복구 확인 결과와 최소 후속 조치

운영 프로젝트 `zbdnvdjleipnrprpwqyd`는 ACTIVE_HEALTHY / PostgreSQL 17.6이다. 후속 privacy review에서 현재 조직의 Free 요금제도 읽기 전용으로 확인했다. Free에서는 관리형 백업/PITR에 의존할 수 없으며 실제 수동 백업·복원 증거는 아직 미확인이다. 연결된 MCP에는 backup-list/Auth-config 조회가 없고, 현재 환경에는 관리 API/DB 접속 credential binding 및 공유 브라우저 js 제어 도구가 없다. 진단 환경 ID는 `ccarenv_b64_Y2NhcmVudl85ZjY1NWFkNDRlOWM4MTkxODQ3YzU3NWY3ZDM3YmI1NA`이며 desktop은 enabled=true/state=unknown, desktop js/open_in_codex 도구는 제공되지 않았다. 인증 브라우저가 연결됐다고 간주하지 않았다. 따라서 다음은 전부 **미확인**이다: 최신 성공 백업 시각, 암호화 파일 위치/해시, PITR 활성 여부/earliest/latest recovery point, 실제 복원 결과, RPO/RTO.

운영자는 [Backups](https://supabase.com/dashboard/project/zbdnvdjleipnrprpwqyd/database/backups/scheduled)와 [PITR](https://supabase.com/dashboard/project/zbdnvdjleipnrprpwqyd/database/backups/pitr)에서 성공 백업 및 복구 범위를 확인한다. 비밀값 없이 시각/상태/복원 검증 결과만 인계하면 된다. Free에서 사용 가능한 백업이 없으면 안전한 로컬 접속을 마련해 수동 논리 백업과 별도 복원 검증이 필요하다. **백업 메타데이터/복원 증거가 없으면 신규 migration을 승인해도 실행하지 않는다.**

수동 백업 시 schema·data·roles/grants/RLS/RPC·migration 이력과 Auth 사용자/identities/FK 포함 여부를 파일별 manifest로 확인한다. 공식 CLI의 기본 schema dump만으로 Auth/data/roles가 모두 보존됐다고 간주하지 않는다. 사용 CLI 버전의 `--help`와 실제 dump 포함 항목을 확인하고, 제외된 managed schema는 공식 절차에 따라 별도 준비한다. 비밀번호는 프롬프트/비밀 파일로 입력하며 명령줄·로그·채팅에 넣지 않는다. dump는 비공개 제한 디렉터리에서 암호화하고 암호화본 hash만 기록한다. Git·Actions artifact·공개 저장소에 넣지 않는다.

실제 운영 복원 검증은 Supabase 호환 PostgreSQL 17 환경의 일치하는 Auth/Storage 서비스·확장·역할을 사용한다. 외부 통신/cron/push/OAuth 발송은 차단하고 운영 접속을 복제하지 않는다. roles→schema→data 및 공식 복원 절차를 따르되 FK/트리거·RLS·권한을 최종 상태로 복구한 뒤 Auth UID 연결, 주요 행 수, 참조/정산, 함수/ACL, 로그인 재인증 경로를 확인한다. Storage **파일 바이트**와 OAuth/SMTP/JWT/API 설정은 DB dump만으로 복원되지 않으므로 별도 보존이 필요하다. 프로필 사진을 쓰는 기존 회원의 Storage 객체도 빠뜨리지 않는다. 실제 복원에 성공한 뒤 소요 시간과 복구 시점/RPO를 기록한다.

공식 참고: [Backups](https://supabase.com/docs/guides/platform/backups), [CLI dump](https://supabase.com/docs/reference/cli/supabase-db-dump), [Backup/restore](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore). 문서 확인은 백업 존재의 증거가 아니다.

## Kakao OAuth 설정·실제 시험 절차

서로 다른 두 redirect 설정을 구분한다.

| 위치 | 필요한 값/확인 |
|---|---|
| Kakao Developers의 OAuth Redirect URI | `https://zbdnvdjleipnrprpwqyd.supabase.co/auth/v1/callback` (기존 Supabase callback 유지) |
| Supabase Auth Site URL | 실제 canonical 앱 origin 확인. 현재 Production 서비스는 `https://baeruri.vercel.app` |
| Supabase Redirect URLs | `https://baeruri.vercel.app/guest/invite/*` — 토큰 한 segment만 허용. 기존 홈/정식 회원 return URL 유지 |
| 다른 Production 별칭 | `funandcock.vercel.app`에서 링크를 발급할 경우 그 정확한 origin도 별도 승인/등록하거나 canonical origin만 사용 |
| Preview 시험 | 시험할 Preview origin의 `/guest/invite/*`만 한시 허용. 전체 `*.vercel.app/**`를 운영에 열지 않음 |

추측으로 Site URL이나 Kakao key/provider를 바꾸지 않는다. `redirectTo`는 현재 origin + 64자리 hex 토큰 경로만 통과하며 외부 URL·protocol-relative·query·fragment 치환은 홈으로 복귀한다. 인증 후에도 DB에서 초대를 다시 검사한다. OAuth 실제 allow list 값과 provider 활성 설정은 아직 조회/변경하지 않았다.

권장 실제 시험은 승인된 별도 Supabase 시험 프로젝트와 소유자가 관리하는 Kakao 시험 앱/계정으로 수행한다. 이 역시 프로젝트 생성/설정/비용 승인은 별도다. 운영 프로젝트로 Preview만 띄우고 로그인하면 Auth session/user 및 신청 데이터를 만들 수 있으므로 읽기 전용 시험으로 취급하지 않는다. 운영에서 시험하려면 시험 계정/정모/금액 및 기록 보존·취소까지 별도 승인한다.

시험 순서: 유효 링크 발급→로그아웃 상태 preview→카카오 로그인/동의→**같은 링크 경로** 복귀→정식 회원 가입 폼 없이 신청→새로고침/재로그인 동일 신청→운영진 선정→납부 확인→체크인→자동/자유대진의 본인 코트 조회. 이어서 다른 계정/다른 정모 치환·중복 탭·로그인 중 만료/철회·정모 종료·기존 회원 기존 홈 로그인을 확인한다. 만료된 링크를 시험하려고 운영 시계를 바꾸지 않는다. 로그/스크린샷은 token·session·실제 개인정보를 가린다. 인증 브라우저 제어가 안전 판별로 막히면 재시도/우회하지 않고 NOT RUN으로 남긴다.

공식 참고: [Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls), [Kakao](https://supabase.com/docs/guides/auth/social-sign-in/auth-kakao).

## 운영 적용 순서 — 아직 실행하지 않음

1. 개인정보 수집/공개 범위·30일 수동 처리 정책은 승인됨. 배포 전 개인정보 안내문 반영과 책임 운영진 지정 여부를 확인한다. **별도 승인:** 백업/복원 증거와 OAuth 설정·시험 계획 확정. 실제 설정/시험 쓰기는 별도 승인한다.
2. 최종 승인 SHA·트리·신규 migration hash·현재 Production SHA를 고정한다. 새 Production 변경이나 운영 migration 추가가 있으면 재대조한다. PR은 Draft로 유지하고 main을 자동 병합하지 않는다.
3. 운영 저부하 시간/정모 비운영 시간과 담당자를 정한다. 기존 회원 신청·게스트 선정·입금·출석·경기 쓰기를 중단하는 방법과 해제 담당자를 승인한다. UI만 숨기는 것은 직접 RPC 쓰기 차단 증거가 아니다. 기존 cron/영구 guard를 임의로 수정·우회하지 않으며, 필요한 일시 중단도 별도 승인한다. 쓰기 중단을 입증하지 못하면 NO-GO.
4. [preflight-readonly.sql](preflight-readonly.sql)을 읽기 전용으로 실행하고 private release record에 저장한다. 적용 직전 백업/복구점과 write-freeze 이후의 데이터 변화가 없는지 확인한다. 예상 pending이 신규 1개인지 검사한다.
5. **사람 승인 C:** 정확한 신규 migration `20261110235405_meeting_guest_invitations.sql` 한 개 적용. 트랜잭션·짧은 lock timeout·실패 시 전체 rollback을 사용한다. 기존 77개 재실행, version repair, 데이터 초기화 금지. 실제 사용하는 Supabase 적용 수단의 migration 이력 기록이 동일 트랜잭션에 포함되는지 사전 확인한다. schema-only SQL 실행 후 이력이 누락된 상태로 남기지 않는다.
6. [postflight-readonly.sql](postflight-readonly.sql)로 총 78개/신규 1개, 기존 행 수 불변, RLS/ACL, 원 업무 RPC·cron·guard 해시 일치를 확인한다. 신규 `get_member_directory`와 의도한 내부 helper ACL 변경은 승인된 diff와 비교한다. 정상이라고 신규 게스트를 임의 생성하지 않는다.
7. **사람 승인 D:** 검증한 프런트 SHA를 Vercel Production으로 배포. READY·배포 SHA·실제 domain alias를 확인한다. DB 먼저→호환 프런트 순서를 지키며 쓰기 중단은 유지한다. 이전 프런트/신규 DB 혼용 중 초대 기능을 개방하지 않는다.
8. 승인된 OAuth 실계정 smoke test와 아래 점검표를 확인한다. 문제가 없을 때 담당자 승인으로 쓰기를 재개하고 제한적으로 초대 링크 발급을 시작한다. 신규 테스트 기록도 정상 운영 기록과 같은 보존/취소 절차를 적용한다.

## 롤백

- migration 트랜잭션 실패: COMMIT하지 않고 전체 rollback. 이력도 미적용인지 확인한다. 쓰기 중단 유지 후 원인 분석. 일부 SQL만 다시 실행하거나 기존 guard를 제거해 통과시키지 않는다.
- DB 적용 성공/프런트 배포 전 오류: 초대 기능을 열지 않고 중단한다. 파괴적 down migration은 하지 않는다. 기존 앱을 계속 쓰는지 여부는 RLS/회원 경로를 검증한 뒤 결정한다.
- 프런트 배포 후 오류: 새 초대 발급/신청을 중지하고, 이미 발급된 활성 링크는 승인된 철회 RPC로 처리한다. 이전 Production SHA로 Vercel 복귀는 별도 실행 승인 후 수행한다. 신규 table/columns·admission·projection·게스트 결제/출석/경기 기록은 보존하고 접근 차단 RLS/ACL도 유지한다. 오래된 프런트에서 초대 계정이 정상 화면을 못 보더라도 권한 보호를 해제하지 않는다.
- 보존 데이터 손상처럼 DB restore가 필요한 경우: 새 스냅샷/차이분과 정산 기록을 먼저 보존하고 복구점 이후 정상 거래의 손실 범위를 산정한다. **사람의 재승인** 후 검증된 백업에서 복원한다. 이 작업은 일반 코드 롤백과 다르며 자동 실행하지 않는다.

## 배포 후 점검표

- [ ] Production READY, 최종 승인 SHA와 실제 bundle/domain 일치.
- [ ] migration 총 78개, 신규 version 1개만 추가, 기존 77개는 재실행되지 않음.
- [ ] `revoked_by`/`revoked_at` 존재, invite table 직접 권한 없음, 초대 관리 RPC는 승인·활성 운영진 공통 권한이고 일반 회원은 거부됨.
- [ ] migration 직후 기존 행 수/참조 동일, 기존 cron·영구 guard 변화 없음.
- [ ] 기존 회원 Kakao 로그인·정모 신청·게스트 모집·입금·체크인·자동/자유대진 진입 유지.
- [ ] 초대는 로그인 전후 유효성을 검사하고 원 경로로 복귀, 정식 회원 역할 유지.
- [ ] 한 링크 한 계정, 중복 신청 1건, 예약석·입금 확인 전 편성 제한 유지.
- [ ] 본인 현재 코트만 보이며 다른 정모/회원/회비/과거 기록 직접 API는 거부.
- [ ] 철회/만료/정모 종료 후 이전 JWT도 거부. 익명 preview는 최소 6개 필드만 반환.
- [ ] 운영 로그·캡처에 token/session/개인정보 원문 없음. 신규 개인정보 안내/보관 담당자 지정.
- [ ] 복구점/백업 hash·위치·RPO/RTO와 긴급 중지·복귀 담당자가 인계됨.

현재 최종 판단은 **CONDITIONAL**이다. 개인정보 공개·보관 정책은 승인됐지만 최종 SQL의 운영진 공통 권한/철회 감사 필드 격리 PostgreSQL 실행, 백업/복원 증거, 실제 OAuth allow list/왕복 및 실제 변경 승인은 아직 충족하지 않았다. 기능 결함/데이터 불일치가 확인되거나 배포 직전 이력·hash가 다르면 FAIL/NO-GO로 전환한다.
