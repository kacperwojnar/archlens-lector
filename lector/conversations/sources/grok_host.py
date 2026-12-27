"""host: the sessions of the agent host of Cursor and Grok."""
from __future__ import annotations

import hashlib
import json
import os
import re
import sqlite3
from pathlib import Path

from conversations.reading import as_bytes, isolated, ms_iso, mtime, open_db, remember, tables_of, with_journal
from conversations.sources import Source
from conversations.sources.cursor_common import kv_piece, state_turns
from conversations.turns import ID_RE, display_title, json_value, leaf, title_of


def grok_session_roots() -> list[Path]:
    override = os.environ.get("LECTOR_GROK_SESSIONS")
    if override:
        return [Path(override)]
    if isolated():
        return []
    home = Path(os.environ.get("GROK_HOME") or (Path.home() / ".grok"))
    return [
        home / "agent-host-daemon" / "sessions",
        home / "agent-host" / "sessions",
        Path.home() / ".cursor" / "agent-host-daemon" / "sessions",
        Path.home() / ".cursor" / "agent-host" / "sessions",
    ]


def _host_children(root: Path) -> set[str]:
    db = root.parent / "data.sqlite"
    if not db.is_file():
        return set()
    con = open_db(db)
    if con is None:
        return set()
    found: set[str] = set()
    try:
        if "ItemTable" not in tables_of(con):
            return set()
        rows = con.execute(
            "SELECT key, value FROM ItemTable WHERE key LIKE 'agentHostDaemon:subagentChild:%'"
        ).fetchall()
    except sqlite3.Error:
        return set()
    finally:
        con.close()
    for key, value in rows:
        child = ""
        text = as_bytes(value).decode("utf-8", "replace").strip()
        if text.startswith('"'):
            try:
                parsed = json.loads(text)
            except json.JSONDecodeError:
                parsed = ""
            if isinstance(parsed, str):
                child = parsed
        elif ID_RE.match(text):
            child = text
        if not child:
            rest = str(key).split(":", 2)[-1]
            child = rest.split(":", 1)[0]
        if ID_RE.match(child):
            found.add(child)
    return found


def _host_meta(session: Path) -> dict:
    path = session / "meta.json"
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}
    return data if isinstance(data, dict) else {}


def _host_turns(session: Path) -> list[dict]:
    db = session / "session.sqlite"
    con = open_db(db)
    if con is None:
        return []
    try:
        tables = tables_of(con)
        if "cursorDiskKV" not in tables:
            return []
        root_id = ""
        if "ItemTable" in tables:
            row = con.execute(
                "SELECT value FROM ItemTable WHERE key = ?",
                ("agentHost:sessionManifest",),
            ).fetchone()
            manifest = json_value(row[0]) if row else None
            if manifest and isinstance(manifest.get("latestRootBlobIdHex"), str):
                root_id = manifest["latestRootBlobIdHex"]
        if not root_id:
            meta = _host_meta(session)
            if isinstance(meta.get("latestRootBlobIdHex"), str):
                root_id = meta["latestRootBlobIdHex"]
        piece = kv_piece(con)
        root = piece(bytes.fromhex(root_id)) if re.fullmatch(r"[0-9a-fA-F]{64}", root_id or "") else b""
        if root and hashlib.sha256(root).hexdigest() != root_id.lower():
            root = b""

        def everything() -> list[tuple[bytes, bytes]]:
            rows = con.execute("SELECT value FROM cursorDiskKV WHERE key >= 'agentKv:blob:' AND key < 'agentKv:blob;' ORDER BY rowid")
            return [(hashlib.sha256(data).digest(), data) for (raw,) in rows if (data := as_bytes(raw))]

        return state_turns(root or b"", piece, everything)
    except sqlite3.Error:
        return []
    finally:
        con.close()


def _host_sessions() -> list[tuple[Path, str, dict]]:
    found: list[tuple[Path, str, dict]] = []
    seen: set[str] = set()
    for root in grok_session_roots():
        if not root.is_dir():
            continue
        children = _host_children(root)
        try:
            entries = list(root.iterdir())
        except OSError:
            continue
        for session in entries:
            if not session.is_dir() or not ID_RE.match(session.name) or session.name in children:
                continue
            if session.name in seen:
                continue
            if not (session / "session.sqlite").is_file() and not (session / "meta.json").is_file():
                continue
            meta = _host_meta(session)
            session_id = str(meta.get("sessionId") or session.name)
            if session_id != session.name or not ID_RE.match(session_id):
                continue
            seen.add(session_id)
            found.append((session, session_id, meta))
    return found


def listed() -> list[dict]:
    items = []
    for session, session_id, meta in _host_sessions():
        turns = remember(f"host|{session}", [*with_journal(session / "session.sqlite"), session / "meta.json"], lambda: _host_turns(session), default=[])
        title = display_title(meta.get("title") if isinstance(meta.get("title"), str) else "") or title_of(turns, "")
        if not title and not turns:
            continue
        paths = meta.get("workspacePaths") if isinstance(meta.get("workspacePaths"), list) else []
        cwd = next((item for item in paths if isinstance(item, str) and item.strip()), "")
        items.append({
            "id": session_id,
            "source": "cursor",
            "project": leaf(cwd) or "Cursor",
            "title": title,
            "updated": ms_iso(meta.get("updatedAtMs") or meta.get("createdAtMs")) or mtime(session),
            "turns": len(turns) if turns else 0,
            **({"archived": True} if meta.get("isArchived") is True else {}),
        })
    return items


def read(chat_id: str) -> dict | None:
    for session, session_id, meta in _host_sessions():
        if session_id != chat_id:
            continue
        turns = _host_turns(session)
        title = display_title(meta.get("title") if isinstance(meta.get("title"), str) else "") or title_of(turns, "")
        paths = meta.get("workspacePaths") if isinstance(meta.get("workspacePaths"), list) else []
        cwd = next((item for item in paths if isinstance(item, str) and item.strip()), "")
        return {
            "id": chat_id,
            "source": "cursor",
            "project": leaf(cwd) or "Cursor",
            "title": title,
            "updated": ms_iso(meta.get("updatedAtMs") or meta.get("createdAtMs")) or mtime(session),
            "turns": turns,
        }
    return None


def place(chat_id: str) -> tuple[list[str], str] | None:
    for _, found_id, meta in _host_sessions():
        if found_id == chat_id:
            paths = meta.get("workspacePaths") if isinstance(meta.get("workspacePaths"), list) else []
            return [path for path in paths if isinstance(path, str)], ms_iso(meta.get("createdAtMs"))
    return None


def files(chat_id: str) -> list[Path]:
    return [path for session, found_id, _ in _host_sessions() if found_id == chat_id for path in (*with_journal(session / "session.sqlite"), session / "meta.json")]


SOURCE = Source("host", listed, live=True, read=read, place=place, files=files)
