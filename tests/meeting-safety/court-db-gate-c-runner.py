"""Gate-C-compatible court lifecycle runner for an already-owned isolated PostgreSQL container."""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
PSQL = "/usr/lib/postgresql/17/bin/psql"
TIMEOUT = 20


def run(args: list[str], *, stdin: str | None = None, timeout: int = TIMEOUT) -> subprocess.CompletedProcess[str]:
    return subprocess.run(args, input=stdin, text=True, capture_output=True, timeout=timeout, check=False)


def psql_base(container: str) -> list[str]:
    return ["docker", "exec", "--interactive", container, PSQL, "-X", "-qAt", "-h", "127.0.0.1", "-U", "postgres", "-d", "qa4b", "-v", "ON_ERROR_STOP=1"]


def psql(container: str, sql: str, variables: dict[str, str] | None = None) -> str:
    args = psql_base(container)
    for key, value in (variables or {}).items():
        if not re.fullmatch(r"[A-Z][A-Z0-9_]*", key) or not re.fullmatch(r"[a-f0-9-]+", value):
            raise RuntimeError("INVALID_PSQL_VARIABLE")
        args.extend(["-v", f"{key}={value}"])
    result = run(args, stdin=sql)
    if result.returncode:
        raise RuntimeError("POSTGRES_SQL_FAILED")
    return result.stdout.strip()


def verify_owned_container(container: str, run_id: str) -> None:
    """Fail closed unless Docker identifies the exact running resource owned by this task/run."""
    if not re.fullmatch(r"baeruri-[a-z0-9-]+", container) or not re.fullmatch(r"[a-z0-9-]{1,64}", run_id):
        raise RuntimeError("OWNED_CONTAINER_IDENTITY_INVALID")
    inspected = run(["docker", "inspect", "--format", "{{json .}}", container])
    if inspected.returncode:
        raise RuntimeError("OWNED_CONTAINER_INSPECT_FAILED")
    try:
        identity = json.loads(inspected.stdout)
        labels = identity["Config"]["Labels"]
        running = identity["State"]["Running"]
    except (KeyError, TypeError, json.JSONDecodeError):
        raise RuntimeError("OWNED_CONTAINER_INSPECT_INVALID") from None
    if labels.get("baeruri.todo") != "5" or labels.get("baeruri.run") != run_id or running is not True:
        raise RuntimeError("OWNED_CONTAINER_LABEL_MISMATCH")


def seed_queue(container: str, meeting: str) -> None:
    values = ",".join(
        f"('{meeting}','20000000-0000-0000-0000-{index:012d}',{index},'waiting')" for index in range(1, 9)
    )
    psql(container, f"delete from public.court_wait_queue where meeting_id='{meeting}'; insert into public.court_wait_queue(meeting_id,member_id,queue_position,status) values {values};")


def snapshot(container: str, meeting: str) -> dict:
    sql = f"""
select json_build_object(
 'matches',count(*),
 'match_number',coalesce(max(match_number),0),
 'active_players',(select count(*) from baeruri_match_private.active_players where meeting_id='{meeting}'),
 'active_members',coalesce((select json_agg(member_id::text order by member_id) from baeruri_match_private.active_players where meeting_id='{meeting}'),'[]'::json),
 'queue_snapshot',(select count(*) from public.court_wait_queue where meeting_id='{meeting}'),
 'queue_members',coalesce((select json_agg(member_id::text order by member_id) from public.court_wait_queue where meeting_id='{meeting}'),'[]'::json),
 'queue_content',coalesce((select json_agg(json_build_object('member_id',member_id::text,'status',status,'queue_position',queue_position) order by queue_position) from public.court_wait_queue where meeting_id='{meeting}'),'[]'::json)
) from public.court_matches where meeting_id='{meeting}';
"""
    return json.loads(psql(container, sql).splitlines()[-1])


def race_sql(case: dict, side: int) -> str:
    meeting = "10000000-0000-0000-0000-000000000003"
    left = [f"20000000-0000-0000-0000-{index:012d}" for index in range(1, 5)]
    right = [f"20000000-0000-0000-0000-{index:012d}" for index in range(5, 9)]
    if case["sharePlayer"]:
        right[0] = left[0]
    roster = left if side == 0 else right
    players = ",".join(f"'{player}'" for player in roster)
    court = case["courtNumbers"][side]
    return ("\\set VERBOSITY verbose\n"
            "set request.jwt.claim.sub='30000000-0000-0000-0000-000000000001';"
            f"select public.mutate_court_match('create','{meeting}',null,null,null,{court},array[{players}]::uuid[],null);")


def run_race_children(children: list[subprocess.Popen[str]], statements: list[str], timeout: float = TIMEOUT) -> list[tuple[str, str]]:
    """Bound both sessions and always kill/reap every child on timeout or any failure."""
    executor = ThreadPoolExecutor(max_workers=2)
    futures = [executor.submit(child.communicate, statements[index], timeout=timeout) for index, child in enumerate(children)]
    try:
        return [future.result() for future in futures]
    finally:
        for child in children:
            if child.poll() is None:
                child.kill()
        for child in children:
            try:
                child.wait(timeout=5)
            except subprocess.TimeoutExpired:
                child.kill()
                child.wait(timeout=5)
        executor.shutdown(wait=True, cancel_futures=True)


def execute_case(container: str, case: dict) -> dict:
    meeting = "10000000-0000-0000-0000-000000000003"
    seed_queue(container, meeting)
    before = snapshot(container, meeting)
    children = [subprocess.Popen(psql_base(container), stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True) for _ in range(2)]
    results = run_race_children(children, [race_sql(case, index) for index in range(2)], timeout=20)
    codes = [child.returncode for child in children]
    states = [match.group(1) for index, (_, stderr) in enumerate(results) if codes[index] and (match := re.search(r"ERROR:\s+([0-9A-Z]{5}):", stderr))]
    after = snapshot(container, meeting)
    committed, rejected = codes.count(0), sum(code != 0 for code in codes)
    if committed != case["expectedCommitted"] or rejected != case["expectedRejected"] or len(states) != rejected or any(state not in case["allowedSqlstates"] for state in states):
        raise RuntimeError(f"CONCURRENCY_RESULT_FAILED_{case['id']}")
    if case["assertNoPartialState"]:
        expected_queue_rows = [row for row in before["queue_content"] if row["member_id"] not in after["active_members"]]
        if (after["matches"] != before["matches"] + 1
                or after["match_number"] != before["match_number"] + 1
                or after["active_players"] != before["active_players"] + 4
                or after["queue_content"] != expected_queue_rows):
            raise RuntimeError(f"CONCURRENCY_PARTIAL_STATE_{case['id']}")
    active = psql(container, f"select id,mutation_version from public.court_matches where meeting_id='{meeting}' and status='playing' and match_number={after['match_number']};")
    match_id, version = active.split("|")
    roster = psql(container, f"select player1_member_id,player2_member_id,player3_member_id,player4_member_id from public.court_matches where id='{match_id}';").split("|")
    psql(container, f"set request.jwt.claim.sub='30000000-0000-0000-0000-000000000001'; select public.mutate_court_match('cancel','{meeting}','{match_id}',{version},null,null,null,null);")
    restored = snapshot(container, meeting)
    expected_tail_rows = expected_queue_rows + [
        {"member_id": member_id, "status": "waiting", "queue_position": 100 + index}
        for index, member_id in enumerate(roster, start=1)
    ]
    if restored["queue_content"] != expected_tail_rows:
        raise RuntimeError(f"CONCURRENCY_CANCEL_QUEUE_RESTORE_FAILED_{case['id']}")
    reuse = run(psql_base(container), stdin=race_sql(case, 0))
    if reuse.returncode:
        raise RuntimeError(f"CONCURRENCY_IMMEDIATE_REUSE_FAILED_{case['id']}")
    reused_number = after["match_number"] + 1
    reused = psql(container, f"select id,mutation_version from public.court_matches where meeting_id='{meeting}' and status='playing' and match_number={reused_number};")
    reused_id, reused_version = reused.split("|")
    psql(container, f"set request.jwt.claim.sub='30000000-0000-0000-0000-000000000001'; select public.mutate_court_match('cancel','{meeting}','{reused_id}',{reused_version},null,null,null,null);")
    return {"id": case["id"], "committed": committed, "rejected": rejected, "sqlstate": states[0], "matchStateRestored": True}


def execute_partner_races(container: str) -> dict[str, str | int]:
    """Prove CAS serialization without coupling different requester rows."""
    meeting = "10000000-0000-0000-0000-000000000001"
    actor = "30000000-0000-0000-0000-000000000001"

    def statement(requester: str, partner: str, version: int) -> str:
        return (
            "\\set VERBOSITY verbose\n"
            f"set request.jwt.claim.sub='{actor}';"
            f"select public.manage_meeting_partner_request('{meeting}','{requester}','{partner}',{version});"
        )

    before_courts = psql(container, "select count(*) from public.court_matches;")
    same_children = [
        subprocess.Popen(psql_base(container), stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        for _ in range(2)
    ]
    same_results = run_race_children(
        same_children,
        [
            statement("20000000-0000-0000-0000-000000000004", "20000000-0000-0000-0000-000000000023", 2),
            statement("20000000-0000-0000-0000-000000000004", "20000000-0000-0000-0000-000000000024", 2),
        ],
    )
    same_codes = [child.returncode for child in same_children]
    if same_codes.count(0) != 1 or sum(code != 0 for code in same_codes) != 1:
        raise RuntimeError("OPERATOR_PARTNER_SAME_REQUESTER_RACE_FAILED")
    failed_stderr = next(stderr for index, (_, stderr) in enumerate(same_results) if same_codes[index] != 0)
    if "PARTNER_VERSION_CONFLICT" not in failed_stderr:
        raise RuntimeError("OPERATOR_PARTNER_SAME_REQUESTER_CAS_FAILED")

    different_children = [
        subprocess.Popen(psql_base(container), stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        for _ in range(2)
    ]
    different_results = run_race_children(
        different_children,
        [
            statement("20000000-0000-0000-0000-000000000001", "20000000-0000-0000-0000-000000000002", 3),
            statement("20000000-0000-0000-0000-000000000004", "20000000-0000-0000-0000-000000000022", 3),
        ],
    )
    if any(child.returncode != 0 for child in different_children):
        raise RuntimeError("OPERATOR_PARTNER_DIFFERENT_REQUESTER_RACE_FAILED")
    if any(stderr for _, stderr in different_results):
        raise RuntimeError("OPERATOR_PARTNER_DIFFERENT_REQUESTER_STDERR")
    if psql(container, "select count(*) from public.court_matches;") != before_courts:
        raise RuntimeError("OPERATOR_PARTNER_RACE_CHANGED_COURTS")
    return {"sameRequesterCommitted": 1, "sameRequesterRejected": 1, "differentRequestersCommitted": 2, "courtRowsUnchanged": "PASS"}


def main() -> int:
    container = os.environ.get("BAERURI_GATE_C_CONTAINER", "")
    run_id = os.environ.get("BAERURI_GATE_C_RUN_ID", "")
    verify_owned_container(container, run_id)
    payload_result = run(["node", str(HERE / "court-db-recommendation-payload.mjs")])
    if payload_result.returncode:
        raise RuntimeError("RECOMMENDATION_PAYLOAD_FAILED")
    payload = json.loads(payload_result.stdout)
    if payload["preferredQuota"] != {"maximum": 3, "enforced": True, "pair": ["20000000-0000-0000-0000-000000000001", "20000000-0000-0000-0000-000000000002"]}:
        raise RuntimeError("PREFERRED_QUOTA_FAILED")
    partner_races = execute_partner_races(container)
    players = payload["a"] + payload["b"]
    variables = {f"AUTO_P{index + 1}": player for index, player in enumerate(players)}
    preferred_pair_sql = """
insert into public.meeting_partner_requests(meeting_id,requester_id,partner_id,request_version)
values('10000000-0000-0000-0000-000000000001', :'AUTO_REQUESTER', :'AUTO_PARTNER', 1)
on conflict(meeting_id,requester_id) do update
set partner_id=excluded.partner_id, request_version=public.meeting_partner_requests.request_version+1;
select public.partner_request_revision('10000000-0000-0000-0000-000000000001');
"""
    preferred_revision = psql(
        container,
        preferred_pair_sql,
        {"AUTO_REQUESTER": payload["a"][0], "AUTO_PARTNER": payload["a"][1]},
    ).splitlines()[-1]
    variables["AUTO_REVISION"] = preferred_revision
    scenario = psql(container, (HERE / "court-db-lifecycle-scenarios.sql").read_text(), variables)
    scenario_report = json.loads(scenario.splitlines()[-1])
    concurrency_cases = json.loads((HERE / "court-db-concurrency-cases.json").read_text())
    concurrency = [execute_case(container, case) for case in concurrency_cases]
    print(json.dumps({"scenario": scenario_report, "concurrency": concurrency, "operatorPartnerRaces": partner_races, "preferredQuota": "PASS", "cleanup": "DEFERRED_TO_OWNER", "cleanupOwner": "outer Gate C container owner"}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
