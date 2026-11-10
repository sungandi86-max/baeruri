-- TEMPLATE ONLY: unified ClickHouse logs, bounded window; NOT PostgreSQL SQL.
-- Replace the four VERIFIED_* placeholders using logs.sql field-name discovery.
-- If no HTTP source exists, report NOT OBSERVABLE instead of running this as proof.
select toStartOfMinute(timestamp) as minute,
       log_attributes['VERIFIED_STATUS_FIELD'] as status,count(*) as requests
from logs
where source='VERIFIED_HTTP_SOURCE'
  and log_attributes['VERIFIED_METHOD_FIELD']='POST'
  and splitByChar('?',log_attributes['VERIFIED_PATH_FIELD'])[1]='/rest/v1/rpc/mutate_court_match'
group by minute,status order by minute,status;
-- Keep the whole status distribution: a rise in 5xx must not hide behind fewer 40001s.
-- A positive 409 count alone is not success: verify PT409 + no resubmit in the
-- existing controlled client evidence, then observe ordinary authorized traffic.
