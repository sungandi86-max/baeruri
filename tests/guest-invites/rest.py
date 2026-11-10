"""Real PostgREST sharing the network=none DB namespace; no published ports."""
import base64,hashlib,hmac,http.client,io,json,shlex,time
from run import docker,sql,NAME
API='baeruri-issue2-guest-api'
SECRET='synthetic-local-issue2-jwt-secret-not-a-production-credential'
def jwt(uid):
 def enc(v):return base64.urlsafe_b64encode(json.dumps(v,separators=(',',':')).encode()).rstrip(b'=')
 body=enc({'alg':'HS256','typ':'JWT'})+b'.'+enc({'sub':uid,'role':'authenticated','aud':'authenticated','exp':int(time.time())+3600})
 return (body+b'.'+base64.urlsafe_b64encode(hmac.new(SECRET.encode(),body,hashlib.sha256).digest()).rstrip(b'=')).decode()
def request(method,path,body=None,uid=None):
 payload=json.dumps(body).encode() if body is not None else b''
 headers={'Host':'localhost','Connection':'close','Content-Type':'application/json','Content-Length':str(len(payload)),'x-client-info':'baeruri-web/meeting-v2-20261107'}
 if uid:headers['Authorization']='Bearer '+jwt(uid)
 raw=(method+' '+path+' HTTP/1.1\r\n'+''.join(k+': '+v+'\r\n' for k,v in headers.items())+'\r\n').encode()+payload
 script="exec 3<>/dev/tcp/127.0.0.1/3000\nprintf '%s' "+shlex.quote(raw.decode())+" >&3\ncat <&3\n"
 result=docker(['exec','-i',NAME,'bash'],input=script,timeout=15)
 if result.returncode:raise RuntimeError('local HTTP transport failed')
 class Socket:
  def makefile(self,*args):return io.BytesIO(result.stdout.encode())
 response=http.client.HTTPResponse(Socket());response.begin();data=response.read()
 return response.status,json.loads(data) if data else None
old=docker(['inspect',API])
if old.returncode==0:
 assert json.loads(old.stdout)[0]['Config']['Labels'].get('baeruri.qa')=='issue2';docker(['rm','-f',API])
r=docker(['create','--name',API,'--label','baeruri.qa=issue2','--network=container:'+NAME,'--cap-drop=ALL','--read-only','--security-opt=no-new-privileges:true','-e','PGRST_DB_URI=postgres://authenticator@127.0.0.1:5432/postgres','-e','PGRST_DB_SCHEMAS=public','-e','PGRST_DB_ANON_ROLE=anon','-e','PGRST_SERVER_HOST=127.0.0.1','-e','PGRST_JWT_SECRET='+SECRET,'postgrest/postgrest@sha256:d09618df2b7b9547c80a076c2f4045b326be8d7ac06060d263caefec1334e3c9'])
assert r.returncode==0,r.stderr
assert docker(['start',API]).returncode==0
for _ in range(40):
 try:
  if request('GET','/')[0]==200:break
 except Exception:pass
 time.sleep(.25)
else:raise RuntimeError('PostgREST not ready')
operator='30000000-0000-4000-8000-000000000001';guest='30000000-0000-4000-8000-000000000006'
code,issued=request('POST','/rpc/create_meeting_guest_invite',{'p_meeting_id':'10000000-0000-4000-8000-000000000003'},operator)
assert code==200,code
token=issued['token']
code,preview=request('POST','/rpc/preview_meeting_guest_invite',{'p_token':token})
assert code==200 and set(preview)=={'title','date','start','end','place','expires_at'},code
print('PASS: HTTP anonymous preview exposes only six fields')
for table in ['members','saturday_meetings','attendance','court_matches','fee_payments','guest_applications','meeting_guest_invites','meeting_guest_admissions']:
 code,data=request('GET','/'+table+'?select=*',uid=guest)
 assert code in [401,403] or (code==200 and data==[]),(table,code)
 print('PASS: direct REST guest read denied/empty:',table)
for name,args in [('create_meeting_guest_invite',{'p_meeting_id':'10000000-0000-4000-8000-000000000003'}),('normalize_court_wait_queue',{'target_meeting_id':'10000000-0000-4000-8000-000000000003'}),('get_guest_applications',{'target_meeting_id':'10000000-0000-4000-8000-000000000002'})]:
 code,data=request('POST','/rpc/'+name,args,guest)
 assert code in [400,401,403,404],(name,code)
 print('PASS: direct REST privileged RPC blocked:',name)
assert json.loads(docker(['inspect',NAME]).stdout)[0]['HostConfig']['NetworkMode']=='none'
assert json.loads(docker(['inspect',API]).stdout)[0]['NetworkSettings']['Ports']=={}
print('PASS: REST and PostgreSQL remain networkless with zero published ports')
