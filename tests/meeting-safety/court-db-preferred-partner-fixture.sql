\set ON_ERROR_STOP on

-- Keep the automatic-draw RPC fixture deterministic. The runner inserts the
-- exact product-generated requested pair before reading the current revision.
delete from public.meeting_partner_requests
where meeting_id = '10000000-0000-0000-0000-000000000001';

do $preflight$
begin
  if to_regclass('public.meeting_partner_requests') is null
    or to_regprocedure('public.partner_request_revision(uuid)') is null
    or to_regprocedure('public.create_preferred_partner_match(uuid,integer,uuid[],text)') is null
    or not exists (
      select 1 from pg_trigger
      where tgname = 'court_matches_preferred_partner_guard' and not tgisinternal
    )
  then
    raise exception 'COURT_DB_PREFERRED_PARTNER_FIXTURE_INCOMPLETE';
  end if;
end;
$preflight$;
