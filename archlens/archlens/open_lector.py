"""Lector on this computer: is it running, and starting it when the map sends something and it is not.

The two apps are separate servers. They meet in the outbox folder (notes.py); this file only makes sure somebody reads it.
"""
from __future__ import annotations

import atexit
import json
import os
import socket
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

START = 30.0  # seconds a server gets to start

_lock = threading.Lock()
_proc: subprocess.Popen | None = None


def port() -> int:
    return int(os.environ.get("LECTOR_PORT") or 7331)


def url() -> str:
    return f"http://127.0.0.1:{port()}/"


def program() -> Path | None:
    """lector/serve.py beside this package, as in the repository, or the one that ARCHLENS_LECTOR names."""
    named = os.environ.get("ARCHLENS_LECTOR")
    path = Path(named) if named else Path(__file__).resolve().parents[2] / "lector" / "serve.py"
    if path.is_dir():
        path = path / "serve.py"
    return path if path.is_file() else None


def ask() -> dict | None:
    """What Lector says about itself, or nothing when it is not there or is too old to take packs."""
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    try:
        with opener.open(url() + "api/packs", timeout=2) as res:
            got = json.loads(res.read().decode("utf-8"))
    except (OSError, ValueError):
        return None
    return got if isinstance(got, dict) and got.get("lector") else None


def _taken() -> bool:
    try:
        with socket.create_connection(("127.0.0.1", port()), timeout=1):
            return True
    except OSError:
        return False


def _stop() -> None:
    if _proc and _proc.poll() is None:
        _proc.terminate()


def ready() -> dict:
    """Make sure Lector runs. {"url", "pages": open Lector pages} or {"why"}."""
    global _proc
    with _lock:
        got = ask()
        if got:
            return {"url": url(), "pages": int(got.get("pages") or 0)}
        if _taken():
            return {"why": f"An older Lector is running on port {port()}. Close it and start it again: python lector/serve.py"}
        path = program()
        if not path:
            return {"why": ""}
        _proc = subprocess.Popen([sys.executable, str(path)], cwd=str(path.parent), stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                                 env={**os.environ, "LECTOR_PORT": str(port())})
        atexit.register(_stop)
        until = time.monotonic() + START
        while time.monotonic() < until and _proc.poll() is None:
            got = ask()
            if got:
                return {"url": url(), "pages": 0, "started": True}
            time.sleep(.15)
        return {"why": "Lector did not start. Run it in a terminal to see why: python lector/serve.py"}
