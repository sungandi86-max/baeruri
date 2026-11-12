# Guest preferred-partner requests before guest approval

Status: DESIGN READY / IMPLEMENTATION NOT STARTED. No production schema or data changes.

## User-facing contract

- A confirmed/signed-in regular BAERURI member may request a preferred guest partner **by name** while registering for an upcoming meeting, without waiting for guest approval.
- The request is shown immediately as `게스트 · 연결 대기`. It must **not** count as a real participant or affect matchmaking.
- Approved operators see a separate `게스트 파트너 연결 대기` queue with the requesting member, entered guest name, request time, and meeting.
- Only **after** the invited guest has completed the current shared-invite admission and is approved/attending can an operator link the intent to an exact guest member ID.
- Name match is never automatic, even if it is unique. Operators select the actual approved guest ID, with disambiguating information.
- Once linked, use existing `meeting_partner_requests`/matchmaking limits (max 3 preferred-partner games), do not create shadow guests or bypass the existing check-in/attendance gate.
- Editing/canceling a pending name replaces or cancels only the signed-in member's own intent. Withdrawal, denial, canceled guest attendance or meeting cancellation leave no active link; historical match/audit rows remain intact.
- If member chooses an already approved guest, preserve current direct-select flow.
- No guest payment `fee_payments` writes, admission grants, new guest registrations, or relaxed chat authorization.

## Proposed isolated data model

Create `public.meeting_guest_partner_intents` with columns:
- `meeting_id uuid`, `requester_id uuid` composite PK
- `guest_name text` (trimmed, length-limited, nonblank)
- `intent_version bigint` for optimistic concurrency
- `created_at timestamptz`, `updated_at timestamptz`

RLS enabled, no direct authenticated table access. RPC-only:
1. `get_meeting_guest_partner_intents(meeting_id)`: member sees own request; attendance-manage operator sees meeting's pending intents only. Never expose other members' pending partner names to regular users.
2. `set_meeting_guest_partner_intent(meeting_id, guest_name, expected_version)`: validate `auth.uid()` to approved active regular member, that member's current attendance is attending/waiting, and upcoming/open meeting; serialize using existing meeting-first lock, update/create/cancel with version checks.
3. `resolve_meeting_guest_partner_intent(meeting_id, requester_id, guest_id, expected_intent_version, expected_partner_version)`: operator-only; confirm intent still current and guest approved for this specific meeting, guest admission/auth association, guest attendance attending, requester still participating; atomically call existing operator partner-management logic and clear intent, within the same transaction.
4. `dismiss_meeting_guest_partner_intent(...)`: operator-only if request stale/canceled; audit all operator resolutions/dismissals.

Do not auto-match names to guest IDs. Never mark an unresolved intent as `partner_id` in `meeting_partner_requests`.

## Frontend

- In `PreferredPartnerField`, offer `회원 선택` (existing) / `게스트 이름 입력`; show pending/cancel/edit, save via RPC, explain that selection is only considered after approval and operator linkage.
- Operator partner area: show pending list, filter approved guest candidates by meeting, allow explicit selection/confirmation. Display type/level/status; clearly distinguish pending from linked.
- Refetch on focus and relevant Realtime changes; preserve existing subscription cleanup, concurrency safeguards and compact mobile layout.
- Changing to a directly linked regular member should retire a pending intent transactionally to avoid contradictory choices.

## Release gates

- Create migration via Supabase CLI, deploy to an **isolated** Postgres test environment first. Do not apply to Production in feature development.
- SQL tests: unauthenticated, other regular member, member without attendance, operator, guest before approval, guest with same name, version conflict, cancellation, concurrent operator links, cross-meeting guest, wrong approval, canceled attendance.
- Browser tests: mobile 390 px, member pending state without guest ID, operator two sessions, approve guest/link, cancel/change, reconnect; verify max-3 matchmaking remains unchanged.
- Existing migration, RPC, attendance, RLS, chat, fee and game-result tests remain intact; no production deploy without separate approval.
