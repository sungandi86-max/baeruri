-- READ ONLY. Exact function identity; no row contents or request text.
select clock_timestamp() as observed_at,
       p.oid::regprocedure::text as signature,
       md5(pg_get_functiondef(p.oid)) as definition_md5,
       encode(sha256(convert_to(pg_get_functiondef(p.oid),'UTF8')),'hex') as definition_sha256,
       md5(replace(pg_get_functiondef(p.oid),
         'raise exception ''COURT_MATCH_STALE_VERSION'' using errcode = ''40001'';',
         'raise exception ''COURT_MATCH_STALE_VERSION'' using errcode = ''PT409'';')) as candidate_md5,
       pg_get_userbyid(p.proowner) as owner,p.prosecdef,p.proconfig,p.proacl::text,
       has_function_privilege('anon',p.oid,'EXECUTE') as anon_execute,
       has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated_execute,
       to_regprocedure('public.mutate_court_match(text,uuid,uuid,bigint,integer,integer,uuid[])') is null as old_overload_absent,
       (select count(*) from supabase_migrations.schema_migrations where version='20261110153308') as fix_history_count
from pg_proc p
where p.oid='public.mutate_court_match(text,uuid,uuid,bigint,integer,integer,uuid[],text)'::regprocedure;
