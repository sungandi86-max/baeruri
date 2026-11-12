"""Run guest preferred-partner QA on an isolated local Docker PostgreSQL 17.
Never connects to any remote database. Must run from repository root.
"""
import pathlib
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
NAME = "baeruri-issue2-guest-invites"
DOCKER = ["docker", "--host=unix:///var/run/docker.sock"]


def run(command, **kwargs):
    print("+", " ".join(command), flush=True)
    return subprocess.run(command, cwd=ROOT, check=True, **kwargs)


if __name__ == "__main__":
    try:
        run([sys.executable, "tests/guest-invites/run.py", "--schema-only"])
        with (ROOT / "tests/guest-invites/guest-partner-pending.sql").open("rb") as sql:
            run(DOCKER + ["exec", "-i", NAME, "psql", "-X", "-qAt", "-U", "postgres",
                          "-d", "postgres", "-v", "ON_ERROR_STOP=1"], stdin=sql)
        print("GUEST_PARTNER_LOCAL_PG_PASS", flush=True)
    finally:
        run([sys.executable, "tests/guest-invites/cleanup.py"])
