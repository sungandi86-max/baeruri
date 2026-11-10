-- DESTRUCTIVE CONTROL-PLANE CHANGE: PREPARED ONLY, NOT AUTHORIZED TO RUN.
-- Restores ONLY the reviewed function's original error contract.
-- 40001 restores the retry defect too. Keep court writes paused throughout.
-- Does NOT delete/repair migration history. See runbook for corrective migration.
\set ON_ERROR_STOP on
begin;
set local lock_timeout='2s';
set local statement_timeout='10s';
do $rollback$
declare
  definition text;
  target regprocedure := 'public.mutate_court_match(text,uuid,uuid,bigint,integer,integer,uuid[],text)'::regprocedure;
  owner_before oid;
  acl_before aclitem[];
  old_raise constant text := 'raise exception ''COURT_MATCH_STALE_VERSION'' using errcode = ''40001'';';
  new_raise constant text := 'raise exception ''COURT_MATCH_STALE_VERSION'' using errcode = ''PT409'';';
begin
  select pg_get_functiondef(target),proowner,proacl into definition,owner_before,acl_before
  from pg_proc where oid=target;
  if md5(definition)<>'2922993f4301df8c08607c658cb0eba3' then
    raise exception 'COURT_ROLLBACK_DEFINITION_MISMATCH';
  end if;
  if pg_get_userbyid(owner_before)<>'postgres'
     or acl_before::text is distinct from '{postgres=X/postgres,authenticated=X/postgres}' then
    raise exception 'COURT_ROLLBACK_OWNER_OR_ACL_MISMATCH';
  end if;
  execute replace(definition,new_raise,old_raise);
  if md5(pg_get_functiondef(target))<>'daa5ad7d6227e7f8d0c2fc13ccbdc323'
     or (select proowner<>owner_before or proacl is distinct from acl_before from pg_proc where oid=target) then
    raise exception 'COURT_ROLLBACK_POSTCONDITION_FAILED';
  end if;
end;
$rollback$;
commit;
