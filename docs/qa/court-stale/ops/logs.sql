-- Supabase unified ClickHouse logs ONLY, not psql/Postgres SQL.
-- Always supply a bounded start/end timestamp in the log-query tool.
-- PostgreSQL errors at this RPC, not all serialization errors on the project.
select toStartOfMinute(timestamp) as minute,
       log_attributes['parsed.sql_state_code'] as code,count(*) as errors
from logs
where source='postgres_logs'
  and log_attributes['parsed.error_severity']='ERROR'
  and position(log_attributes['parsed.context'],'public.mutate_court_match')>0
  and log_attributes['parsed.sql_state_code'] in ('40001','PT409')
group by minute,code order by minute,code;

-- Discover status field names first; does NOT return URL/header/token values.
select source,arrayDistinct(arrayFlatten(groupArray(mapKeys(log_attributes)))) as field_names
from logs where source in ('edge_logs','postgrest_logs') group by source;
-- Once verified against the available schema, aggregate ONLY the exact
-- /rest/v1/rpc/mutate_court_match path and POST method, count status 409/5xx
-- per minute. Do not substitute project-wide 409s or database PT409 logs
-- for actual HTTP status evidence. If this source is absent => NOT OBSERVABLE.
