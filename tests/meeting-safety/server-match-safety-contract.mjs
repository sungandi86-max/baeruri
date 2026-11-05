import assert from 'node:assert/strict';
import fs from 'node:fs';

const migrationPath = new URL('../../supabase/migrations/20261027090000_harden_court_match_mutations.sql', import.meta.url);
let assertions = 0;
const equal = (...args) => { assertions += 1; assert.equal(...args); };
const deepEqual = (...args) => { assertions += 1; assert.deepEqual(...args); };
equal(fs.existsSync(migrationPath), true, 'server match safety migration must exist');

const sql = fs.readFileSync(migrationPath, 'utf8');
const has = (pattern, message) => { assertions += 1; assert.match(sql, pattern, message); };
const lacks = (pattern, message) => { assertions += 1; assert.doesNotMatch(sql, pattern, message); };

has(/add column if not exists mutation_version bigint not null default 0 check \(mutation_version >= 0\)/i, 'nonnegative match version');
has(/create schema if not exists baeruri_match_private/i, 'private schema');
has(/revoke all on schema baeruri_match_private from public, anon, authenticated/i, 'private schema is inaccessible to authenticated callers');
has(/do \$validation\$[\s\S]*status in \('waiting', 'playing'\)[\s\S]*player1_member_id is null[\s\S]*player4_member_id is null[\s\S]*count\(distinct roster\.member_id\)[\s\S]*<> 4[\s\S]*a\.meeting_id = cm\.meeting_id[\s\S]*a\.attendance_type <> 'attending'[\s\S]*COURT_MATCH_EXISTING_ACTIVE_DATA_INVALID[\s\S]*\$validation\$;[\s\S]*create unique index court_matches_one_active_per_court_uidx/i, 'existing active rows fail closed before indexes and reservation backfill');
has(/create unique index court_matches_one_active_per_court_uidx[\s\S]*where status in \('waiting', 'playing'\)/i, 'active court uniqueness');
has(/primary key \(meeting_id, member_id\)/i, 'active player uniqueness');
has(/pg_advisory_xact_lock[\s\S]*baeruri\.court_match\.meeting/i, 'meeting transaction lock');
has(/from public\.saturday_meetings[\s\S]*for update/i, 'meeting row lock');
has(/from public\.court_matches[\s\S]*for update/i, 'match row lock');
has(/from public\.attendance[\s\S]*order by member_id[\s\S]*for update/i, 'sorted attendance locks');
has(/from baeruri_match_private\.active_players[\s\S]*order by member_id[\s\S]*for update/i, 'sorted player reservation locks');
has(/auth\.uid\(\) is null/i, 'authenticated identity check');
has(/public\.has_baeruri_permission\('attendance_manage'\)/i, 'fresh operator permission check');
has(/p_operation not in \('create', 'start', 'replace', 'finish', 'cancel'\)/i, 'operation allowlist');
has(/cardinality\(roster\) <> 4/i, 'four-player roster');
has(/count\(distinct player_id\)[\s\S]*roster_count <> 4/i, 'duplicate roster rejection');
has(/attendance_type <> 'attending'/i, 'cancelled and ineligible attendance rejection');
has(/p_expected_version is distinct from target_match\.mutation_version/i, 'expected-version comparison');
has(/errcode = '40001'/i, 'stale-write SQLSTATE');
has(/create function public\.mutate_court_match[\s\S]*language plpgsql[\s\S]*security definer[\s\S]*set search_path = ''/i, 'sole public RPC owns the privileged boundary');
has(/revoke all on function baeruri_match_private\.[^(]+\([^;]+ from public/i, 'private function PUBLIC revoke');
has(/revoke all on function public\.mutate_court_match\([^;]+ from public/i, 'wrapper PUBLIC revoke');
has(/grant execute on function public\.mutate_court_match\([^;]+ to authenticated;/i, 'authenticated RPC grant');
has(/revoke insert, update, delete on public\.court_matches from authenticated/i, 'direct mutation bypass revoked');
has(/create trigger court_matches_enforce_active_players/i, 'direct/service writes remain invariant-guarded');
has(/create trigger attendance_guard_active_court_player[\s\S]*guard_active_player_attendance/i, 'attendance cancellation races share the match lock protocol');
has(/create trigger court_matches_lock_operations[\s\S]*before insert or update or delete[\s\S]*for each statement/i, 'match statements acquire the common lock before row locks');
has(/create trigger attendance_lock_match_operations[\s\S]*before update or delete[\s\S]*for each statement/i, 'attendance statements acquire the common lock before row locks');
has(/baeruri\.court_match\.operations\.v1/i, 'common transaction advisory lock namespace');

has(/when 'create'[\s\S]*insert into public\.court_matches[\s\S]*'playing'[\s\S]*mutation_version/i, 'create transition');
has(/when 'start'[\s\S]*target_match\.status <> 'waiting'[\s\S]*status = 'playing'[\s\S]*mutation_version = mutation_version \+ 1/i, 'start transition');
has(/when 'replace'[\s\S]*target_match\.status <> 'playing'[\s\S]*player1_member_id = roster\[1\][\s\S]*mutation_version = mutation_version \+ 1/i, 'replace transition');
has(/when 'finish'[\s\S]*target_match\.status <> 'playing'[\s\S]*status = 'finished'[\s\S]*mutation_version = mutation_version \+ 1/i, 'finish transition');
has(/when 'cancel'[\s\S]*target_match\.status not in \('waiting', 'playing'\)[\s\S]*status = 'cancelled'[\s\S]*mutation_version = mutation_version \+ 1/i, 'cancel transition');
has(/create trigger court_matches_enforce_version[\s\S]*before insert or update/i, 'version trigger is transaction-local');
has(/create trigger court_matches_enforce_active_players[\s\S]*after insert or update or delete/i, 'reservation trigger is transaction-local');

lacks(/user_metadata|raw_user_meta_data|auth\.jwt\s*\(/i, 'authorization must not trust mutable JWT metadata');
lacks(/grant execute[^;]+to public/i, 'no function is executable by PUBLIC');
lacks(/grant usage on schema baeruri_match_private to authenticated/i, 'authenticated cannot access the private schema');
lacks(/grant execute on function baeruri_match_private\.[^;]+ to authenticated/i, 'authenticated cannot invoke private functions');
lacks(/QA4A_STATIC_ONLY_NOT_AUTHORIZED/i, 'QA-4A static-only package is not imported');

const rpc = sql.slice(sql.indexOf('create function public.mutate_court_match'));
const ordered = [
  "baeruri.court_match.operations.v1",
  'select m.id into operator_id',
  "baeruri.court_match.meeting.",
  'from public.saturday_meetings',
  'from public.court_matches',
  'from public.attendance',
  'from baeruri_match_private.active_players'
].map(token => rpc.indexOf(token));
equal(ordered.every(index => index >= 0), true, 'every lock stage exists in the RPC');
deepEqual([...ordered].sort((a, b) => a - b), ordered, 'common → operator → meeting → match → attendance → player lock order');

console.log(JSON.stringify({status: 'PASS', migration: '20261027090000_harden_court_match_mutations.sql', assertions}));
