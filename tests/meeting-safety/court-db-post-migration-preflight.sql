\set ON_ERROR_STOP on
do $preflight$
begin
  if to_regprocedure('public.mutate_court_match(text,uuid,uuid,bigint,integer,integer,uuid[])') is null
    or to_regprocedure('public.participation_checked_in(uuid,uuid)') is null
    or to_regprocedure('public.partner_request_revision(uuid)') is null
    or to_regprocedure('public.create_preferred_partner_match(uuid,integer,uuid[],text)') is null
    or to_regclass('public.meeting_partner_requests') is null
    or to_regclass('public.meeting_participation') is null
    or not exists(select 1 from information_schema.columns where table_schema='public' and table_name='attendance' and column_name='checked_in')
    or not exists(select 1 from information_schema.columns where table_schema='public' and table_name='court_wait_queue' and column_name='status')
    or not exists(select 1 from pg_trigger where tgname='court_matches_participation_guard' and not tgisinternal)
    or not exists(select 1 from pg_trigger where tgname='court_matches_preferred_partner_guard' and not tgisinternal)
  then
    raise exception 'COURT_DB_POST_MIGRATION_PREFLIGHT_FAILED';
  end if;
end;
$preflight$;
