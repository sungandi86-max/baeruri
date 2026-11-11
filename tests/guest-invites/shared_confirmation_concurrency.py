"""Focused networkless PostgreSQL concurrency checks for the shared-confirmation RPC.

Run only after run.py has created the owned isolated fixture and applied the new
migration. This module never accepts a database URL or contacts an external DB.
"""
import concurrent.futures
import json

from run import sql

OPERATOR = "36000000-0000-4000-8000-000000000001"
GUESTS = [
    "36000000-0000-4000-8000-000000000002",
    "36000000-0000-4000-8000-000000000003",
]
OPERATOR_MEMBER = "26000000-0000-4000-8000-000000000001"
MEETING = "16000000-0000-4000-8000-000000000001"


def context(uid: str) -> str:
    claims = json.dumps({"sub": uid, "role": "authenticated"}, separators=(",", ":"))
    return (
        "set session authorization authenticator;set role authenticated;"
        "set request.headers='{" + '"x-client-info":"baeruri-web/meeting-v2-20261107"' + "}';"
        f"select set_config('request.jwt.claims','{claims}',false);"
    )


# This test follows run.py --schema-only and therefore owns every prerequisite
# row it uses.  The synthetic prefix is unique to this scenario, avoiding any
# dependency on security.sql or another functional fixture.
sql(
    "insert into auth.users(id) values"
    + ",".join(f"('{uid}')" for uid in [OPERATOR, *GUESTS])
    + ";"
    + "insert into auth.identities(user_id,provider) values"
    + ",".join(f"('{uid}','kakao')" for uid in [OPERATOR, *GUESTS])
    + ";"
    + "insert into public.members("
    + "id,auth_user_id,name,member_type,role,approval_status,status,attendance_manage,guest_payment_manage) "
    + f"values('{OPERATOR_MEMBER}','{OPERATOR}','경합확인운영자','non_sponsor','operator','approved','active',true,true);"
    + "insert into public.saturday_meetings(id,meeting_date,title,start_time,end_time,capacity,court_count,status) "
    + f"values('{MEETING}',(now() at time zone 'Asia/Seoul')::date+4,'공유 승인 경합','15:00','18:00',1,1,'open');"
)
invite = json.loads(
    sql(context(OPERATOR) + f"select public.create_meeting_guest_invite('{MEETING}')::text;").splitlines()[-1]
)
token = invite["token"]


def submit(uid: str) -> None:
    sql(
        context(uid)
        + f"select public.submit_meeting_guest_invite('{token}','경합게스트','female','D','30대');"
    )


with concurrent.futures.ThreadPoolExecutor(2) as pool:
    list(pool.map(submit, GUESTS))

assert sql(
    f"select count(*) from public.meeting_guest_admissions where meeting_id='{MEETING}';"
).strip() == "2"
rows = sql(
    f"select id::text||':'||request_version::text from public.guest_applications "
    f"where meeting_id='{MEETING}' order by id;"
).splitlines()
assert len(rows) == 2, rows


def approve(row: str) -> bool:
    application_id, version = row.split(":")
    try:
        sql(
            context(OPERATOR)
            + "select public.decide_meeting_guest_invite_application("
            + f"'{application_id}','approve',{version});"
        )
        return True
    except RuntimeError as error:
        if "capacity" not in str(error).lower():
            raise
        return False


with concurrent.futures.ThreadPoolExecutor(2) as pool:
    approvals = list(pool.map(approve, rows))

assert sorted(approvals) == [False, True], approvals
assert sql(
    f"select count(*) from public.guest_applications where meeting_id='{MEETING}' and status='approved';"
).strip() == "1"
assert sql(
    f"select count(*) from public.attendance where meeting_id='{MEETING}' and attendance_type='attending';"
).strip() == "1"
assert sql(
    f"select count(*) from public.fee_payments where meeting_id='{MEETING}';"
).strip() == "0"
assert sql(
    f"select count(*) from public.meeting_guest_confirmation_audit where meeting_id='{MEETING}' and action='approve';"
).strip() == "1"
print("PASS: concurrent approvals preserve one seat, one audit, and zero fee rows")
