import concurrent.futures,json
from run import sql
MEETING3='10000000-0000-4000-8000-000000000003'
MEETING4='10000000-0000-4000-8000-000000000004'
def context(uid):
 return "set session authorization authenticator;set role authenticated;set request.headers='{\"x-client-info\":\"baeruri-web/meeting-v2-20261107\"}';select set_config('request.jwt.claims','{\"sub\":\""+uid+"\",\"role\":\"authenticated\"}',false);"
def invite(mid):
 text=sql(context('30000000-0000-4000-8000-000000000001')+f"select public.create_meeting_guest_invite('{mid}')::text;")
 return json.loads(text.splitlines()[-1])['token']
def submit(uid,token):
 try:sql(context(uid)+f"select public.submit_meeting_guest_invite('{token}','합성 경합 게스트','female','D','30대');");return True
 except RuntimeError as e:
  if 'GUEST_INVITE_UNAVAILABLE' not in str(e):raise
  return False
for n,mid in [(3,MEETING3),(4,MEETING4)]:
 sql(f"insert into public.saturday_meetings(id,meeting_date,title,start_time,end_time,capacity,status) values('{mid}',(now() at time zone 'Asia/Seoul')::date+{n},'합성 경합 정모','15:00','18:00',4,'open');")
token=invite(MEETING3)
with concurrent.futures.ThreadPoolExecutor(2) as pool:
 result=list(pool.map(lambda uid:submit(uid,token),['30000000-0000-4000-8000-000000000006','30000000-0000-4000-8000-000000000007']))
assert sorted(result)==[False,True],result
assert sql(f"select count(*) from public.meeting_guest_admissions where meeting_id='{MEETING3}';").strip()=='1'
assert sql(f"select count(*) from public.guest_applications where meeting_id='{MEETING3}';").strip()=='1'
assert sql(f"select count(*) from public.members where guest_meeting_id='{MEETING3}';").strip()=='1'
print('PASS: two identities / one token: one commit, one rejection, no orphan projection')
token=invite(MEETING4)
with concurrent.futures.ThreadPoolExecutor(2) as pool:
 result=list(pool.map(lambda _:submit('30000000-0000-4000-8000-000000000008',token),range(2)))
assert result==[True,True],result
assert sql(f"select count(*) from public.meeting_guest_admissions where meeting_id='{MEETING4}';").strip()=='1'
assert sql(f"select count(*) from public.guest_applications where meeting_id='{MEETING4}';").strip()=='1'
assert sql(f"select count(*) from public.members where guest_meeting_id='{MEETING4}';").strip()=='1'
print('PASS: same identity / duplicate tabs: two idempotent responses, one committed application')
