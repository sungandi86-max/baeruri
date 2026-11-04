import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
const request=await readFile(new URL('../supabase/migrations/20261104100000_add_meeting_partner_requests.sql',import.meta.url),'utf8');
const match=await readFile(new URL('../supabase/migrations/20261104101000_guard_preferred_partner_matches.sql',import.meta.url),'utf8');
test('SQL static contract: RLS own rows or permitted operators and no authenticated DML grants',()=>{
 assert.match(request,/enable row level security/i);assert.match(request,/requester_id = public.current_member_id\(\) or public.has_baeruri_permission\('attendance_manage'\)/);assert.doesNotMatch(request,/grant\s+(insert|update|delete|all)\b[^;]*to authenticated/i);
});
test('SQL static contract: self/null CAS, eligible attendance and Seoul date checks',()=>{
 assert.match(request,/PARTNER_SELF_REJECTED/);assert.match(request,/is distinct from expected_version/);assert.match(request,/Asia\/Seoul/);assert.match(request,/PARTNER_APPLICATION_REQUIRED/);assert.match(request,/PARTNER_NOT_PARTICIPATING/);
});
test('SQL static contract: shared request/attendance/queue/match locks and stale revision rejection',()=>{
 assert.match(request,/attendance_partner_meeting_lock before insert or update or delete/);assert.match(request,/court_wait_queue_partner_meeting_lock before insert or update or delete/);assert.match(match,/for update/);assert.match(match,/expected_partner_revision is distinct from/);assert.match(match,/PARTNER_OPERATOR_REQUIRED/);
});
test('SQL static contract: count active/completed once, cancel excluded and pair orientation independent',()=>{
 assert.match(request,/count\(\*\)/);assert.match(request,/status in \('waiting','playing','finished'\)/);assert.match(request,/c.id is distinct from excluded_match_id/);assert.match(request,/player1_member_id,c.player2_member_id/);assert.match(request,/player3_member_id,c.player4_member_id/);assert.match(match,/partner_team_game_count\([^;]+>= 3/);
});
test('SQL static contract: triggers cannot be called directly; no network or schedule calls',()=>{
 for(const name of ['lock_partner_attendance_meeting','cancel_departed_partner_request'])assert.ok(request.includes(`revoke all on function public.${name}() from public, anon, authenticated`));
 assert.doesNotMatch(request+match,/cron\.schedule|net\.http_|http_post|vault\.|https:\/\//i);
});

test('SQL static contract: guest revocation serialized and no formal-attendee guest-status bypass',()=>{assert.match(request,/guest_applications_partner_meeting_lock before insert or update or delete/);assert.match(match,/gm.member_type='guest'/);assert.match(match,/PARTNER_MEETING_CLOSED/)});
