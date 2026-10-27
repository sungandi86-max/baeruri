import assert from 'node:assert/strict';
import fs from 'node:fs';

const path = new URL('../../supabase/migrations/20261027120000_allocate_court_match_numbers.sql', import.meta.url);
assert.equal(fs.existsSync(path), true, 'match-number migration must exist');
const sql = fs.readFileSync(path, 'utf8');

assert.match(sql, /create or replace function public\.mutate_court_match\([\s\S]*p_match_number integer default null[\s\S]*\) returns public\.court_matches/i);
assert.match(sql, /security definer\s+set search_path = ''\s+set lock_timeout = '3s'/i);
assert.match(sql, /from public\.saturday_meetings[\s\S]*where id = p_meeting_id[\s\S]*for update;[\s\S]*select coalesce\(max\(cm\.match_number\), 0\) \+ 1[\s\S]*into next_match_number[\s\S]*where cm\.meeting_id = p_meeting_id/i,
  'next number must be computed after the meeting row lock');
assert.match(sql, /when 'create'[\s\S]*meeting_id, match_number[\s\S]*p_meeting_id, next_match_number/i,
  'create must insert the server-assigned number');
assert.doesNotMatch(sql, /when 'create'[\s\S]*p_meeting_id, p_match_number, p_court_number/i,
  'client number must not be authoritative');
assert.doesNotMatch(sql, /p_match_number is null|p_match_number <= 0/i,
  'client number must remain accepted for compatibility but must not control create validation');
assert.match(sql, /revoke all on function public\.mutate_court_match\([\s\S]*from public, anon;/i);
assert.match(sql, /grant execute on function public\.mutate_court_match\([\s\S]*to authenticated;/i);
assert.match(sql, /revoke insert, update, delete on public\.court_matches from authenticated;/i);

console.log(JSON.stringify({ status: 'PASS', migration: '20261027120000_allocate_court_match_numbers.sql' }));
