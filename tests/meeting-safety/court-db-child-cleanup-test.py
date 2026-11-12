"""Executable proof that timed-out race children are killed and reaped."""
from __future__ import annotations

import importlib.util
import subprocess
import sys
from pathlib import Path

runner_path = Path(__file__).with_name("court-db-gate-c-runner.py")
spec = importlib.util.spec_from_file_location("court_db_gate_c_runner", runner_path)
if spec is None or spec.loader is None:
    raise RuntimeError("RUNNER_IMPORT_FAILED")
runner = importlib.util.module_from_spec(spec)
spec.loader.exec_module(runner)

children = [
    subprocess.Popen([sys.executable, "-c", "import time; time.sleep(60)"], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    for _ in range(2)
]
try:
    runner.run_race_children(children, ["", ""], timeout=0.05)
    raise AssertionError("TIMEOUT_EXPECTED")
except subprocess.TimeoutExpired:
    pass
if any(child.poll() is None for child in children):
    raise AssertionError("CHILD_LEAKED")
print("CHILD_CLEANUP_PASS")
