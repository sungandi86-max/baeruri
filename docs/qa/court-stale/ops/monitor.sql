-- READ ONLY. Run two independent samples 30-60s apart, BEFORE and AFTER.
-- Do not keep an idle transaction open between samples; do not reset statistics.
select clock_timestamp() as observed_at, datid,stats_reset,
       numbackends,xact_commit,xact_rollback,deadlocks,
       temp_files,temp_bytes,blks_read,blks_hit
from pg_stat_database where datname=current_database();

-- Aggregates only, excludes the monitor itself. No query/UID/IP/parameter output.
select state,wait_event_type,wait_event,count(*) as sessions,
       count(*) filter(where xact_start<clock_timestamp()-interval '30 seconds') as transactions_over_30s,
       max(extract(epoch from clock_timestamp()-xact_start)) as oldest_transaction_seconds
from pg_stat_activity
where datname=current_database() and pid<>pg_backend_pid()
group by state,wait_event_type,wait_event;

select locktype,mode,granted,count(*) as locks
from pg_locks where database=(select oid from pg_database where datname=current_database())
   or locktype='advisory'
group by locktype,mode,granted order by locktype,mode,granted;

-- Supabase platform CPU% is NOT available from standard PostgreSQL SQL.
-- Use Dashboard Reports CPU / trusted Metrics API, timestamped in UTC/KST.
-- rollback/s = (later.xact_rollback-earlier.xact_rollback)/elapsed_seconds;
-- only compare samples with identical datid + stats_reset and monotonic counters.
