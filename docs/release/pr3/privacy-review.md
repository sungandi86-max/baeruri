# PR #3 개인정보 보완 — 최종 배포 CONDITIONAL

사용자 Dashboard 확인(자동 backup/PITR 미지원, Redirect 목록 비어 있음)과 CPU 진단/무료 backup 준비는 [후속 보고서](manual-backup-cpu.md)를 우선 참조한다.

기준 SHA: `5ef9eb050e237dc0a59d120b205ac170b6e1e585`.
별도 구현 브랜치: `codex/meeting-guest-privacy-20261110`.
보관기간/삭제·가명화 정책은 운영 기준으로 승인됐지만 DB·cron·계정·보관 데이터에는 아직 적용하지 않았다.

## 승인된 개인정보 운영 정책 — 수동 처리

승인된 모든 활성 운영진은 직책 구분 없이 같은 게스트 관리 권한을 가진다. 모임장 또는 지정 운영진이 개인정보 관리 책임을 맡되, 대표 운영진 전용 서버 권한은 만들지 않는다. 이번 릴리스에는 자동 삭제·자동 가명화 작업을 추가하지 않으며 Production 적용과 실제 개인정보 처리는 **NOT RUN**이다.

- 최소 수집: 초대 신청에 필요한 실명, 성별, 급수, 연령대와 인증 연결만 수집한다. 연락처·생년월일·사진을 추가 입력받지 않는다.
- 이용 범위: 초대받은 정모와 본인 경기/신청 상태에 한정한다. 다른 정모, 회원 명부, 다른 게스트 신원은 공개하지 않는다.
- 취소·미선정·노쇼: 정모 종료 후 30일 안에 문의 처리를 끝내고 불필요한 참가자 PII를 삭제하거나 가명화한다.
- 참석자: 정모 종료 후 30일 안에 불필요한 참가자 PII를 삭제하거나 가명화한다. 금액·납부일·정산 결과처럼 별도 보존이 필요한 회계 기록은 승인된 회계 보존 기준과 접근 통제로 분리하며, 불필요한 실명 명부와 함께 보관하지 않는다.
- 예외: 분쟁·환불 등으로 기한을 연장하면 목적, 담당자, 대상 필드, 새 만료일, 승인자를 비공개 운영 기록에 남긴다.

### 수동 처리와 관리자 검증

1. 소유자가 정모 ID와 종료 시각을 기준으로 30일 대상자를 비공개 관리 화면/읽기 전용 조회에서 확인한다. 초대 토큰, 세션, 원문 개인정보를 로그나 PR에 복사하지 않는다.
2. 정식 회원 전환, 다른 활성 정모 자격, 미완료 환불·분쟁, 회계 보존 대상 여부를 먼저 분리한다. FK로 연결된 신청·결제·출석·경기 행을 일괄 삭제하지 않는다.
3. 승인된 관리자 한 명이 대상 필드와 처리 방식을 재검토한 뒤, 별도 승인된 운영 절차로 불필요한 프로필 필드를 삭제하거나 가명화한다. Auth 사용자/identity와 admission 연결은 접근 판정에 영향을 주므로 이번 migration이나 자동 job으로 변경하지 않는다.
4. 다른 관리자가 읽기 전용으로 대상 정모의 접근 거부, 회원 명부 비노출, 불필요 PII 부재, 회계 기록 분리, 참조 무결성을 확인한다. 집계 결과와 처리 시각/담당자/승인자만 비공개 기록에 남기고 개인별 원문은 증거에 포함하지 않는다.
5. 검증이 실패하면 추가 삭제를 중단하고 접근 제한을 유지한 채 원인을 조사한다. 파괴적 schema rollback이나 기존 RLS 완화로 복구하지 않는다.

초대 발급은 `created_by`·`created_at`, 철회·재발급은 `revoked_by`·`revoked_at`으로 처리자와 시각을 남긴다. 승인·거절 및 수동 개인정보 처리 기록은 작업 종류·처리자·시각·대상 정모와 비식별 대상 키만 비공개 운영 기록에 남긴다. 삭제하거나 가명화한 개인정보 원문, 초대 토큰, 세션 값은 감사 기록에 복사하지 않는다.

## 이번에 해소한 항목

| 경로 | 변경 및 검증 |
|---|---|
| 미확정 게스트 명단 | `get_member_directory`는 등록형·초대형 게스트 모두 본인/운영진 이외의 미확정 신원을 제외한다. 정식 회원은 확정·attending 게스트만 동일 정모 당일·종료 전 범위에서 조회한다 |
| 확정 게스트 최소 공개 | 비운영진 응답에서는 다른 게스트의 DOB/출생연도/성별/사진을 제거한다. 이름·급수는 정모 운영 범위만 허용하며, 연령대는 기존 운영진 경기 roster에서 사용한다. 정식 회원의 기존 directory와 본인 프로필은 유지한다 |
| 외부 게스트 코트 응답 | 본인 현재 경기만 조회한다. 다른 초대형/기존 등록형 게스트는 이름을 `게스트 참가자`, 급수를 null로 반환한다. 상대 게스트의 ID·연령대·개인 프로필은 보내지 않는다. 본인 정보와 필요한 정식 회원 코트 표시는 유지한다 |
| 클라이언트 표시 | 급수 null을 문자열 `null`로 표시하지 않도록 변경. 팀 구분과 본인 코트 표시 유지 |
| 종료 후 접근 | 같은 JWT로도 정모 종료 시 본인 guest RPC가 거부되고 일반 참가자 guest 명단도 비공개됨을 재검증 |

기존 8개 복구 migration에는 변경이 없고 운영 게스트 migration은 아직 적용 0건이다. 따라서 **미적용 게스트 migration 한 개의 함수 정의만 보완**했으며 신규 운영 migration version을 늘리지 않았다. 종전 SHA/SQL hash로 새 코드를 승인한 것으로 간주하면 안 된다. 최종 승인에서는 이 후속 커밋과 새 SQL hash를 사용한다.

## 표적 검증 결과

- PostgreSQL 17.11 network=none: 복원된 77개 version 각 1회 적용 PASS.
- 변경된 directory/guest status 중심 SQL 20/20 PASS: 미확정 등록형/초대형 노출 금지, 확정/같은 정모/정식 참가자 조건, 운영진 조회, 본인 프로필, 양방향 다른 게스트 마스킹, 종료 후 이전 JWT 거부.
- 실제 격리 PostgREST 6/6 PASS: 일반/운영진/다른 정모 directory, 외부 게스트 두 계정의 마스킹 응답, 외부 directory 직접 호출 거부.
- 변경 화면 Chromium 390/1280px PASS: null/undefined 표시 없음, 팀 구분 유지, 가로 overflow 없음. [390px](../../qa/meeting-guest-invites/privacy-court-390.png) / [1280px](../../qa/meeting-guest-invites/privacy-court-1280.png).
- Build PASS. 기존 chunk/module-type 경고는 유지.
- 기존 정원/입금/출석/자동·자유대진·동시 신청 업무 SQL은 변경하지 않았다. 변경 없는 전체 QA 및 6개 해상도 전체 시나리오는 반복하지 않았다.
- 생성한 테스트 행/Auth/JWT는 전부 합성이며 실제 백업/실제 OAuth 복원 증거가 아니다. 테스트 자원은 소유권 확인 후 정리한다.

재현 (격리 Docker가 필요한 명령):

```bash
python3 tests/guest-invites/run.py --schema-only
python3 - <<'PY'
import sys,pathlib
sys.path.insert(0,'tests/guest-invites')
from run import sql
print(sql(pathlib.Path('tests/guest-invites/privacy.sql').read_text()).strip())
PY
python3 tests/guest-invites/privacy_rest.py
python3 tests/guest-invites/cleanup.py
npm run dev -- --host 127.0.0.1 --port 4195
# 별도 터미널, 환경의 Playwright/Chromium 사용
node tests/browser/meeting-guest-privacy.cjs
npm run build
```

## 최소 수집과 보관/식별 분리 제안

앱 직접 입력은 실명·성별·급수·연령대뿐이다. 실제 생년월일/출생연도/전화/이메일/사진을 게스트 신청에 추가하지 않는다. 기존 Kakao OAuth의 `profile_nickname profile_image` scope는 변경하지 않았으므로 공급자 식별자·닉네임/사진 등 Auth 메타데이터가 생길 수 있다. “전체 시스템에 4개 값만 저장된다”고 안내하지 않는다. OAuth 데이터 처리 안내와 scope 최소화 가능성은 기존 회원 로그인 호환성을 확인한 뒤 운영자가 확정한다.

### 정모 종료 후 30일 운영 기준

- 취소·미선정·미참석 신청의 불필요한 식별정보는 정모 종료 후 30일 안에 삭제하거나 가명화한다. 정산·환불·분쟁 예외는 목적, 담당자, 보관 대상과 종료 기한을 별도로 기록한다.
- 기존 등록형 게스트의 정식 앱 회원 프로필은 특정 정모 신청이 취소됐다고 삭제하지 않는다. 정모 신청/메모 등 해당 업무 기록과 회원 계정의 보관정책을 분리한다.
- 초대형 projection은 해당 정모 전용이므로 기간 종료 후 이름 대체/불필요한 성별·급수·연령대·메모 최소화를 우선 검토할 수 있다. 현재 자동 job, 보관기한 컬럼, 익명화 RPC는 추가하지 않았다.

### 참석·경기·정산

- 실제 참석자의 불필요한 실명·프로필 연결도 정모 종료 후 30일 안에 삭제하거나 가명화한다. 정산/환불/분쟁에 필요한 기록은 별도 보관 기준과 접근 통제로 분리하고, 예외 연장은 목적·기한·승인자를 기록한다.
- 경기 결과/점수/코트/정산 일자·금액과 실명/Auth UID 연결을 분리한다. 장기 통계는 재식별 위험을 확인한 비식별 집계만 남기는 방향을 권장한다. 결제 원장은 필요한 증빙 기간을 별도로 결정한다.
- projection `members.id`를 삭제하면 신청·출석·결제 cascade나 경기 player SET NULL 등으로 기록이 손상될 수 있다. FK 참가자 키를 보존하는 가명화와 식별 연결 제거를 분리 검증한다. 원장/수정 이력도 삭제하지 않는다.
- admission/Auth UID를 유지하면 완전 익명화가 아니라 재연결 가능한 가명화다. admission을 먼저 삭제하면 `is_meeting_invite_guest()` 분류가 바뀔 수 있다. 다른 활성 정모, 기존 회원 전환, Auth FK, 로그인 세션을 확인하고 접근 차단 유지 방법을 함께 승인해야 한다.
- 운영진 알림 본문/metadata, 메모, 로그, Auth 공급자 메타데이터와 암호화 백업에도 이름이 남을 수 있다. 이름 필드 하나만 바꾸고 익명화 완료로 보고하지 않는다. 백업 만료/복원 후 재처리 방침도 필요하다.

**운영 전 확인:** 개인정보 안내문에 이 기준을 반영하고 책임 운영진을 지정한다. 실제 삭제·가명화는 승인된 수동 절차와 이중 확인을 거쳐 수행하며, 이번 migration이나 배포 준비에서 자동 실행하지 않는다.

## 백업/PITR 읽기 전용 확인

프로젝트 ACTIVE_HEALTHY, PostgreSQL 17.6, migration 76개, 신규 게스트 migration 적용 0건을 다시 확인했다. 연결된 조직의 현재 `plan=free`, `tier=tier_free`도 읽기 전용 API로 확인했다. 상태가 HEALTHY인 것은 백업 존재나 복원 가능성의 증거가 아니다.

| 항목 | 이번에 확인한 사실 | 상태 |
|---|---|---|
| Supabase 백업 기능 | 현재 공식 문서는 Pro/Team/Enterprise 일일 백업, Free 수동 export 권장으로 안내 | 플랫폼 지원 확인 |
| PITR 제품 지원 | 공식 문서상 Pro/Team/Enterprise 유료 add-on이며 compute 조건 존재 | 제품 지원 확인 |
| 현재 프로젝트 요금제 | get_organization에서 plan=free/tier_free 확인. 관리형 일일 백업 보장 대상이 아님 | Free 확인 |
| 최신 성공 백업 시각 | 자동 backup은 사용자 Dashboard에서 미제공 확인. 최신 수동 backup 시각/파일 증거는 없음 | 수동 backup 미확인 |
| 현재 요금제의 PITR 지원 | Free는 공식 PITR 지원 요금제가 아님. 실제 설정/복구 범위 목록을 조회한 것은 아님 | 현재 요금제 미지원 |
| 실제 운영 백업 격리 복원 | 읽을 수 있는 backup 파일/복원 증거 없음. 합성 fixture로 대체하지 않음 | NOT RUN |

관리 API/DB 연결 credential binding 없음, 환경에 SUPABASE_ACCESS_TOKEN/DB 접속 정보도 등록되지 않았음을 값 노출 없이 확인했다. 공유 desktop은 `ccarenv_b64_Y2NhcmVudl85ZjY1NWFkNDRlOWM4MTkxODQ3YzU3NWY3ZDM3YmI1NA`, enabled=true/state=unknown이고 js 제어 도구가 제공되지 않아 인증 Dashboard도 검사하지 못했다. 연결됐다고 주장하거나 비밀값을 다른 곳에서 가져오지 않았다.

현재 Free에서는 관리형 backup/PITR에 의존하지 않고 수동 암호화 백업의 격리 복원을 우선 준비한다. 요금제 변경은 하지 않았다. 필요한 최소 사람 조치: [Backups](https://supabase.com/dashboard/project/zbdnvdjleipnrprpwqyd/database/backups/scheduled)와 [PITR](https://supabase.com/dashboard/project/zbdnvdjleipnrprpwqyd/database/backups/pitr)에서 성공 상태/시각 및 복구 범위를 확인한다. 백업이 없으면 안전한 비공개 암호화 export를 준비하고 별도 Supabase 호환 PostgreSQL 17에서만 복원한다. 평문 backup/비밀번호/키를 채팅·Git·Actions artifact에 보내지 않는다. Auth/Storage/roles 및 실제 파일 객체의 포함 여부를 검증하고 hash·위치·RPO/RTO만 기록한다. 운영 프로젝트 복원 버튼이나 restore RPC는 호출하지 않는다.

공식 근거: [Backups](https://supabase.com/docs/guides/platform/backups). 실제 프로젝트 백업 및 복원 증거가 확보되기 전에는 배포 차단을 해제할 수 없다.

## OAuth 설정과 안전한 실제 시험 순서

코드의 redirect helper는 기준 SHA와 동일하며 외부 origin/query/fragment를 허용하지 않는다. 사용자 Dashboard 확인으로 Supabase Redirect URLs가 현재 빈 목록임을 확정했다. Kakao 활성/provider 세부 설정은 별도 미확인이다. 필요한 두 URL을 구분한다.

- Kakao Developers Redirect URI: `https://zbdnvdjleipnrprpwqyd.supabase.co/auth/v1/callback` — 기존 callback 유지.
- Supabase [Redirect URLs](https://supabase.com/dashboard/project/zbdnvdjleipnrprpwqyd/auth/url-configuration): `https://baeruri.vercel.app/guest/invite/*` 및 기존 회원 홈 복귀 URL. 다른 도메인에서 발급하면 해당 exact origin을 별도 검토한다.

안전한 순서:

1. 먼저 프로젝트 backup/복구 증거와 테스트 대상/계정을 확정한다. 별도 승인된 Supabase 시험 프로젝트 + 소유자 관리 Kakao 시험 앱/계정을 우선한다. 새 프로젝트 생성·요금/설정 변경은 승인 대상이다.
2. Dashboard URL 값과 provider 활성 여부만 읽고 비밀값은 노출하지 않는다. 현재 Site URL과 기존 callback은 임의 변경하지 않는다. Preview를 사용할 때는 그 exact origin의 초대 경로만 한시 허용한다.
3. 별도 승인 후 필요한 allow list를 등록하고, 시험 DB에만 migration을 적용한다. 운영 DB를 연결한 Preview의 로그인도 Auth/session·신청 쓰기를 일으킬 수 있으므로 읽기 전용으로 간주하지 않는다.
4. 로그아웃 링크 preview→Kakao 로그인→같은 초대 경로 복귀→회원 가입 폼 없이 신청→동일 신청 재조회→선정/입금/체크인→본인 코트 및 다른 게스트 마스킹을 확인한다.
5. 기존 회원의 홈 로그인 유지, 다른 계정/정모 치환 거부, 로그인 중 만료/철회, 정모 종료 후 이전 JWT 차단을 확인한다. 운영 시계/운영 행사 상태를 시험 목적으로 바꾸지 않는다.
6. 테스트 증거에 token/session/개인정보를 가리고 임시 Redirect 설정·자원만 승인된 범위에서 정리한다. 인증 자동제어가 안전 판별에서 막히면 재시도·우회하지 않고 NOT RUN으로 기록한다.

실제 로그인 시험은 이번에 실행하지 않았다. 현재 설정 증거와 별도 쓰기 승인이 없으므로 실제 OAuth 조건은 계속 CONDITIONAL이다.

## 현재 배포 판정과 승인 지점

- 개인정보 노출 코드 보완 및 표적 검증: **PASS** (권장안 검토용, 운영 적용 없음).
- 보관기간/수동 삭제·가명화 정책 및 운영진 공통 관리 권한: **APPROVED**, Production 적용·실제 처리는 NOT RUN.
- 최신 백업/PITR/실제 복원: **CONDITIONAL**, 증거 미확인.
- 실제 OAuth 설정/왕복: **CONDITIONAL**, 설정 증거 및 안전한 테스트 승인 필요.
- 운영 migration/Production 배포/main 병합: **NOT RUN**, 별도 승인 필요.

따라서 **현재 실제 배포 가능 여부는 NO-GO / CONDITIONAL**이다. 개인정보 운영 기준은 승인됐지만 코드 보완만으로 백업·OAuth의 실제 증거를 대체하지 않는다. 기존 [적용/롤백/점검 절차](README.md)는 유지하되 이 문서가 개인정보 공개 범위와 최신 검증 결과를 대체한다.
