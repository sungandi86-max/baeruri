# BAERURI 정모별 채팅·공유 게스트 구현 계약

## 기준선

- 구현 브랜치: `codex/meeting-chat-shared-guest-20261111`
- 기준 commit: `478432b3cffa278f8e4a5ef1b04a8a8492654068`
- 기준 tree: `88747981be1b6f651ca54d60a741b56cc8c411eb`
- 기준 소스는 Draft PR #5 → #6 → #7의 순차 변경을 모두 포함한다.
- 포함된 배포 변경:
  - 게스트 초대·권한 기반: `20261110235405_meeting_guest_invitations.sql`
  - 정모별 공유 링크: `20261111121000_share_meeting_guest_invite.sql`
  - iPhone 하단 viewport 여백: `AppShell`의 `fixed inset-0` + `min-h-0` 구조
- PR #4의 리뷰 브랜치는 이 기준선과 갈라져 있으므로 전체 merge하지 않는다. 현재 Production에 적용된 stale-conflict DB 이력과 기준선에 이미 포함된 클라이언트 동작만 보존한다.

## 보존 불변조건

1. 기존 `members`, `meeting_guest_admissions`, `guest_applications`, `attendance`, `fee_payments`, 파트너 신청, 대기열과 경기 행은 일괄 변환하거나 삭제하지 않는다.
2. 소모임에서 확인된 정산은 BAERURI 결제 장부의 `paid=true` 또는 합성 `fee_payments` 행으로 기록하지 않는다.
3. `scoped_guest_no_direct_access`와 채팅 테이블 직접 접근 차단을 유지한다.
4. 공유 링크 소지만으로 참가·채팅 권한을 부여하지 않는다.
5. 시작했거나 종료된 경기의 선수·결과는 게스트 승인·철회 때문에 변경하지 않는다.
6. 모든 시간과 권한 판정은 서버가 수행한다. 클라이언트 시계·표시 상태는 권한 근거가 아니다.

## 공유 초대 상태 전환

### 링크

- 정모당 현재 활성 공유 링크는 하나다.
- 하나의 링크를 여러 Kakao Auth 사용자가 사용할 수 있다.
- 각 사용자는 `(auth_user_id, meeting_id)`당 하나의 admission과 참가 확인 요청만 가진다.
- 동일 사용자의 동일 제출 재시도는 기존 요청을 반환하고 프로필·판정·결제 데이터를 덮어쓰지 않는다.
- 링크 철회·재발급은 새로운 참가 확인 요청만 막는다. 이미 생성된 admission과 승인 상태를 삭제하거나 철회하지 않는다.

### 참가 확인 요청

새 링크 제출은 다음을 한 트랜잭션에서 만든다.

1. Auth와 Kakao provider 확인
2. 정모 한정 projection member
3. `meeting_guest_admissions`
4. `guest_applications(status='waiting', application_source='shared_invite')`

신청 시점에는 attendance와 payment를 만들지 않는다.

### 운영진 판정

운영진 RPC는 정모 행을 먼저 잠근 뒤 application/version을 확인한다.

| Action | 신청 상태 | 참석 상태 | 대기열 | 결제 장부 | 채팅 자격 |
| --- | --- | --- | --- | --- | --- |
| 참가 확인 요청 | `waiting` | 없음 | 없음 | 변경 없음 | 없음 |
| 초대 대상 확인·승인 | `approved`, `confirmed_at` 설정 | `attending`, `checked_in=false` | 기존 규칙에 따라 이용 가능 | 생성·수정 없음 | 시간 조건 충족 시 있음 |
| 거절 | `rejected` | `cancelled` 또는 없음 | 제거 | 변경 없음 | 즉시 없음 |
| 승인 철회 | `rejected` + 감사 이력 | `cancelled`, 체크인 해제 | 제거 | 변경 없음 | 즉시 없음 |
| 게스트 취소 | `cancelled` | `cancelled`, 체크인 해제 | 제거 | 변경 없음 | 즉시 없음 |

승인 감사 이력은 처리 운영진, 처리 시각, 이전/새 상태와 version, 작업 종류, `somoim_preconfirmed` 근거만 보관한다. 삭제한 개인정보 원문이나 결제 완료 주장은 감사 로그에 넣지 않는다.

### CAS와 동시성

- `guest_applications.request_version`은 1부터 시작하며 모든 판정에서 1씩 증가한다.
- stale expected version은 `PT409`로 거부한다.
- 정모-first 잠금 순서를 기존 attendance/selection/payment/court 함수와 동일하게 유지한다.
- 정원 계산은 기존 확정 회원과 이미 승인된 게스트를 포함한다. 경합 중 하나만 성공하고 부분 상태를 남기지 않는다.

## 기존 게스트 경로 종료 범위

- 신규 일반 게스트 회원가입과 기존 게스트 회원의 self-service 모집 신청을 서버와 UI에서 차단한다.
- 운영진의 공유 링크 발급, 참가 확인 요청 조회·승인·거절·철회, 과거 신청·결제·출석 조회는 유지한다.
- 기존 승인/대기/거절 게스트 회원 및 과거 기록은 삭제하거나 자동 전환하지 않는다.
- 기존 게스트에게 새로운 신청 경로를 안내하되 과거 경기·결제·출석 화면은 권한 범위 안에서 계속 조회 가능해야 한다.

## 채팅 접근 행렬

| 주체 | 추가 조건 | 시작 6시간 1분 전 | 정확히 시작 6시간 전~종료 전 | 종료~24시간 전 | 종료+24시간 정각 이후 |
| --- | --- | --- | --- | --- | --- |
| 운영진 | 활성 Auth + 기존 운영진 권한 | 읽기·쓰기 | 읽기·쓰기 | 읽기 전용 | 불가 |
| 정회원 | 승인·활성 + 해당 정모 `attendance_type='attending'` | 읽기·쓰기 | 읽기·쓰기 | 읽기 전용 | 불가 |
| 초대 게스트 | admission + `approved` + `confirmed_at` + 해당 정모 `attending` | 불가 | 읽기·쓰기 | 읽기 전용 | 불가 |
| waiting/rejected/cancelled/철회 게스트 | 해당 상태 | 불가 | 불가 | 불가 | 불가 |
| 타 정모 사용자·비로그인 | 자격 없음 | 불가 | 불가 | 불가 | 불가 |

- 게스트 입장 조건은 `server_now >= meeting_start_at - interval '6 hours'`다.
- 쓰기는 `server_now < meeting_end_at`, 읽기는 `server_now < meeting_end_at + interval '24 hours'`다.
- 종료+24시간 정각은 조회 불가이며 purge 대상이다.
- 시간 계산은 `Asia/Seoul` 기준이고 자정을 넘는 정모를 처리한다.
- 일정 변경 시 현재 일정으로 다시 계산한다. 이미 purge된 데이터는 일정 변경으로 복원되지 않는다.
- 정모 취소, 참석 취소, 승인 철회, 계정 비활성화는 즉시 접근을 차단한다.
- 현장 체크인은 사전 채팅 자격 조건이 아니다.

## 채팅 데이터·Realtime 계약

- 메시지 본문은 trim 후 1~1,000자 plain text다.
- 작성자 Auth/member/display name은 서버가 결정한다.
- `(meeting_id, sender_auth_user_id, client_message_id)`로 재시도 중복을 방지한다.
- 페이지는 `(created_at, id)` cursor로 50개씩 조회한다.
- 운영진 공지는 별도 message kind이고 일반 사용자는 공지를 만들 수 없다.
- 운영진 삭제는 tombstone으로 표시하며 일반 조회에 본문을 반환하지 않는다.
- 읽음 상태는 단조 증가하며 정모+Auth 사용자당 하나다.
- private Realtime은 body/name/Auth ID/token을 보내지 않고 정모별 opaque invalidation만 보낸다.
- 모든 event/reconnect 후 RPC로 재조회한다. 권한 거부 시 구독 해제와 화면 캐시 삭제를 수행한다.
- purge cron은 15분 주기지만, 만료 데이터는 purge 지연과 관계없이 조회 RPC에서 반환하지 않는다.

## 구현 migration 순서

1. 기존 79개 version을 그대로 적용한다.
2. additive migration A: shared-link 참가 확인 요청, CAS 승인·감사·legacy intake 차단.
3. additive migration B: chat tables/RPC/RLS/private Realtime/purge cron.
4. PostgreSQL 17 격리 검증이 모두 통과한 뒤에만 클라이언트 구현 검증을 완료한다.
5. Production 적용은 별도 승인 사항이며 이 브랜치 작업에서는 수행하지 않는다.

## 실패·복구 계약

- migration A 실패: 전체 transaction rollback, 클라이언트 변경 배포 금지.
- migration A 성공/B 실패: 기존 초대·운영은 유지하고 chat UI를 노출하지 않는다. migration 이력을 삭제하지 않고 forward repair만 준비한다.
- 서버 성공/클라이언트 실패: 이전 클라이언트 SHA로 롤백한다. additive DB 객체는 유지한다.
- 권한·RLS·Realtime·purge 검증 중 하나라도 미확인: Production 준비 판정은 BLOCKED다.
- 운영 반영 시 기존 암호화 백업/복원 증거와 migration inventory를 먼저 확인하며, 이 문서 자체는 운영 변경 승인이 아니다.
