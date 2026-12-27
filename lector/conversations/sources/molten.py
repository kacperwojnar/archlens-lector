"""molten: the search index of the newer Cursor and Grok Build, with what it holds of the conversations."""
from __future__ import annotations

import json
import os
import re
import sqlite3
from pathlib import Path

from conversations.reading import isolated, ms_iso, open_db, per_db, sql, tables_of
from conversations.sources import Source
from conversations.turns import ID_RE, TEXT_MAX, blocks_text, clean_user, display_title


def _varint(data: bytes, index: int) -> tuple[int, int]:
    shift = 0
    value = 0
    while index < len(data):
        byte = data[index]
        index += 1
        value |= (byte & 0x7F) << shift
        if byte < 0x80:
            return value, index
        shift += 7
        if shift > 63:
            break
    raise ValueError("bad varint")


def _pb_chunks(data: bytes, field: int) -> list[bytes]:
    found: list[bytes] = []
    index = 0
    try:
        while index < len(data):
            key, index = _varint(data, index)
            number = key >> 3
            wire = key & 7
            if wire == 0:
                _, index = _varint(data, index)
            elif wire == 1:
                index += 8
            elif wire == 5:
                index += 4
            elif wire == 2:
                size, index = _varint(data, index)
                chunk = data[index:index + size]
                index += size
                if number == field:
                    found.append(chunk)
            else:
                break
    except ValueError:
        return found
    return found


def molten_indexes() -> list[Path]:
    override = os.environ.get("LECTOR_MOLTEN_INDEX")
    if override:
        path = Path(override)
        return [path] if path.is_file() else []
    if isolated():
        return []
    found = []
    appdata = os.environ.get("APPDATA")
    roots = []
    if appdata:
        roots.extend([
            Path(appdata) / "Cursor" / "molten",
            Path(appdata) / "Grok Build" / "molten",
        ])
    roots.extend([
        Path.home() / "Library" / "Application Support" / "Cursor" / "molten",
        Path.home() / ".config" / "Cursor" / "molten",
    ])
    for root in roots:
        path = root / "molten-search-index.sqlite"
        if path.is_file():
            found.append(path)
    return found


def _molten_counts(con: sqlite3.Connection) -> dict[str, int]:
    """How many entries each session has, by its id."""
    try:
        if "turns" not in tables_of(con):
            return {}
        counts = {str(key): count for key, count in con.execute("SELECT session, COUNT(*) FROM turns GROUP BY session")}
        columns = {str(row[1]) for row in con.execute("PRAGMA table_info(sessions)")}
        if "id" in columns:
            for session_id, key in con.execute("SELECT session_id, id FROM sessions"):
                if str(key) in counts:
                    counts[str(session_id)] = counts[str(key)]
    except sqlite3.Error:
        return {}
    return counts


def _molten_index(path: Path) -> list[dict]:
    columns = {str(row[1]) for row in sql(path, "sessions", "PRAGMA table_info(sessions)")}
    if not {"session_id", "title"} <= columns:
        return []
    rows = sql(path, "sessions", "SELECT session_id, title, updated_at, workspace, side_chat FROM sessions")
    con = open_db(path)
    try:
        counts = _molten_counts(con) if con is not None else {}
    finally:
        if con is not None:
            con.close()
    items = []
    for session_id, title, updated, workspace, side_chat in rows:
        chat_id = str(session_id or "")
        if not ID_RE.match(chat_id):
            continue
        shown = display_title(title if isinstance(title, str) else "")
        if not shown and not counts.get(chat_id):
            continue
        place = workspace if isinstance(workspace, str) else ""
        items.append({
            "id": chat_id,
            "source": "cursor",
            "project": place.rstrip("/").split("/")[-1] or "Cursor",
            "title": shown,
            "updated": ms_iso(updated),
            "turns": counts.get(chat_id, 0),
            "index": str(path),
        })
    return items


def listed() -> list[dict]:
    items, seen = [], set()
    for item in per_db("molten", molten_indexes(), _molten_index):
        if item["id"] not in seen:
            seen.add(item["id"])
            items.append(item)
    return items


def _molten_blob(index: Path, digest: str) -> bytes:
    if not re.fullmatch(r"[0-9a-fA-F]{64}", digest or ""):
        return b""
    root = index.parent / "cloud-blobs"
    if not root.is_dir():
        return b""
    name = digest.lower()
    try:
        folders = list(root.iterdir())
    except OSError:
        return b""
    for folder in folders:
        path = folder / name[:2] / name
        if path.is_file():
            try:
                return path.read_bytes()
            except OSError:
                return b""
    return b""


def _molten_prompt(index: Path, digest: str) -> str:
    raw = _molten_blob(index, digest)
    if not raw:
        return ""
    for chunk in _pb_chunks(raw, 1):
        try:
            text = chunk.decode("utf-8").strip()
        except UnicodeDecodeError:
            continue
        if text and not re.fullmatch(r"[0-9a-fA-F]{32,64}", text):
            return text
    return ""


def _molten_bodies(con: sqlite3.Connection, session_key: object) -> list[dict]:
    tables = tables_of(con)
    if "messages" not in tables or "bodies_content" not in tables:
        return []
    rows = con.execute(
        "SELECT m.turn, m.idx, b.c0 FROM messages m JOIN bodies_content b ON b.id = m.id "
        "WHERE m.session = ? ORDER BY m.turn, m.idx",
        (session_key,),
    ).fetchall()
    grouped: dict[int, dict] = {}
    for turn, idx, body in rows:
        text = body.decode("utf-8", "replace").strip() if isinstance(body, bytes) else str(body or "").strip()
        if not text:
            continue
        slot = grouped.setdefault(int(turn), {"user": "", "agent": []})
        if int(idx) == 0 and not slot["user"]:
            slot["user"] = text
        else:
            slot["agent"].append(text)
    turns = []
    for turn in sorted(grouped):
        slot = grouped[turn]
        if slot["user"]:
            turns.append({"role": "user", "text": clean_user(slot["user"])[:TEXT_MAX], "tools": []})
        agent = "\n\n".join(slot["agent"]).strip()
        if agent:
            turns.append({"role": "assistant", "text": agent[:TEXT_MAX], "tools": []})
    return turns


def _molten_turns(path: Path, chat_id: str) -> list[dict]:
    con = open_db(path)
    if con is None:
        return []
    turns: list[dict] = []
    rows = []
    try:
        tables = tables_of(con)
        if "turns" not in tables:
            return []
        columns = {str(row[1]) for row in con.execute("PRAGMA table_info(turns)").fetchall()}
        if "session" not in columns:
            return []
        session_key = chat_id
        if "sessions" in tables:
            row = con.execute(
                "SELECT id FROM sessions WHERE session_id = ?",
                (chat_id,),
            ).fetchone()
            if row:
                session_key = row[0]
        found = _molten_bodies(con, session_key)
        if found:
            return found
        order = "turn" if "turn" in columns else "rowid"
        selected = ["user"] if "user" in columns else []
        if "steps" in columns:
            selected.append("steps")
        if not selected:
            return []
        rows = con.execute(
            "SELECT " + ", ".join(selected) + " FROM turns WHERE session = ? ORDER BY " + order,
            (session_key,),
        ).fetchall()
    except sqlite3.Error:
        return []
    finally:
        con.close()
    for row in rows:
        user = row[0] if row else ""
        steps = row[1] if len(row) > 1 else ""
        user_text = user.decode("utf-8", "replace") if isinstance(user, bytes) else str(user or "")
        if re.fullmatch(r"[0-9a-fA-F]{64}", user_text.strip()):
            user_text = _molten_prompt(path, user_text.strip())
        else:
            user_text = _molten_text(user)
        if user_text:
            turns.append({"role": "user", "text": clean_user(user_text)[:TEXT_MAX], "tools": []})
        if isinstance(steps, bytes):
            continue
        step_text, tools = _molten_steps(steps)
        if step_text or tools:
            turns.append({"role": "assistant", "text": step_text[:TEXT_MAX], "tools": tools})
    return [turn for turn in turns if turn.get("text") or turn.get("tools")]


def _molten_text(value: object) -> str:
    if isinstance(value, bytes):
        value = value.decode("utf-8", "replace")
    if isinstance(value, dict):
        for key in ("text", "content", "message"):
            found = _molten_text(value.get(key))
            if found:
                return found
        return ""
    if isinstance(value, list):
        return blocks_text(value)
    if not isinstance(value, str):
        return ""
    text = value.strip()
    if text[:1] in "{[":
        try:
            parsed = json.loads(text)
        except json.JSONDecodeError:
            parsed = None
        if isinstance(parsed, dict):
            for key in ("text", "content", "message"):
                if isinstance(parsed.get(key), str) and parsed[key].strip():
                    return parsed[key].strip()
            return blocks_text(parsed.get("content")) if isinstance(parsed.get("content"), list) else ""
        if isinstance(parsed, list):
            return blocks_text(parsed)
    return text


def _molten_steps(value: object) -> tuple[str, list[str]]:
    if isinstance(value, bytes):
        value = value.decode("utf-8", "replace")
    if isinstance(value, str) and value.strip()[:1] in "{[":
        try:
            parsed = json.loads(value)
        except json.JSONDecodeError:
            parsed = value
    else:
        parsed = value
    parts: list[str] = []
    tools: list[str] = []
    blocks = parsed if isinstance(parsed, list) else [parsed]
    for block in blocks:
        if isinstance(block, str) and block.strip():
            parts.append(block.strip())
            continue
        if not isinstance(block, dict):
            continue
        text = _molten_text(block)
        if text:
            parts.append(text)
        name = block.get("toolName") or block.get("name") or block.get("tool")
        if isinstance(name, str) and name.strip():
            tools.append(name.strip()[:80])
    return "\n".join(parts).strip(), tools


def read(chat_id: str) -> dict | None:
    for item in listed():
        if item["id"] != chat_id:
            continue
        turns = _molten_turns(Path(item["index"]), chat_id)
        return {
            "id": chat_id,
            "source": "cursor",
            "project": item.get("project") or "Cursor",
            "title": item["title"],
            "updated": item.get("updated") or "",
            "turns": turns,
        }
    return None


SOURCE = Source("molten", listed, live=False, read=read)
