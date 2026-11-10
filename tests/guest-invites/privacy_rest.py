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
operator='30000000-0000-4000-8000-000000000001'
regular='30000000-0000-4000-8000-000000000002'
other='30000000-0000-4000-8000-000000000003'
guest='30000000-0000-4000-8000-000000000005'
code,rows=request('POST','/rpc/get_member_directory',{},regular)
assert code==200
assert not any(row['id'].endswith('000000000004') for row in rows)
assert all(row['birth_date'] is None and row['birth_year'] is None and row['gender'] is None and row['avatar_path'] is None for row in rows if row['member_type']=='guest')
print('PASS: REST ordinary directory hides unconfirmed identities and private guest fields')
code,rows=request('POST','/rpc/get_member_directory',{},operator)
assert code==200 and any(row['id'].endswith('000000000004') for row in rows)
print('PASS: REST operator can review unconfirmed guest identity')
code,rows=request('POST','/rpc/get_member_directory',{},other)
assert code==200 and all(row['member_type']!='guest' for row in rows)
print('PASS: REST another meeting cannot retrieve guest identities')
for number,token,hidden in [(5,'a','가상초대게스트6'),(6,'b','가상초대게스트5')]:
 uid='30000000-0000-4000-8000-'+str(number).zfill(12)
 code,status=request('POST','/rpc/get_meeting_guest_invite_status',{'p_token':token*64},uid)
 assert code==200 and status['name']=='가상초대게스트'+str(number)
 payload=json.dumps(status,ensure_ascii=False)
 assert hidden not in payload and '가상정회원7' not in payload
 assert sum(p['name']=='게스트 참가자' and p['level'] is None for p in status['matches'][0]['players'])==2
 print('PASS: REST guest '+str(number)+' response strips other invited/registered guest PII')
code,error=request('POST','/rpc/get_member_directory',{},guest)
assert code==400 and error['code']=='P0001'
print('PASS: REST external guest cannot call directory directly')
assert json.loads(docker(['inspect',NAME]).stdout)[0]['HostConfig']['NetworkMode']=='none'
print('PRIVACY_REST_PASS')
