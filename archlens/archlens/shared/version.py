"""Which version runs, whether the folder already holds a newer one, and whether there is a newer one to fetch.

A server keeps the code it was started with. After `git pull` the page is new and the server behind it is still the old one,
and from the outside the two look the same. So each server remembers a stamp of its code from the start and compares it with
the files on disk. start.py loads this file by its path, before anything is installed.
"""
from __future__ import annotations

import hashlib
import json
import os
import subprocess
import sys
import threading
import time
from pathlib import Path

BRANCH = "main"
LOOK = 1800.0  # seconds between two questions to the remote repository
_QUIET = {"GIT_TERMINAL_PROMPT": "0", "GCM_INTERACTIVE": "never", "GIT_ASKPASS": "", "SSH_ASKPASS": ""}
_lock = threading.Lock()
_remote: dict = {"at": 0.0, "commit": "", "busy": False}


def home() -> Path | None:
    """The folder of the repository with both apps; nothing when this app was installed without it."""
    for folder in Path(__file__).resolve().parents:
        if (folder / "lector" / "serve.py").is_file() and (folder / "archlens" / "archlens" / "server.py").is_file():
            return folder
    return None


def _digest(files: list[Path]) -> str:
    seen = hashlib.sha256()
    for file in files:
        try:
            # Git on Windows writes \r\n: the same version has one stamp on every computer.
            seen.update(file.name.encode("utf-8") + b"\0" + file.read_bytes().replace(b"\r\n", b"\n") + b"\0")
        except OSError:
            continue
    return seen.hexdigest()[:12]


def code_stamp(root: Path | None = None) -> str:
    """The code that a server loads when it starts. Both apps share modules, so they share the stamp."""
    root = root or home()
    if not root:
        return _digest(sorted(Path(__file__).resolve().parents[1].rglob("*.py")))
    parts = sorted(folder.parent for folder in (root / "lector").glob("*/__init__.py"))  # not the tests, nor what the page is made of
    return _digest([*sorted((root / "archlens" / "archlens").rglob("*.py")), *sorted((root / "lector").glob("*.py")), *(file for part in parts for file in sorted(part.rglob("*.py")) if "tests" not in file.parts[len(part.parts):])])


def page_stamp(root: Path | None = None) -> str:
    """What the browser loads. It is read from disk for every visit, so an open page can be older than the server."""
    root = root or home()
    if not root:
        return ""
    web = root / "archlens" / "archlens" / "web"
    return _digest([root / "lector" / "web" / "dist" / "index.html", *sorted(p for p in web.glob("*") if p.is_file())])


def git(*args: str, timeout: float = 8.0) -> str:
    """The answer of git about this repository, or nothing. It never asks anybody for a password."""
    root = home()
    if not root:
        return ""
    hidden = {"creationflags": subprocess.CREATE_NO_WINDOW} if os.name == "nt" else {}
    try:
        got = subprocess.run(["git", "-C", str(root), *args], capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=timeout, stdin=subprocess.DEVNULL,
                             env={**os.environ, **_QUIET}, **hidden)
    except (OSError, subprocess.SubprocessError):
        return ""
    return got.stdout.strip() if got.returncode == 0 else ""


def _commit() -> tuple[str, str]:
    commit, _, day = git("log", "-1", "--format=%h %cs").partition(" ")
    return commit, day


STARTED = {"stamp": code_stamp(), "commit": _commit(), "at": time.time()}


def _ask_remote() -> None:
    try:
        said = git("ls-remote", "origin", "refs/heads/" + BRANCH, timeout=20)
        with _lock:
            _remote["commit"] = said.split()[0] if said else _remote["commit"]
    finally:
        with _lock:
            _remote.update(at=time.monotonic(), busy=False)


def look_for_newer(wait: float = 0.0) -> None:
    """Asks the remote repository for its newest commit, at most every half an hour and without holding anybody up."""
    if os.environ.get("ARCHLENS_NO_UPDATE_CHECK") or not home():
        return
    with _lock:
        if _remote["busy"] or (_remote["at"] and time.monotonic() - _remote["at"] < LOOK):
            return
        _remote["busy"] = True
    asked = threading.Thread(target=_ask_remote, daemon=True)
    asked.start()
    if wait:
        asked.join(wait)


def newer() -> bool:
    """Whether the remote main holds a commit that this folder does not."""
    with _lock:
        commit = _remote["commit"]
    return bool(commit) and git("merge-base", commit, "HEAD") != commit


def report_path() -> Path:
    """Where start.py says how the last start went; a page that asked for an update reads it from here."""
    return Path.home() / ".archlens" / "start.json"


def last_start() -> dict:
    try:
        got = json.loads(report_path().read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return got if isinstance(got, dict) else {}


def view(app: str) -> dict:
    """What a page shows about the version and what start.py asks for."""
    look_for_newer()
    root = home()
    old = code_stamp(root) != STARTED["stamp"]
    commit, day = STARTED["commit"] if old else _commit()
    return {"app": app, "pid": os.getpid(), "commit": commit, "date": day, "stamp": STARTED["stamp"], "page": page_stamp(root), "old": old, "newer": newer(), "checked": bool(_remote["commit"]),
            "root": str(root or ""), "canUpdate": bool(root and (root / "start.py").is_file()), "start": last_start()}


def update() -> None:
    """Starts start.py on its own: it fetches the newest version, stops both servers, this one too, and starts them again."""
    root = home()
    if not root or not (root / "start.py").is_file():
        raise ValueError("This copy was installed without start.py. Update it the way it was installed.")
    if os.name == "nt":
        alone = {"creationflags": subprocess.CREATE_NO_WINDOW | subprocess.CREATE_NEW_PROCESS_GROUP}
    else:
        alone = {"start_new_session": True}
    subprocess.Popen([sys.executable, str(root / "start.py"), "--no-open"], cwd=str(root), stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, **alone)
