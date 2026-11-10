-- PREPARED ONLY: NOT APPROVED FOR PRODUCTION EXECUTION.
-- Single audited migration + its exact source history entry, one transaction.
-- Never run together with db push/apply_migration or add a second history entry.
\set ON_ERROR_STOP on
begin;
set local lock_timeout='2s';
set local statement_timeout='10s';
do $preflight$
declare target regprocedure := 'public.mutate_court_match(text,uuid,uuid,bigint,integer,integer,uuid[],text)'::regprocedure;
begin
  if md5(pg_get_functiondef(target))<>'daa5ad7d6227e7f8d0c2fc13ccbdc323' then
    raise exception 'COURT_APPLY_DEFINITION_MISMATCH';
  end if;
  if exists(select 1 from supabase_migrations.schema_migrations where version='20261110153308') then
    raise exception 'COURT_APPLY_ALREADY_RECORDED';
  end if;
  if exists(select 1 from pg_proc where oid=target and
       (pg_get_userbyid(proowner)<>'postgres' or proacl::text is distinct from '{postgres=X/postgres,authenticated=X/postgres}')) then
    raise exception 'COURT_APPLY_OWNER_OR_ACL_MISMATCH';
  end if;
end;
$preflight$;
-- Business version conflicts must not trigger Hasql serialization retries.
-- Preserve the installed function body, ACL, owner and all locking/version guards.
do $migration$
declare
  definition text;
  old_raise constant text := 'raise exception ''COURT_MATCH_STALE_VERSION'' using errcode = ''40001'';';
  new_raise constant text := 'raise exception ''COURT_MATCH_STALE_VERSION'' using errcode = ''PT409'';';
begin
  definition := pg_catalog.pg_get_functiondef(
    'public.mutate_court_match(text,uuid,uuid,bigint,integer,integer,uuid[],text)'::regprocedure
  );
  if (length(definition) - length(replace(definition, old_raise, ''))) <> length(old_raise) then
    raise exception 'COURT_STALE_CONFLICT_MIGRATION_PRECONDITION_FAILED';
  end if;
  execute replace(definition, old_raise, new_raise);
end;
$migration$;

do $postflight$
declare target regprocedure := 'public.mutate_court_match(text,uuid,uuid,bigint,integer,integer,uuid[],text)'::regprocedure;
begin
  if md5(pg_get_functiondef(target))<>'2922993f4301df8c08607c658cb0eba3' then
    raise exception 'COURT_APPLY_POSTCONDITION_FAILED';
  end if;
  if exists(select 1 from pg_proc where oid=target and
       (pg_get_userbyid(proowner)<>'postgres' or proacl::text is distinct from '{postgres=X/postgres,authenticated=X/postgres}')) then
    raise exception 'COURT_APPLY_OWNER_OR_ACL_CHANGED';
  end if;
end;
$postflight$;
insert into supabase_migrations.schema_migrations(version,name,statements) values
('20261110153308','court_stale_conflict_no_retry',array[$history$-- Business version conflicts must not trigger Hasql serialization retries.
-- Preserve the installed function body, ACL, owner and all locking/version guards.
do $migration$
declare
  definition text;
  old_raise constant text := 'raise exception ''COURT_MATCH_STALE_VERSION'' using errcode = ''40001'';';
  new_raise constant text := 'raise exception ''COURT_MATCH_STALE_VERSION'' using errcode = ''PT409'';';
begin
  definition := pg_catalog.pg_get_functiondef(
    'public.mutate_court_match(text,uuid,uuid,bigint,integer,integer,uuid[],text)'::regprocedure
  );
  if (length(definition) - length(replace(definition, old_raise, ''))) <> length(old_raise) then
    raise exception 'COURT_STALE_CONFLICT_MIGRATION_PRECONDITION_FAILED';
  end if;
  execute replace(definition, old_raise, new_raise);
end;
$migration$;
$history$]);
commit;
