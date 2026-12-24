"""Conversations from claude.ai, kept whole on this computer.

claude.ai leaves the titles of all conversations in the browser, but the text only of those opened lately, and drops it again.
What Lector has once read stays here: from the browser, and from the file of Claude's own "Export data" (exports.py). One small
database, ~/.lector/claude-chats.db, that nothing but Lector reads. Deleting it forgets the text.
"""
from __future__ import annotations

import json
import os
import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path

ELSEWHERE = ("LECTOR_CLAUDE_WEB", "LECTOR_CURSOR_DB", "LECTOR_CURSOR_PROJECTS", "LECTOR_CURSOR_CHATS", "LECTOR_CLAUDE_PROJECTS")
_lock = threading.Lock()
_heads: tuple[tuple, dict[str, dict]] = ((), {})
_listed: dict[str, tuple[tuple, dict[str, dict]]] = {}


def place() -> Path | None:
    """Where the text is kept. None while Lector is pointed at other people's files, so nothing of them stays."""
    override = os.environ.get("LECTOR_KEPT")
    if override:
        return Path(override)
    if any(os.environ.get(name) for name in ELSEWHERE):
        return None
    return Path.home() / ".lector" / "claude-chats.db"


def cloud() -> Path | None:
    """Where the sessions of Claude Code in the cloud are written (cloud.py), one folder for each project."""
    path = place()
    return path.parent / "cloud" if path else None


def when(value: object) -> float:
    """Seconds of an ISO time, 0 when there is none."""
    if isinstance(value, (int, float)):
        return float(value) / (1000 if value > 1e11 else 1)
    try:
        read = datetime.fromisoformat(str(value).strip().replace("Z", "+00:00"))
    except ValueError:
        return 0.0
    return (read if read.tzinfo else read.replace(tzinfo=timezone.utc)).timestamp()


def stat_of(path: Path | None) -> tuple:
    try:
        stat = path.stat() if path else None
    except OSError:
        stat = None
    return (stat.st_mtime_ns, stat.st_size) if stat else ()


def stamp() -> tuple:
    """Changes whenever something new was kept."""
    return stat_of(place())


def _open(write: bool = False) -> sqlite3.Connection | None:
    path = place()
    if path is None or not write and not path.is_file():
        return None
    if write and not path.is_file():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.touch(mode=0o600)
    con = sqlite3.connect(path, timeout=10)
    if write:
        con.execute("CREATE TABLE IF NOT EXISTS chats (id TEXT PRIMARY KEY, title TEXT, updated TEXT, count INTEGER, turns TEXT)")
        con.execute("CREATE TABLE IF NOT EXISTS files (name TEXT PRIMARY KEY, key TEXT)")
        con.execute("CREATE TABLE IF NOT EXISTS listed (id TEXT PRIMARY KEY, kind TEXT, head TEXT)")
    return con


def heads() -> dict[str, dict]:
    """Every kept conversation without its text: {id: {"title", "updated", "count"}}."""
    global _heads
    now = stamp()
    if _heads[0] == now:
        return _heads[1]
    found: dict[str, dict] = {}
    try:
        con = _open()
        if con is not None:
            try:
                for chat_id, title, updated, count in con.execute("SELECT id, title, updated, count FROM chats"):
                    found[chat_id] = {"title": title, "updated": updated, "count": count}
            finally:
                con.close()
    except sqlite3.Error:
        return found
    _heads = (now, found)
    return found


def turns(chat_id: str) -> list[dict]:
    if chat_id not in heads():
        return []
    try:
        con = _open()
        if con is None:
            return []
        try:
            row = con.execute("SELECT turns FROM chats WHERE id = ?", (chat_id,)).fetchone()
        finally:
            con.close()
        return json.loads(row[0]) if row else []
    except (sqlite3.Error, ValueError):
        return []


def keep(chats: list[tuple[str, str, str, list[dict]]]) -> int:
    """Keep (id, title, updated, turns) of each. An older or shorter copy never replaces a newer one. Says how many were new or grew."""
    chats = [chat for chat in chats if chat[3]]
    if not chats or place() is None:
        return 0
    changed = 0
    with _lock:
        con = _open(write=True)
        assert con is not None
        try:
            with con:
                for chat_id, title, updated, read in chats:
                    text = json.dumps(read, ensure_ascii=False)
                    old = con.execute("SELECT updated, length(turns), title, turns = ? FROM chats WHERE id = ?", (text, chat_id)).fetchone()
                    if old:
                        now, before = when(updated), when(old[0])
                        if now and before and abs(now - before) > 1:
                            better = now > before
                        else:
                            better = len(text) > old[1]
                        if not better or old[3] and updated == old[0] and (title or old[2]) == old[2]:
                            continue
                    con.execute("INSERT OR REPLACE INTO chats VALUES (?, ?, ?, ?, ?)", (chat_id, title or (old[2] if old else ""), updated, len(read), text))
                    changed += not (old and old[3])
        finally:
            con.close()
    return changed


def file_key(name: str) -> str:
    """How the file of this name looked when it was taken in, "" if it never was."""
    con = _open()
    if con is None:
        return ""
    try:
        row = con.execute("SELECT key FROM files WHERE name = ?", (name,)).fetchone()
    except sqlite3.Error:
        return ""
    finally:
        con.close()
    return row[0] if row else ""


def file_done(name: str, key: str) -> None:
    with _lock:
        con = _open(write=True)
        if con is None:
            return
        try:
            with con:
                con.execute("INSERT OR REPLACE INTO files VALUES (?, ?)", (name, key))
        finally:
            con.close()


def listed(kind: str) -> dict[str, dict]:
    """What the add-on for the browser says there is on Claude's servers, "chat" or "code": {id: what is known without the text}."""
    now = stamp()
    known = _listed.get(kind)
    if known and known[0] == now:
        return known[1]
    found: dict[str, dict] = {}
    try:
        con = _open()
        if con is not None:
            try:
                for chat_id, head in con.execute("SELECT id, head FROM listed WHERE kind = ?", (kind,)):
                    found[chat_id] = json.loads(head)
            finally:
                con.close()
    except (sqlite3.Error, ValueError):  # kept by a Lector that had no such list
        return found
    _listed[kind] = (now, found)
    return found


def list_in(kind: str, heads_of: dict[str, dict]) -> None:
    if not heads_of or place() is None:
        return
    with _lock:
        con = _open(write=True)
        assert con is not None
        try:
            with con:
                con.executemany("INSERT OR REPLACE INTO listed VALUES (?, ?, ?)", [(chat_id, kind, json.dumps(head, ensure_ascii=False)) for chat_id, head in heads_of.items()])
        finally:
            con.close()
        _listed.pop(kind, None)
