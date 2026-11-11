import json
from run import docker,NAME
for name in ['baeruri-issue2-guest-api',NAME]:
 r=docker(['inspect',name])
 if r.returncode:continue
 obj=json.loads(r.stdout)[0]
 if obj['Config']['Labels'].get('baeruri.qa')!='issue2':raise RuntimeError('cleanup ownership mismatch')
 if name==NAME and obj['HostConfig']['NetworkMode']!='none':raise RuntimeError('cleanup network ownership mismatch')
 assert docker(['rm','-f',name]).returncode==0
 assert docker(['inspect',name]).returncode!=0
 print('PASS: owned temporary resource removed:',name)
