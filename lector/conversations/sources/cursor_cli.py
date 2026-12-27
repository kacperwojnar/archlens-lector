"""cli: the sessions of the Cursor agent in a terminal, in ~/.cursor/chats."""
from __future__ import annotations

import hashlib
import json
import os
import re
from pathlib import Path

from conversations.reading import as_bytes, connect, ms_iso, mtime, other_homes, own, remember, tables_of, with_journal
from conversations.sources import Source
from conversations.sources.cursor_common import state_turns
from conversations.turns import ID_RE, display_title, json_value, leaf, title_of


def cursor_cli_root() -> Path:
    override = os.environ.get("LECTOR_CURSOR_CHATS")
    if override:
        return Path(override)
    config = os.environ.get("CURSOR_CONFIG_DIR")
    return Path(config) / "chats" if config else Path.home() / ".cursor" / "chats"


def _cli_sessions() -> list[tuple[str, str, Path]]:
    found = []
    buckets: list[Path] = []
    for root in [cursor_cli_root(), *(home / ".cursor" / "chats" for home in other_homes())]:
        try:
            buckets.extend(root.iterdir() if root.is_dir() else [])
        except OSError:
            continue
    for bucket in buckets:
        if not bucket.is_dir():
            continue
        try:
            sessions = list(bucket.iterdir())
        except OSError:
            continue
        for session in sessions:
            if session.is_dir() and ID_RE.match(session.name) and (session / "store.db").is_file():
                found.append((bucket.name, session.name, session))
    return found


def _cli_meta(session: Path) -> dict:
    path = session / "meta.json"
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}
    return data if isinstance(data, dict) else {}


def _cli_turns(session: Path) -> list[dict]:
    """A session of the agent. Its root is named in the table meta, as JSON that is written in hex."""
    con = connect(session / "store.db")
    try:
        if "blobs" not in tables_of(con):
            return []
        root_id = ""
        if "meta" in tables_of(con):
            for (value,) in con.execute("SELECT value FROM meta ORDER BY key = '0' DESC"):
                raw = as_bytes(value)
                try:
                    meta = json_value(bytes.fromhex(raw.decode("ascii"))) if raw[:1] != b"{" else json_value(raw)
                except ValueError:
                    continue
                root_id = root_id or str((meta or {}).get("latestRootBlobId") or "")

        def piece(ref: bytes) -> bytes | None:
            row = con.execute("SELECT data FROM blobs WHERE id = ?", (ref.hex(),)).fetchone()
            return as_bytes(row[0]) if row and row[0] is not None else None

        def everything() -> list[tuple[bytes, bytes]]:
            return [(hashlib.sha256(data).digest(), data) for (raw,) in con.execute("SELECT data FROM blobs ORDER BY rowid") if (data := as_bytes(raw))]

        root = piece(bytes.fromhex(root_id)) if re.fullmatch(r"(?:[0-9a-fA-F]{2})+", root_id) else b""
        return state_turns(root or b"", piece, everything)
    finally:
        con.close()


def listed() -> list[dict]:
    items = []
    for project, chat_id, session in _cli_sessions():
        meta = _cli_meta(session)
        if isinstance(meta.get("cwd"), str) and own(meta["cwd"]):
            continue
        turns = remember("cli|" + str(session), with_journal(session / "store.db"), lambda: _cli_turns(session), default=[])
        title = display_title(meta.get("title") if isinstance(meta.get("title"), str) else "") or title_of(turns, "")
        if not title and not turns:
            continue
        cwd = meta.get("cwd") if isinstance(meta.get("cwd"), str) else ""
        items.append({
            "id": chat_id,
            "source": "cursor",
            "project": leaf(cwd) or project,
            "title": title,
            "updated": ms_iso(meta.get("updatedAtMs") or meta.get("createdAtMs")) or mtime(session),
            "turns": len(turns),
        })
    return items


def read(chat_id: str) -> dict | None:
    best = None
    for project, found_id, session in _cli_sessions():
        if found_id != chat_id:
            continue
        turns = _cli_turns(session)
        meta = _cli_meta(session)
        cwd = meta.get("cwd") if isinstance(meta.get("cwd"), str) else ""
        if best and not turns:
            continue
        best = {
            "id": chat_id,
            "source": "cursor",
            "project": leaf(cwd) or project,
            "title": display_title(meta.get("title") if isinstance(meta.get("title"), str) else "") or title_of(turns, ""),
            "updated": ms_iso(meta.get("updatedAtMs") or meta.get("createdAtMs")) or mtime(session),
            "turns": turns,
        }
        if turns:
            break
    return best


def place(chat_id: str) -> tuple[list[str], str] | None:
    for _, found_id, session in _cli_sessions():
        if found_id == chat_id:
            meta = _cli_meta(session)
            return [meta["cwd"]] if isinstance(meta.get("cwd"), str) else [], ms_iso(meta.get("createdAtMs"))
    return None


def files(chat_id: str) -> list[Path]:
    return [path for _, found_id, session in _cli_sessions() if found_id == chat_id for path in (*with_journal(session / "store.db"), session / "meta.json")]


SOURCE = Source("cli", listed, live=True, read=read, place=place, files=files)
