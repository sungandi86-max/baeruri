"""Only restore the explicitly supplied private function snapshot. No API/guest QA."""
import argparse,importlib.util,pathlib,json,hashlib,time
ROOT=pathlib.Path(__file__).resolve().parents[2]
p=argparse.ArgumentParser();p.add_argument('--private-dir',required=True);args=p.parse_args()
folder=pathlib.Path(args.private_dir).resolve()
assert folder.is_dir() and not any((parent/'.git').exists() for parent in [folder,*folder.parents])
snapshot=json.loads((folder/'function-before.json').read_text());recovery=(folder/'recover-function.sql').read_text()
assert snapshot['md5']=='daa5ad7d6227e7f8d0c2fc13ccbdc323'
assert snapshot['acl']=='{postgres=X/postgres,authenticated=X/postgres}'
spec=importlib.util.spec_from_file_location('local_court',ROOT/'tests/court-stale/reproduce.py');h=importlib.util.module_from_spec(spec);spec.loader.exec_module(h)
h.DB='baeruri-private-function-restore';h.LABEL='court-private-restore'
if h.docker(['inspect',h.DB]).returncode==0:raise RuntimeError('RESOURCE_ALREADY_EXISTS')
try:
 h.checked(['create','--name',h.DB,'--label','baeruri.qa='+h.LABEL,'--network=none','--user=999:999','--read-only','--cap-drop=ALL','--security-opt=no-new-privileges:true','--tmpfs=/var/lib/postgresql/data:rw,uid=999,gid=999,mode=0700','--tmpfs=/var/run/postgresql:rw,uid=999,gid=999,mode=0700','--tmpfs=/tmp:rw,uid=999,gid=999,mode=0700','-e','POSTGRES_HOST_AUTH_METHOD=trust',h.PG])
 h.checked(['start',h.DB])
 for _ in range(60):
  if h.docker(['exec',h.DB,'pg_isready','-h','127.0.0.1','-U','postgres']).returncode==0:break
  time.sleep(.1)
 h.sql('create role anon;create role authenticated;create table public.court_matches(id uuid,meeting_id uuid,match_number int,court_number int,player1_member_id uuid,player2_member_id uuid,player3_member_id uuid,player4_member_id uuid,status text,result_code text,mutation_version bigint,started_at timestamptz,finished_at timestamptz);')
 # Create expected target shape and patched contract, then recover ACTUAL captured DDL.
 sig='public.mutate_court_match(text,uuid,uuid,bigint,integer,integer,uuid[],text)'
 h.sql(snapshot['ddl'].replace("errcode = '40001'","errcode = 'PT409'"))
 h.sql('revoke all on function '+sig+' from public,anon;grant execute on function '+sig+' to authenticated;')
 h.sql(recovery)
 result=json.loads(h.sql("select json_build_object('md5',md5(pg_get_functiondef(p.oid)),'sha256',encode(sha256(convert_to(pg_get_functiondef(p.oid),'UTF8')),'hex'),'owner',pg_get_userbyid(proowner),'acl',proacl::text,'settings',proconfig,'security_definer',prosecdef,'comment',obj_description(p.oid,'pg_proc')) from pg_proc p where oid='"+sig+"'::regprocedure;"))
 for field in ('md5','sha256','owner','acl','settings','security_definer','comment'):assert result[field]==snapshot[field],field
 assert json.loads(h.checked(['inspect',h.DB]))[0]['HostConfig']['NetworkMode']=='none'
 evidence={'scope':'actual operating function definition/owner/ACL restore; no data/Auth restore','result':'PASS','fieldsMatched':list(result),'md5':result['md5'],'sha256':result['sha256'],'recoveryFileSha256':hashlib.sha256((folder/'recover-function.sql').read_bytes()).hexdigest(),'network':'none'}
 manifest=json.loads((folder/'manifest.json').read_text());manifest['restore']='PASS';manifest['restoreEvidence']=evidence
 (folder/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
 print(json.dumps(evidence))
finally:
 h.cleanup(h.DB)
 print('Owned private-restore DB cleaned')
