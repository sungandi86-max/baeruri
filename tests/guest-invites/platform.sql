create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls; create role authenticator login;
grant anon,authenticated,service_role to authenticator;
create schema extensions; create extension pgcrypto with schema extensions;
create schema auth;
create table auth.users(id uuid primary key,email text,raw_app_meta_data jsonb default '{}',raw_user_meta_data jsonb default '{}');
create table auth.identities(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users,provider text);
create function auth.uid() returns uuid language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub',nullif(current_setting('request.jwt.claim.sub',true),''))::uuid $$;
create function auth.role() returns text language sql stable as $$select current_setting('role',true)$$;
create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]); create table storage.objects(id uuid,bucket_id text,name text,owner uuid);alter table storage.objects enable row level security;
create function storage.foldername(text) returns text[] language sql immutable as $$select string_to_array($1,'/')$$;
create schema vault; create table vault.decrypted_secrets(name text,decrypted_secret text);
create schema net; create function net.http_post(url text,body jsonb default '{}',params jsonb default '{}',headers jsonb default '{}',timeout_milliseconds integer default 5000) returns bigint language sql as $$select 1::bigint$$;
create schema cron; create table cron.job(jobid bigint,jobname text); create function cron.schedule(text,text,text) returns bigint language sql as $$select 1::bigint$$;create function cron.unschedule(bigint) returns boolean language sql as $$select true$$;
create publication supabase_realtime;
grant usage on schema public,auth,storage,extensions to anon,authenticated,service_role;
alter default privileges in schema public grant select,insert,update,delete on tables to anon,authenticated,service_role;

create function public.rls_auto_enable() returns event_trigger language plpgsql as $$begin return; end$$;

-- Supabase Realtime platform-only stubs for isolated PostgreSQL migrations.
-- No network endpoints or message delivery; authorization SQL is compiled unchanged.
create schema realtime;
create table realtime.messages (id uuid primary key default gen_random_uuid(), topic text, extension text);
alter table realtime.messages enable row level security;
create function realtime.topic() returns text language sql stable as $$select coalesce(current_setting('realtime.topic',true),'')$$;
create function realtime.send(payload jsonb,event text,topic text,private boolean default true) returns void language plpgsql as $$begin return; end$$;
