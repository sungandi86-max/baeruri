-- READ ONLY; output ONLY to a private encrypted stream, never public logs/artifacts.
-- One JSON line. Contains function DDL + metadata, no table data/password export.
select jsonb_build_object(
  'observed_at',clock_timestamp(),
  'database',current_database(),
  'server_version',current_setting('server_version'),
  'signature',p.oid::regprocedure::text,
  'ddl',pg_get_functiondef(p.oid),
  'definition_md5',md5(pg_get_functiondef(p.oid)),
  'definition_sha256',encode(sha256(convert_to(pg_get_functiondef(p.oid),'UTF8')),'hex'),
  'owner',pg_get_userbyid(p.proowner),
  'acl',p.proacl::text,
  'security_definer',p.prosecdef,
  'settings',p.proconfig,
  'comment',obj_description(p.oid,'pg_proc'),
  'function_oid',p.oid
)
from pg_proc p
where p.oid='public.mutate_court_match(text,uuid,uuid,bigint,integer,integer,uuid[],text)'::regprocedure;
