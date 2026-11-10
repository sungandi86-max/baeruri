"""Bounded exact RPC error-path regression, PG17.11/PostgREST14.5, network=none.
Minimal schema/permission stubs intentionally do NOT certify production RLS/triggers.
No external DB URL, credentials, real identities, or host-published ports accepted.
"""
import pathlib, subprocess, json, time, shlex, io, http.client
ROOT=pathlib.Path(__file__).resolve().parents[2]
D=['docker','--host=unix:///var/run/docker.sock']
DB='baeruri-stale-conflict-db';API='baeruri-stale-conflict-api';LABEL='court-stale-conflict'
PG='postgres@sha256:ff87138949ad9a46f32ff23bd6852b52ce024a13dffe9b4087be98292cdd3b4f'
REST='postgrest/postgrest@sha256:b574528fe109c8343c1247155734d03df8c34b462f342dca0ccc20244fc36ef9'
MEETING='10000000-0000-4000-8000-000000000001';MATCH='20000000-0000-4000-8000-000000000001'
def docker(args,**kw):return subprocess.run(D+args,capture_output=True,text=True,**kw)
def checked(args,**kw):
 r=docker(args,**kw)
 if r.returncode:raise RuntimeError(r.stderr[-2000:])
 return r.stdout

def sql(source):return checked(['exec','-i',DB,'psql','-X','-qAt','-U','postgres','-v','ON_ERROR_STOP=1'],input=source)
def cleanup(name):
 r=docker(['inspect',name])
 if not r.returncode:
  obj=json.loads(r.stdout)[0]
  assert obj['Config']['Labels'].get('baeruri.qa')==LABEL
  if name==DB:assert obj['HostConfig']['NetworkMode']=='none'
  else:
   db=json.loads(checked(['inspect',DB]))[0]
   assert obj['HostConfig']['NetworkMode'] in ('container:'+DB,'container:'+db['Id'])
  checked(['rm','-f',name])
def start_api():
 checked(['create','--name',API,'--label','baeruri.qa='+LABEL,'--network=container:'+DB,'--cap-drop=ALL','--read-only','--security-opt=no-new-privileges:true',
 '-e','PGRST_DB_URI=postgres://authenticator@127.0.0.1:5432/postgres','-e','PGRST_DB_SCHEMAS=public','-e','PGRST_DB_ANON_ROLE=authenticated',
 '-e','PGRST_DB_PRE_REQUEST=public.count_attempt','-e','PGRST_SERVER_HOST=127.0.0.1',REST])
 checked(['start',API])
 for _ in range(15):
  try:
   result=request(None)
   if result[0]==200:return
   last=str(result)
  except Exception as error:last=repr(error)
  time.sleep(.1)
 raise RuntimeError('API_NOT_READY: '+last+' '+docker(['logs',API]).stderr[-1000:])
def command(operation,version=0):
 if operation is None:method,path,body='GET','/',''
 else:method,path,body='POST','/rpc/mutate_court_match',json.dumps({'p_operation':operation,'p_meeting_id':MEETING,'p_match_id':MATCH,'p_expected_version':version,'p_match_number':None,'p_court_number':None,'p_player_ids':None,'p_result_code':'team_a' if operation=='finish' else None})
 raw=f'{method} {path} HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\nContent-Type: application/json\r\nContent-Length: {len(body)}\r\n\r\n{body}'
 return D+['exec','-i',DB,'bash','-c',"exec 3<>/dev/tcp/127.0.0.1/3000; printf '%s' "+shlex.quote(raw)+" >&3; cat <&3"]
def request(operation,version=0):
 r=subprocess.run(command(operation,version),capture_output=True,timeout=3)
 class Socket:
  def makefile(self,*args):return io.BytesIO(r.stdout)
 response=http.client.HTTPResponse(Socket());response.begin();body=response.read()
 return response.status,json.loads(body) if body else None

def main():
 for name in (API,DB):
  if docker(['inspect',name]).returncode==0:raise RuntimeError('RESOURCE_ALREADY_EXISTS; inspect ownership before manual cleanup')
 try:
  checked(['create','--name',DB,'--label','baeruri.qa='+LABEL,'--network=none','--user=999:999','--read-only','--cap-drop=ALL','--security-opt=no-new-privileges:true',
   '--tmpfs=/var/lib/postgresql/data:rw,uid=999,gid=999,mode=0700','--tmpfs=/var/run/postgresql:rw,uid=999,gid=999,mode=0700','--tmpfs=/tmp:rw,uid=999,gid=999,mode=0700',
   '-e','POSTGRES_HOST_AUTH_METHOD=trust',PG,'postgres','-c','listen_addresses=127.0.0.1'])
  checked(['start',DB])
  for _ in range(60):
   if docker(['exec',DB,'pg_isready','-h','127.0.0.1','-U','postgres']).returncode==0:break
   time.sleep(.1)
  sql("""create role authenticated nologin; create role anon nologin;create role authenticator login;grant authenticated to authenticator;
  create schema auth;create function auth.uid() returns uuid language sql as $$select '30000000-0000-4000-8000-000000000001'::uuid$$;
  create function public.has_baeruri_permission(text) returns boolean language sql as $$select true$$;
  create table public.members(id uuid,auth_user_id uuid,approval_status text,status text,role text,attendance_manage boolean);
  insert into public.members values('30000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000001','approved','active','operator',true);
  create table public.saturday_meetings(id uuid,status text,court_count int);
  create table public.court_matches(id uuid primary key,meeting_id uuid,match_number int,court_number int,player1_member_id uuid,player2_member_id uuid,player3_member_id uuid,player4_member_id uuid,status text,result_code text,mutation_version bigint,started_at timestamptz,finished_at timestamptz);
  create sequence public.attempts;
  create function public.count_attempt() returns void language plpgsql security definer as $$begin if current_setting('request.method',true)='POST' then perform nextval('public.attempts');end if;end$$;
  """)
  historical=(ROOT/'supabase/migrations/20261105140000_persist_court_match_results.sql').read_text()
  body=historical[historical.index('create function public.mutate_court_match('):historical.index('revoke insert, update, delete')]
  sql(body)
  definition="pg_get_functiondef('public.mutate_court_match(text,uuid,uuid,bigint,integer,integer,uuid[],text)'::regprocedure)"
  before=sql('select '+definition+';')
  assert sql('select md5('+definition+');').strip()=='daa5ad7d6227e7f8d0c2fc13ccbdc323'
  acl=sql("select proacl::text||proconfig::text||prosecdef::text from pg_proc where oid='public.mutate_court_match(text,uuid,uuid,bigint,integer,integer,uuid[],text)'::regprocedure;")
  sql(f"insert into public.saturday_meetings values('{MEETING}','open',2);insert into public.court_matches(id,meeting_id,status,mutation_version) values('{MATCH}','{MEETING}','playing',1);")
  initial=sql('select row_to_json(court_matches) from public.court_matches;')
  start_api();sql('alter sequence public.attempts restart with 1;')
  pending=subprocess.Popen(command('finish'),stdout=subprocess.PIPE,stderr=subprocess.PIPE)
  time.sleep(.3)
  retries=int(sql('select last_value from public.attempts;'))
  assert pending.poll() is None and retries>1,('40001 did not reproduce internal retry',retries)
  cleanup(API);pending.communicate(timeout=5)
  assert sql('select row_to_json(court_matches) from public.court_matches;')==initial
  print('PASS: one old HTTP request internally retried',retries,'times in bounded 300ms; match unchanged')
  sql((ROOT/'supabase/migrations/20261110153308_court_stale_conflict_no_retry.sql').read_text())
  after=sql('select '+definition+';')
  assert after==before.replace("errcode = '40001'","errcode = 'PT409'")
  assert sql("select proacl::text||proconfig::text||prosecdef::text from pg_proc where oid='public.mutate_court_match(text,uuid,uuid,bigint,integer,integer,uuid[],text)'::regprocedure;")==acl
  print('PASS: only error code changed; full body/locks/version checks/ACL/security attributes preserved')
  start_api()
  for operation in ('start','replace','finish','cancel'):
   sql('alter sequence public.attempts restart with 1;')
   code,data=request(operation)
   assert code==409 and data['code']=='PT409' and data['message']=='COURT_MATCH_STALE_VERSION',(operation,code,data)
   assert int(sql('select last_value from public.attempts;'))==1
   assert sql('select row_to_json(court_matches) from public.court_matches;')==initial
   assert sql("select count(*) from pg_locks where locktype='advisory';").strip()=='0'
   print('PASS:',operation,'stale conflict returns HTTP409 in one attempt; no partial save; locks released')
  code,data=request('finish',1)
  assert code==200 and data['status']=='finished' and data['result_code']=='team_a' and data['mutation_version']==2
  print('PASS: current version finish persists result and increments version once')
  sql('update public.members set attendance_manage=false;')
  code,data=request('finish',2)
  # Harness uses authenticated as its anonymous role without a JWT: PostgREST maps 42501 to 401.
  assert code==401 and data['code']=='42501',(code,data)
  assert sql("select has_function_privilege('anon','public.mutate_court_match(text,uuid,uuid,bigint,integer,integer,uuid[],text)','EXECUTE');").strip()=='f'
  print('PASS: operator permission rejection and anonymous EXECUTE denial unchanged')
  assert sql("select to_regprocedure('public.mutate_court_match(text,uuid,uuid,bigint,integer,integer,uuid[])') is null;").strip()=='t'
  obj=json.loads(checked(['inspect',DB]))[0];api=json.loads(checked(['inspect',API]))[0]
  assert obj['HostConfig']['NetworkMode']=='none' and not obj['HostConfig'].get('PortBindings') and not api['HostConfig'].get('PortBindings')
  print('PASS: PG17.11 + PostgREST14.5 networkless; no published ports; old overload absent')
 finally:
  cleanup(API);cleanup(DB)
  print('Owned isolated resources cleaned')
if __name__=='__main__':main()
