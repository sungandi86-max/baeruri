-- Compatibility barrier only. Authentication, RLS and RPC authorization still apply.
-- Public X-Client-Info is not proof of identity and must never grant permissions.
create function public.require_current_client_contract()
returns void language plpgsql security invoker set search_path = '' as $contract$
begin
  -- Native management/cron connections are outside the browser API boundary.
  if session_user <> 'authenticator' then return; end if;
  -- Preserve server-only service-role operations such as push delivery.
  if current_setting('role', true) = 'service_role' then return; end if;
  if coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb
      ->> 'x-client-info' is distinct from 'baeruri-web/meeting-v2-20261107' then
    raise sqlstate 'PT426' using
      message = '앱이 업데이트되었습니다. 새로고침 후 다시 시도해주세요.',
      hint = 'BAERURI_CLIENT_UPGRADE_REQUIRED';
  end if;
end;
$contract$;
revoke all on function public.require_current_client_contract() from public;
grant execute on function public.require_current_client_contract() to anon, authenticated, service_role;

create function public.check_client_write_contract()
returns void language plpgsql security invoker set search_path = '' as $pre_request$
begin
  if coalesce(current_setting('request.method', true), '') not in ('GET','HEAD','OPTIONS') then
    perform public.require_current_client_contract();
  end if;
end;
$pre_request$;
revoke all on function public.check_client_write_contract() from public;
grant execute on function public.check_client_write_contract() to anon, authenticated, service_role;

-- Table guards also cover RPCs already in flight when PostgREST reloads config.
-- session_user remains authenticator inside SECURITY DEFINER business RPCs.
create function public.guard_client_table_write()
returns trigger language plpgsql security invoker set search_path = '' as $table_guard$
begin
  perform public.require_current_client_contract();
  return null;
end;
$table_guard$;
revoke all on function public.guard_client_table_write() from public;
grant execute on function public.guard_client_table_write() to anon, authenticated, service_role;

do $install$
declare t record; configured text;
begin
  select split_part(setting,'=',2) into configured
  from pg_roles r cross join lateral unnest(r.rolconfig) setting
  where r.rolname='authenticator' and setting like 'pgrst.db_pre_request=%';
  if configured is not null and configured not in ('','public.check_client_write_contract') then
    raise exception 'CLIENT_PRE_REQUEST_ALREADY_CONFIGURED';
  end if;
  for t in select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relkind in ('r','p') order by c.relname loop
    execute format('create trigger baeruri_client_write_contract before insert or update or delete or truncate on public.%I for each statement execute function public.guard_client_table_write()',t.relname);
  end loop;
end;
$install$;
alter role authenticator set pgrst.db_pre_request = 'public.check_client_write_contract';
notify pgrst, 'reload config';
notify pgrst, 'reload schema';
