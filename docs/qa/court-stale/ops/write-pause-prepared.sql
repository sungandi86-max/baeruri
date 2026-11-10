-- PREPARED ONLY; DO NOT RUN BEFORE OPERATING CHANGE APPROVAL.
-- Requires one dedicated native psql session, NOT MCP/Dashboard SQL/pool-per-query.
-- Load ONLY with \i from an already interactive psql prompt. NEVER psql -f/-c:
-- those exit/release the session lock. Keep this exact session alive.
-- Source host/TLS verified independently.
-- Authenticated court RPC + manual-plan RPC use this key; court_matches
-- INSERT/UPDATE/DELETE BEFORE trigger also uses it (checked operating catalog).
-- Does not pause attendance, queue sync, reads, or all database writes.
\set ON_ERROR_STOP on
select pg_try_advisory_lock(
 pg_catalog.hashtextextended('baeruri.court_match.operations.v1',0)
) as court_pause_held \gset
\if :court_pause_held
 \echo 'COURT_PAUSE_HELD: keep this dedicated session alive; no automatic application'
\else
 \echo 'STOP: court lock not acquired; do not apply/retry automatically'
 \quit 2
\endif
-- STOP HERE. This is a session lock, NOT a transaction left idle.
-- Confirm all operators/automation paused; pending write requests may time out.
-- Confirm this backend remains connected while using the separately approved
-- apply-prepared.sql. Do NOT run migration/rollback automatically from this file.
-- If connection is lost the lock releases => STOP all subsequent steps.
-- Release ONLY after approved postchecks (or controlled abort) in SAME session:
-- select pg_advisory_unlock(pg_catalog.hashtextextended('baeruri.court_match.operations.v1',0));
-- Never pg_advisory_unlock_all()/kill unrelated sessions.
