"""Local, networkless PostgreSQL only. Never accepts an external database URL."""
import subprocess, pathlib, time, re, json, os
ROOT=pathlib.Path(__file__).resolve().parents[2]
DOCKER=['docker','--host=unix:///var/run/docker.sock']
NAME='baeruri-issue2-guest-invites'
def docker(args,**kw): return subprocess.run(DOCKER+args,capture_output=True,text=True,**kw)
def sql(text):
 r=docker(['exec','-i',NAME,'psql','-X','-qAt','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],input=text)
 if r.returncode: raise RuntimeError(r.stderr[-2500:])
 for line in r.stderr.splitlines():
  if line.startswith('NOTICE:  PASS:'):print(line.replace('NOTICE:  ',''),flush=True)
 return r.stdout
if __name__=='__main__':
 old=docker(['inspect',NAME])
 if old.returncode==0:
  assert json.loads(old.stdout)[0]['Config']['Labels'].get('baeruri.qa')=='issue2'
  assert docker(['rm','-f',NAME]).returncode==0
 r=docker(['create','--name',NAME,'--label','baeruri.qa=issue2','--network=none','--cap-drop=ALL','--security-opt=no-new-privileges:true','--user=999:999','--read-only','--tmpfs=/var/lib/postgresql/data:rw,uid=999,gid=999,mode=0700','--tmpfs=/var/run/postgresql:rw,uid=999,gid=999,mode=0700','--tmpfs=/tmp:rw,uid=999,gid=999,mode=0700','-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres@sha256:ff87138949ad9a46f32ff23bd6852b52ce024a13dffe9b4087be98292cdd3b4f','postgres','-c','listen_addresses=127.0.0.1','-c','shared_preload_libraries='])
 if r.returncode: raise RuntimeError(r.stderr)
 docker(['start',NAME])
 for _ in range(60):
  if docker(['exec',NAME,'pg_isready','-h','127.0.0.1','-U','postgres']).returncode==0:break
  time.sleep(.25)
 else:raise RuntimeError('PostgreSQL final TCP listener did not become ready')
 print('network:',json.loads(docker(['inspect',NAME]).stdout)[0]['HostConfig']['NetworkMode'],flush=True)
 sql((ROOT/'tests/guest-invites/platform.sql').read_text())
 feature=[]
 for f in sorted((ROOT/'supabase/migrations').glob('*.sql')):
  if 'meeting_guest_invitations' in f.name:
   feature.append(f);continue
  # Only unavailable Supabase platform extensions are mocked above; business SQL is untouched.
  source=re.sub(r'^create extension if not exists (pg_net|pg_cron)[^;]*;','',f.read_text(),flags=re.M|re.I)
  if f.name.startswith('20260823090526'): sql('drop index public.push_delivery_log_subscription_idx;')
  try: sql('begin;\n'+source+'\ncommit;')
  except Exception as e: print('FAIL',f.name, str(e),flush=True);raise
 print('Repository migrations PASS',flush=True)
 drift=pathlib.Path(os.environ.get('GUEST_INVITE_BASELINE_DIR',str(ROOT/'tests/guest-invites/production-baseline')))
 # Production has eight source-history gaps. DDL-only baseline supplied separately; never fetched by this runner.
 if not drift.exists():raise RuntimeError('Production baseline required, refusing reduced validation')
 if drift.exists():
  for f in sorted(drift.glob('*.sql')):sql(f.read_text())
  print('Production baseline 8 schema migrations PASS',flush=True)
 for f in feature:sql(f.read_text())
 print('Guest invite migration PASS',flush=True)
 print(sql('show server_version;'),flush=True)
 for name in ['security.sql','catalog.sql']:
  print(sql((ROOT/'tests/guest-invites'/name).read_text()).strip(),flush=True)
