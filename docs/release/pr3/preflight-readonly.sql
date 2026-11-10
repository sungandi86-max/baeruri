-- Read-only. Save results in the operator's private release record, not Git/CI artifacts.
begin read only;
select current_setting('server_version') as server_version;
select count(*) as applied_count,
       count(*) filter(where version='20261110235405') as invite_migration_applied
from supabase_migrations.schema_migrations;
select version,name from supabase_migrations.schema_migrations order by version;
select 'members' as source,count(*) from public.members
union all select 'guest_applications',count(*) from public.guest_applications
union all select 'fee_payments',count(*) from public.fee_payments
union all select 'attendance',count(*) from public.attendance
union all select 'court_matches',count(*) from public.court_matches;
select count(*) as duplicate_guest_applications from (
 select meeting_id,member_id from public.guest_applications group by meeting_id,member_id having count(*)>1
) d;
select count(*) as duplicate_guest_fee_links from (
 select guest_application_id from public.fee_payments where guest_application_id is not null
 group by guest_application_id having count(*)>1
) d;
select tablename from pg_tables where schemaname='public' and not rowsecurity;
select conrelid::regclass as source,conname from pg_constraint c join pg_namespace n on n.oid=c.connamespace
where n.nspname='public' and not convalidated;
-- Do not print cron command bodies: they can contain credentials.
select jobname,schedule,active,encode(extensions.digest(command,'sha256'),'hex') as command_hash
from cron.job order by jobname;
select p.proname,pg_get_function_identity_arguments(p.oid) as args,
       encode(extensions.digest(pg_get_functiondef(p.oid),'sha256'),'hex') as definition_hash
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in ('require_current_client_contract','check_client_write_contract','guard_client_table_write','mutate_court_match','manage_court_manual_plan','finalize_guest_selection','set_guest_fee_paid','manage_member_attendance')
order by p.proname,args;
commit;
