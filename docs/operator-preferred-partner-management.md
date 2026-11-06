# 운영진 희망 파트너 관리 적용 메모

이 변경은 운영진이 정모 참가자 관리 화면에서 참가자의 희망 파트너를 지정·변경·취소하는 기능을 추가한다. 기존 회원용 `set_meeting_partner_request` 계약과 자동대진 규칙은 변경하지 않는다.

## 적용 순서

1. 배포 대상 커밋과 migration inventory를 고정하고 격리 PostgreSQL 계약 검증 결과를 확인한다.
2. additive migration `20261106013216_manage_operator_meeting_partner_requests.sql`을 먼저 적용한다.
3. 운영진 context/mutation RPC의 signature, `authenticated` EXECUTE, `anon`/`PUBLIC` 거부, audit ACL을 확인한다.
4. 그 뒤 동일 커밋의 클라이언트를 배포한다.
5. 운영진 계정으로 참가자 관리 화면의 지정·변경·취소와 다음 자동대진 반영을 확인한다.

클라이언트를 migration보다 먼저 배포하면 새 RPC가 없어 기능이 실패하므로 순서를 바꾸지 않는다. 운영 DB 적용과 Production 배포는 별도 승인 대상이다.

## Rollback

1. 문제가 발생하면 먼저 클라이언트를 직전 배포 커밋으로 되돌린다.
2. migration은 additive이며 기존 회원 RPC와 기존 데이터 경로를 변경하지 않으므로 비활성 상태로 남겨도 기존 클라이언트 동작에 영향이 없다.
3. audit 및 요청 데이터를 임의 삭제하거나 migration을 역적용하지 않는다. DB 제거가 필요하면 별도 데이터 보존·권한 검토와 승인을 거친다.

## 검증 범위

- 운영진 권한, CAS 충돌, 동일 요청자 경합, 감사 기록 접근 차단
- 회원·승인 게스트 지정/변경/취소 및 게스트 댓글 읽기 전용 표시
- Preview·Legacy·일반 회원 쓰기 진입 차단
- 다음 자동대진 반영, 최대 3게임·충돌 규칙 유지, 진행/종료 경기 불변
- 360/390/430/768/1280/1440 Chromium 반응형 및 Production 요청 0건
