"""Apply the legacy fixture and required migrations in one reproducible order, then call the court runner."""
from __future__ import annotations

import importlib.util
import os
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
runner_path = HERE / "court-db-gate-c-runner.py"
spec = importlib.util.spec_from_file_location("court_db_gate_c_runner", runner_path)
if spec is None or spec.loader is None:
    raise RuntimeError("RUNNER_IMPORT_FAILED")
runner = importlib.util.module_from_spec(spec)
spec.loader.exec_module(runner)


def main() -> int:
    container = os.environ.get("BAERURI_GATE_C_CONTAINER", "")
    run_id = os.environ.get("BAERURI_GATE_C_RUN_ID", "")
    runner.verify_owned_container(container, run_id)
    legacy_fixture = Path(os.environ.get("BAERURI_GATE_C_LEGACY_FIXTURE", "")).resolve()
    if not legacy_fixture.is_file() or legacy_fixture.name != "fixture.sql":
        raise RuntimeError("LEGACY_FIXTURE_REQUIRED")
    ordered_sql = [
        legacy_fixture,
        HERE / "court-db-fixture-extension.sql",
        ROOT / "supabase/migrations/20261027090000_harden_court_match_mutations.sql",
        ROOT / "supabase/migrations/20261027120000_allocate_court_match_numbers.sql",
        HERE / "court-db-attendance-checked-in-fixture.sql",
        ROOT / "supabase/migrations/20261104100000_add_meeting_partner_requests.sql",
        ROOT / "supabase/migrations/20261104101000_guard_preferred_partner_matches.sql",
        ROOT / "supabase/migrations/20261104102000_add_member_participation.sql",
        ROOT / "supabase/migrations/20261105130000_guard_court_rpc_boundaries.sql",
        ROOT / "supabase/migrations/20261105140000_persist_court_match_results.sql",
        ROOT / "supabase/migrations/20261106013216_manage_operator_meeting_partner_requests.sql",
        HERE / "court-db-preferred-partner-fixture.sql",
        HERE / "operator-partner-db-scenarios.sql",
        HERE / "court-db-post-migration-preflight.sql",
    ]
    for sql_path in ordered_sql:
        if not sql_path.is_file():
            raise RuntimeError("SETUP_INPUT_MISSING")
        runner.psql(container, sql_path.read_text())
    completed = subprocess.run(["python", "-I", "-B", str(runner_path)], text=True, env=os.environ.copy(), check=False)
    return completed.returncode


if __name__ == "__main__":
    raise SystemExit(main())
