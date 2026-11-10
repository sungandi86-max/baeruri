-- Read-only. Run only after separately approved migration, before creating any test rows.
begin read only;
select count(*) as applied_count,
       count(*) filter(where version='20261110140346') as invite_migration_applied
from supabase_migrations.schema_migrations;
select 'members' as source,count(*) from public.members
union all select 'guest_applications',count(*) from public.guest_applications
union all select 'fee_payments',count(*) from public.fee_payments
union all select 'attendance',count(*) from public.attendance
union all select 'court_matches',count(*) from public.court_matches;
select tablename from pg_tables where schemaname='public' and not rowsecurity;
select tablename,permissive,roles from pg_policies
where schemaname='public' and policyname='scoped_guest_no_direct_access' order by tablename;
select not has_schema_privilege('authenticated','baeruri_guest_private','usage') as guest_private_schema_denied;
select p.proname,has_function_privilege('anon',p.oid,'execute') as anon_execute,
       has_function_privilege('authenticated',p.oid,'execute') as authenticated_execute,p.prosecdef,p.proconfig
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in ('preview_meeting_guest_invite','create_meeting_guest_invite','submit_meeting_guest_invite','get_meeting_guest_invite_status','normalize_court_wait_queue','resolve_guest_fee')
order by p.proname;
select jobname,schedule,active,encode(extensions.digest(command,'sha256'),'hex') as command_hash from cron.job order by jobname;
select p.proname,pg_get_function_identity_arguments(p.oid) as args,
       encode(extensions.digest(pg_get_functiondef(p.oid),'sha256'),'hex') as definition_hash
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in ('require_current_client_contract','check_client_write_contract','guard_client_table_write','mutate_court_match','manage_court_manual_plan','finalize_guest_selection','set_guest_fee_paid','manage_member_attendance')
order by p.proname,args;
commit;
