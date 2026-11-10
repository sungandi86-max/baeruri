"""ONLY new operation scripts: no HTTP retry reproduction or guest QA rerun."""
import importlib.util,pathlib,json,time
ROOT=pathlib.Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('local_court',ROOT/'tests/court-stale/reproduce.py');h=importlib.util.module_from_spec(spec);spec.loader.exec_module(h)
h.DB='baeruri-court-stale-ops-review';h.LABEL='court-stale-ops-review'
OPS=ROOT/'docs/qa/court-stale/ops'
if h.docker(['inspect',h.DB]).returncode==0:raise RuntimeError('RESOURCE_ALREADY_EXISTS')
try:
 h.checked(['create','--name',h.DB,'--label','baeruri.qa='+h.LABEL,'--network=none','--user=999:999','--read-only','--cap-drop=ALL','--security-opt=no-new-privileges:true','--tmpfs=/var/lib/postgresql/data:rw,uid=999,gid=999,mode=0700','--tmpfs=/var/run/postgresql:rw,uid=999,gid=999,mode=0700','--tmpfs=/tmp:rw,uid=999,gid=999,mode=0700','-e','POSTGRES_HOST_AUTH_METHOD=trust',h.PG])
 h.checked(['start',h.DB])
 for _ in range(60):
  if h.docker(['exec',h.DB,'pg_isready','-h','127.0.0.1','-U','postgres']).returncode==0:break
  time.sleep(.1)
 h.sql("""create role anon;create role authenticated;
 create table public.court_matches(id uuid,meeting_id uuid,match_number int,court_number int,player1_member_id uuid,player2_member_id uuid,player3_member_id uuid,player4_member_id uuid,status text,result_code text,mutation_version bigint,started_at timestamptz,finished_at timestamptz);
 create schema supabase_migrations;create table supabase_migrations.schema_migrations(version text primary key,statements text[],name text,created_by text,idempotency_key text,rollback text[]);""")
 historical=(ROOT/'supabase/migrations/20261105140000_persist_court_match_results.sql').read_text()
 h.sql(historical[historical.index('create function public.mutate_court_match('):historical.index('revoke insert, update, delete')])
 definition="pg_get_functiondef('public.mutate_court_match(text,uuid,uuid,bigint,integer,integer,uuid[],text)'::regprocedure)"
 original=h.sql('select '+definition+';')
 snapshot=json.loads(h.sql((OPS/'function-backup.sql').read_text()))
 assert snapshot['definition_md5']=='daa5ad7d6227e7f8d0c2fc13ccbdc323'
 assert snapshot['definition_sha256']=='17fa46026884ecc3e78b6a96bfa2300d68f7ba38c90a8bfa8865c4c2df51934d'
 h.sql((OPS/'preflight.sql').read_text());h.sql((OPS/'monitor.sql').read_text())
 bundle=(OPS/'apply-prepared.sql').read_text();migration=(ROOT/'supabase/migrations/20261110153308_court_stale_conflict_no_retry.sql').read_text()
 assert bundle.count(migration)==2 # execution + identical history source
 h.sql(bundle)
 assert h.sql('select md5('+definition+');').strip()=='2922993f4301df8c08607c658cb0eba3'
 assert h.sql("select (statements[1]="+'$source$'+migration+'$source$'+") from supabase_migrations.schema_migrations where version='20261110153308';").strip()=='t'
 print('PASS: prepared one-migration transaction + exact history source; preflight/monitor SQL valid')
 try:h.sql(bundle)
 except RuntimeError:pass
 else:raise AssertionError('duplicate apply accepted')
 assert h.sql('select count(*) from supabase_migrations.schema_migrations;').strip()=='1'
 print('PASS: duplicate application rejected without extra history')
 # Restore from the synthetic snapshot in memory; no production backup claimed.
 h.sql(snapshot['ddl'])
 assert h.sql('select '+definition+';')==original
 print('PASS: synthetic function-definition backup restores exact baseline')
 h.sql(migration)
 h.sql((OPS/'rollback.sql').read_text())
 assert h.sql('select '+definition+';')==original
 assert h.sql('select count(*) from supabase_migrations.schema_migrations;').strip()=='1'
 print('PASS: guarded rollback restores exact body; no history deletion')
 try:h.sql((OPS/'rollback.sql').read_text())
 except RuntimeError:pass
 else:raise AssertionError('unexpected rollback state accepted')
 print('PASS: rollback rejects wrong baseline')
finally:
 h.cleanup(h.DB)
 print('Owned isolated operation-review DB cleaned')
