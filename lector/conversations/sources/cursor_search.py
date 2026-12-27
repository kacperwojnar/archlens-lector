"""search: the index of Cursor's own search. It knows a title, and of some conversations the words."""
from __future__ import annotations

import os
import sqlite3
from pathlib import Path

from conversations.reading import isolated, ms_iso, open_db, per_db, sql, tables_of
from conversations.sources import Source, cursor_cloud, cursor_header
from conversations.sources.cursor_common import cursor_dbs
from conversations.turns import ID_RE, TEXT_MAX, display_title


def _search_db(db: Path) -> Path:
    return db.parent / "conversation-search.db"


def _search_index(path: Path) -> list[dict]:
    rows = sql(path, "conversations", "SELECT id, title, source, updated_at, is_archived FROM conversations")
    told: dict[str, str] = {}
    if sql(path, "conversation_fts", "SELECT 1"):
        told = dict(sql(path, "conversations",
                         "SELECT c.id, substr(f.body, 1, 200) FROM conversations c JOIN conversation_fts f ON f.rowid = c.fts_rowid WHERE length(f.body) > 0"))
    items = []
    for chat_id, title, source, updated, archived in rows:
        chat_id = str(chat_id or "")
        if not ID_RE.match(chat_id):
            continue
        shown = display_title(title if isinstance(title, str) else "") or display_title(str(told.get(chat_id) or ""))
        if not shown:
            continue
        items.append({
            "id": chat_id,
            "source": "cursor",
            "project": "Cursor",
            "title": shown,
            "updated": ms_iso(updated),
            "turns": 1 if chat_id in told else 0,
            "kind": "cloud" if source == "cloud-cache" else "search",
            **({"archived": True} if archived else {}),
        })
    return items


def listed() -> list[dict]:
    paths = []
    override = os.environ.get("LECTOR_CURSOR_SEARCH")
    if override:
        paths.append(Path(override))
    elif not isolated():
        paths.extend(_search_db(db) for db in cursor_dbs())
    elif os.environ.get("LECTOR_CURSOR_DB"):
        paths.append(_search_db(Path(os.environ["LECTOR_CURSOR_DB"])))
    items, seen = [], set()
    for item in per_db("search", list(dict.fromkeys(paths)), _search_index):
        if item["id"] not in seen:
            seen.add(item["id"])
            items.append(item)
    return items


def _search_body(chat_id: str) -> str:
    paths = []
    override = os.environ.get("LECTOR_CURSOR_SEARCH")
    if override:
        paths.append(Path(override))
    else:
        for db in cursor_dbs():
            paths.append(_search_db(db))
    for path in paths:
        if not path.is_file():
            continue
        con = open_db(path)
        if con is None:
            continue
        try:
            if "conversations" not in tables_of(con) or "conversation_fts" not in tables_of(con):
                continue
            row = con.execute(
                "SELECT fts_rowid FROM conversations WHERE id = ?",
                (chat_id,),
            ).fetchone()
            if not row:
                continue
            body = con.execute(
                "SELECT body FROM conversation_fts WHERE rowid = ?",
                (row[0],),
            ).fetchone()
        except sqlite3.Error:
            continue
        finally:
            con.close()
        if body and isinstance(body[0], str) and body[0].strip():
            return body[0].strip()
        if body and isinstance(body[0], bytes):
            text = body[0].decode("utf-8", "replace").strip()
            if text:
                return text
    return ""


def read(chat_id: str) -> dict | None:
    for item in listed() + cursor_cloud.listed() + cursor_header.listed():
        if item["id"] != chat_id:
            continue
        body = _search_body(chat_id)
        turns = []
        if body:
            turns.append({"role": "assistant", "text": body[:TEXT_MAX], "tools": []})
        return {
            "id": chat_id,
            "source": "cursor",
            "project": item.get("project") or "Cursor",
            "title": item["title"],
            "updated": item.get("updated") or "",
            "turns": turns,
        }
    return None


SOURCE = Source("search", listed, live=False, read=read)
