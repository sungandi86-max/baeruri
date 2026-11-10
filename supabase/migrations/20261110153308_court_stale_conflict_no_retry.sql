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
