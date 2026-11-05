// Focused synthetic PostgreSQL test. Never imports production data or connection settings.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync, unlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync, spawn } from 'node:child_process';

const bin = process.env.BAERURI_TEST_PG_BIN;
const base = process.env.BAERURI_TEST_TEMP;
if (!bin || !base || !resolve(base).startsWith('E:\\')) throw Error('EXPLICIT_E_DRIVE_SYNTHETIC_ENV_REQUIRED');
const root = mkdtempSync(join(base, 'client-contract-'));
const data = join(root, 'data'); mkdirSync(data);
const password = randomBytes(32).toString('hex');
const port = '55439';
const env = {SystemRoot:process.env.SystemRoot, PATH:bin+';'+process.env.PATH,
  TEMP:root,TMP:root,PGHOST:'127.0.0.1',PGPORT:port,PGDATABASE:'postgres',PGUSER:'postgres',
  PGPASSWORD:password,PGSSLMODE:'disable',PGCONNECT_TIMEOUT:'5',PGCLIENTENCODING:'UTF8'};
const summary = {server:'NOT RUN',results:[],cleanup:'NOT RUN',productionAccess:false,postgrestHttpRuntime:'NOT RUN'};
const exe = name => join(bin,name+'.exe');
const run = (name,args,options={}) => spawnSync(exe(name),args,{env,encoding:'utf8',timeout:60000,windowsHide:true,...options});
// UTF-8 stdin avoids Windows ANSI conversion of non-ASCII SQL command arguments.
const sql = query => run('psql',['-X','-qAt','-v','ON_ERROR_STOP=1','-v','VERBOSITY=sqlstate','-f','-'],{input:query});
const record = (name, query, expectedCode, expectedOutput) => {
  const r=sql(query);
  if(expectedCode) assert.match(r.stderr||'',new RegExp('\\b'+expectedCode+'\\b'),name);
  else assert.equal(r.status,0,name+': unexpected SQL failure');
  if(expectedOutput!==undefined) assert.equal(r.stdout.trim(),expectedOutput,name);
  summary.results.push({name,status:'PASS'});
};
const header = 'baeruri-web/meeting-v2-20261107';
const actor = (body, {client=header,role='authenticated',method='POST',sub='synthetic-1'}={}) =>
  `SET SESSION AUTHORIZATION authenticator; SET ROLE ${role}; SET request.method='${method}'; SET request.headers='${client===null?'{}':JSON.stringify({'x-client-info':client})}'; SET request.jwt.claims='${JSON.stringify({sub,role})}'; ${body}`;
let started=false;
try {
  const version=run('postgres',['--version']); assert.match(version.stdout,/17\.11/); summary.server='17.11';
  const pw=join(root,'generated-local-only.tmp');writeFileSync(pw,password+'\n',{flag:'wx'});
  let init;try{init=run('initdb',['-D',data,'-U','postgres','--pwfile='+pw,'--auth-host=scram-sha-256','--auth-local=scram-sha-256','--encoding=UTF8','--locale=C']);}finally{unlinkSync(pw);}
  assert.equal(init.status,0,'synthetic initdb');
  const start=run('pg_ctl',['-D',data,'-l',join(root,'server.log'),'-o',`-p ${port} -h 127.0.0.1 -c shared_preload_libraries= -c max_worker_processes=0 -c max_parallel_workers=0 -c autovacuum=off -c log_min_messages=panic -c log_min_error_statement=panic`,'-w','-t','30','start'],{stdio:'ignore'});
  assert.equal(start.status,0,'synthetic startup');started=true;
  const setup=sql(`CREATE ROLE authenticator NOINHERIT; CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role BYPASSRLS;
    GRANT authenticated,anon,service_role TO authenticator;
    CREATE TABLE public.compatibility_probe(id int PRIMARY KEY,owner_id text NOT NULL,n int NOT NULL DEFAULT 0,version int NOT NULL DEFAULT 0);
    INSERT INTO public.compatibility_probe(id,owner_id) VALUES(1,'synthetic-1'),(2,'synthetic-2');
    ALTER TABLE public.compatibility_probe ENABLE ROW LEVEL SECURITY;
    GRANT SELECT,INSERT,UPDATE,DELETE ON public.compatibility_probe TO authenticated,service_role;
    CREATE POLICY probe_owner ON public.compatibility_probe TO authenticated USING(owner_id=current_setting('request.jwt.claims',true)::jsonb->>'sub') WITH CHECK(owner_id=current_setting('request.jwt.claims',true)::jsonb->>'sub');
    CREATE FUNCTION public.compatibility_probe_rpc(target int,expected int) RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $p$
    DECLARE r public.compatibility_probe; BEGIN
      SELECT * INTO r FROM public.compatibility_probe WHERE id=target FOR UPDATE;
      IF r.owner_id IS DISTINCT FROM current_setting('request.jwt.claims',true)::jsonb->>'sub' THEN RAISE SQLSTATE '42501'; END IF;
      IF r.version IS DISTINCT FROM expected THEN RAISE SQLSTATE '40001'; END IF;
      UPDATE public.compatibility_probe SET n=n+1,version=version+1 WHERE id=target RETURNING n INTO r.n; RETURN r.n;
    END $p$;
    REVOKE ALL ON FUNCTION public.compatibility_probe_rpc(int,int) FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION public.compatibility_probe_rpc(int,int) TO authenticated;
    ALTER ROLE authenticator SET pgrst.db_pre_request='public.existing_hook';`);
  assert.equal(setup.status,0,'synthetic fixture');
  const migration=readFileSync(new URL('../supabase/migrations/20261106010000_enforce_client_write_contract.sql',import.meta.url),'utf8');
  const conflict=sql('BEGIN;'+migration+'COMMIT;');
  assert.notEqual(conflict.status,0,'existing pre-request hook must not be overwritten');
  assert.match(conflict.stderr,/\bP0001\b/,'existing hook collision must be the actual failure');
  record('hook collision rolls back all new objects',"SELECT to_regprocedure('public.require_current_client_contract()') IS NULL;",null,'t');
  assert.equal(sql('ALTER ROLE authenticator RESET pgrst.db_pre_request;').status,0);
  const applied=sql('BEGIN;'+migration+'COMMIT;');
  if(applied.status!==0) summary.migrationFailureCode=(applied.stderr||'').match(/ERROR:\s+([A-Z0-9]{5})/)?.[1]||'UNKNOWN';
  assert.equal(applied.status,0,'new migration compiles atomically');
  summary.results.push({name:'new migration compile',status:'PASS'});
  record('missing header pre-request denied',actor('SELECT public.check_client_write_contract();',{client:null}),'PT426');
  record('old SDK shared RPC denied',actor('SELECT public.check_client_write_contract(); SELECT public.compatibility_probe_rpc(1,0);',{client:'supabase-js-web/2.112.3'}),'PT426');
  record('current header shared RPC succeeds',actor('SELECT public.check_client_write_contract(); SELECT public.compatibility_probe_rpc(1,0);'),null,'1');
  record('missing header direct DML denied',actor('UPDATE public.compatibility_probe SET n=99 WHERE id=1;',{client:null}),'PT426');
  record('SECURITY DEFINER does not bypass table guard',actor('SELECT public.compatibility_probe_rpc(1,1);',{client:null}),'PT426');
  record('missing header GET read still allowed',actor('SELECT public.check_client_write_contract(); SELECT n FROM public.compatibility_probe WHERE id=1;',{client:null,method:'GET'}),null,'1');
  record('GET cannot bypass write trigger',actor('SELECT public.compatibility_probe_rpc(1,1);',{client:null,method:'GET'}),'PT426');
  record('current header cannot bypass RPC owner check',actor('SELECT public.compatibility_probe_rpc(2,0);'),'42501');
  record('current header cannot bypass RLS',actor('WITH changed AS(UPDATE public.compatibility_probe SET n=99 WHERE id=2 RETURNING 1) SELECT count(*) FROM changed;'),null,'0');
  record('current header cannot bypass anonymous permissions',actor('UPDATE public.compatibility_probe SET n=99 WHERE id=1;',{role:'anon'}),'42501');
  record('stale version remains rejected',actor('SELECT public.compatibility_probe_rpc(1,0);'),'40001');
  record('failures preserved original state','SELECT n||\':\'||version FROM public.compatibility_probe WHERE id=1;',null,'1:1');
  record('server service-role operations preserved',actor('UPDATE public.compatibility_probe SET n=2 WHERE id=1; SELECT n FROM public.compatibility_probe WHERE id=1;',{role:'service_role',client:null}),null,'2');
  record('native management operations preserved','UPDATE public.compatibility_probe SET n=3 WHERE id=1; SELECT n FROM public.compatibility_probe WHERE id=1;',null,'3');
  const rollback=sql(actor('BEGIN; UPDATE public.compatibility_probe SET n=99 WHERE id=1; SELECT public.compatibility_probe_rpc(1,0); COMMIT;'));
  assert.notEqual(rollback.status,0);
  record('transaction rollback preserved data','SELECT n FROM public.compatibility_probe WHERE id=1;',null,'3');
  const holder=spawn(exe('psql'),['-X','-qAt','-v','ON_ERROR_STOP=1','-c','BEGIN;SELECT 1 FROM public.compatibility_probe WHERE id=1 FOR UPDATE;SELECT pg_sleep(2);COMMIT;'],{env,stdio:['ignore','pipe','pipe'],windowsHide:true});
  // Observe the lock-owning backend, not Windows pipe flush timing.
  let holding=false;
  for(let attempt=0;attempt<30;attempt++){
    const ready=sql("SELECT count(*) FROM pg_stat_activity WHERE pid<>pg_backend_pid() AND query LIKE 'BEGIN;SELECT 1 FROM public.compatibility_probe%' AND wait_event='PgSleep';");
    if(ready.status===0&&ready.stdout.trim()==='1'){holding=true;break;}
    await new Promise(resolve=>setTimeout(resolve,20));
  }
  assert.equal(holding,true,'independent session must demonstrably hold the row lock');
  record('independent session row lock timeout preserved',actor("SET lock_timeout='100ms'; SELECT public.compatibility_probe_rpc(1,1);"),'55P03');
  await new Promise(resolve=>holder.once('exit',resolve));
  record('final data and version preserved','SELECT n||\':\'||version FROM public.compatibility_probe WHERE id=1;',null,'3:1');
  record('pre-request registration points to expected gate',"SELECT 'pgrst.db_pre_request=public.check_client_write_contract'=ANY(rolconfig) FROM pg_roles WHERE rolname='authenticator';",null,'t');
} catch(error) {
  summary.failure=error.code||'FOCUSED_TEST_FAILED';
  process.exitCode=1;
} finally {
  if(started||existsSync(join(data,'postmaster.pid'))){const stop=run('pg_ctl',['-D',data,'-m','fast','-w','-t','30','stop'],{stdio:'ignore'});summary.cleanup=stop.status===0?'PASS':'FAIL';if(stop.status!==0)process.exitCode=1;}
  writeFileSync(join(root,'summary.json'),JSON.stringify(summary,null,2)+'\n');
  console.log(JSON.stringify({...summary,evidence:root},null,2));
}
