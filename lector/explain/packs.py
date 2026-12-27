"""What the archlens map sends with "Explain in Lector": packs in one folder, ~/.archlens/outbox.

An open Lector page is told about them at once (stream) and takes the one it starts (take). Taking moves the file to
outbox/sent, so when two Lectors are open, the installed app and this server, only one of them gets it.
"""
from __future__ import annotations

import json
import os
import re
import threading
import time
from pathlib import Path

TICK = .4
PING_EVERY = 1.0  # a closed page is noticed after two of these
MAX_WAITING = 20

_pages = 0
_lock = threading.Lock()


def folder() -> Path:
    return Path(os.environ.get("ARCHLENS_OUTBOX") or Path.home() / ".archlens" / "outbox")


def _file(name: str, sent: bool = False) -> Path:
    safe = re.sub(r"[^A-Za-z0-9_-]", "", str(name))
    if not safe:
        raise ValueError("no such pack")
    return (folder() / "sent" if sent else folder()) / (safe + ".json")


def _read(path: Path) -> dict | None:
    try:
        item = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    if not isinstance(item, dict) or not isinstance(item.get("material"), str) or not item["material"].strip():
        return None
    return {**{key: str(item.get(key) or "") for key in ("title", "focus", "lang", "createdAt", "repo", "provider")}, "material": item["material"], "id": path.stem}


def waiting() -> list[dict]:
    """The packs nobody took yet, newest first, without their material."""
    try:
        files = sorted(folder().glob("*.json"), reverse=True)[:MAX_WAITING]
    except OSError:
        return []
    return [{key: value for key, value in item.items() if key != "material"} for item in map(_read, files) if item]


def _move(name: str, back: bool) -> Path | None:
    source, target = _file(name, sent=back), _file(name, sent=not back)
    try:
        target.parent.mkdir(parents=True, exist_ok=True)
        os.replace(source, target)
    except OSError:
        return None
    return target


def take(name: str) -> dict | None:
    """The whole pack for the first who asks, nothing for the others."""
    target = _move(name, back=False)
    return _read(target) if target else None


def put_back(name: str) -> bool:
    return _move(name, back=True) is not None


def pages() -> int:
    """How many Lector pages listen now."""
    return _pages


def stream(send, sleep=time.sleep) -> None:
    """Send the waiting packs whenever they change, until send() fails because the page went away."""
    global _pages
    with _lock:
        _pages += 1
    try:
        names, ping_at = None, time.monotonic()
        while True:
            try:
                now = sorted(entry.name for entry in os.scandir(folder()) if entry.name.endswith(".json"))
            except OSError:
                now = []
            if now != names:
                names = now
                send("packs", {"packs": waiting()})
            elif time.monotonic() - ping_at >= PING_EVERY:
                ping_at = time.monotonic()
                send("ping", {})
            sleep(TICK)
    finally:
        with _lock:
            _pages -= 1
