"""Lector starts with nothing but Python and the folder archlens beside it, also without start.py."""
import json
import os
import socket
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

SERVE = Path(__file__).resolve().parents[1] / "serve.py"


def alone(home: Path, **more: str) -> dict:
    """No PYTHONPATH and, with -S, no installed package: neither one that brings archlens nor its parsers."""
    env = {name: value for name, value in os.environ.items() if name not in ("PYTHONPATH", "LECTOR_ARCHLENS")}
    return {**env, "HOME": str(home), "USERPROFILE": str(home), "PYTHONIOENCODING": "utf-8", "ARCHLENS_NO_UPDATE_CHECK": "1", "LECTOR_CLAUDE": sys.executable, "LECTOR_CURSOR_AGENT": sys.executable, **more}


def test_serve_py_starts_by_itself(tmp_path):
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        port = probe.getsockname()[1]
    proc = subprocess.Popen([sys.executable, "-S", str(SERVE)], cwd=tmp_path, env=alone(tmp_path, LECTOR_PORT=str(port)), stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    said = {}
    try:
        until = time.monotonic() + 45
        while not said and time.monotonic() < until and proc.poll() is None:
            try:
                with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(f"http://127.0.0.1:{port}/api/version", timeout=5) as res:
                    said = json.loads(res.read())
            except OSError:
                time.sleep(.1)
    finally:
        proc.kill()
        errors = proc.communicate()[1].decode("utf-8", "replace")
    assert said.get("app") == "lector", errors


def test_without_archlens_it_says_what_is_missing(tmp_path):
    got = subprocess.run([sys.executable, "-S", str(SERVE)], cwd=tmp_path, env=alone(tmp_path, LECTOR_ARCHLENS=str(tmp_path / "nothing")), capture_output=True, text=True, encoding="utf-8", timeout=60)
    assert got.returncode == 1 and "Lector needs the folder archlens" in got.stderr and "Traceback" not in got.stderr
