"""ide: the composer of the Cursor editor, in the databases state.vscdb."""
from __future__ import annotations

import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse
from urllib.request import url2pathname

from conversations import cursor_state, kept
from conversations.reading import age_of, ms_iso, note, open_db, per_db, sql, with_journal
from conversations.sources import Source
from conversations.sources.cursor_common import cursor_dbs, fuller, kv_piece, state_turns, workspace_name
from conversations.turns import ID_RE, clean_user, display_title, filled, json_value, push_reply, push_user, step_of, title_of


def _composer(con: sqlite3.Connection, chat_id: str) -> dict | None:
    try:
        row = con.execute("SELECT value FROM cursorDiskKV WHERE key = ?", ("composerData:" + chat_id,)).fetchone()
    except sqlite3.Error:
        return None
    return json_value(row[0]) if row else None


def _bubble_text(bubble: dict) -> str:
    text = bubble.get("text")
    if isinstance(text, str) and text.strip():
        return text.strip()
    rich = bubble.get("richText")
    if isinstance(rich, str) and rich.strip() and not rich.strip().startswith("{"):
        return rich.strip()
    return ""


def _bubble_at(bubble: dict) -> str:
    """When it was said. Newer versions of Cursor write that down, in one of several places."""
    timing = bubble.get("timingInfo") if isinstance(bubble.get("timingInfo"), dict) else {}
    for value in (bubble.get("createdAt"), timing.get("clientEndTime"), timing.get("clientRpcSendTime"), timing.get("clientStartTime")):
        at = kept.when(value) if value and isinstance(value, (int, float, str)) else 0.0
        if at > 1_500_000_000:  # some versions keep there how long it took
            return datetime.fromtimestamp(at, timezone.utc).isoformat()
    return ""


def _bubble_steps(bubble: dict) -> list[dict]:
    tool = bubble.get("toolFormerData")
    if isinstance(tool, dict):
        name = tool.get("name") or tool.get("tool")
        if isinstance(name, str) and name.strip():
            return [step_of(name.strip(), tool.get("rawArgs") or tool.get("params"))]
    return []


def _turns_from_composer(con: sqlite3.Connection, chat_id: str, data: dict) -> list[dict]:
    headers = data.get("fullConversationHeadersOnly")
    legacy = data.get("conversationMap") if isinstance(data.get("conversationMap"), dict) else {}
    bubbles: list[dict] = []
    found: list[bool] = []
    if isinstance(headers, list) and headers:
        for header in headers:
            if not isinstance(header, dict):
                continue
            bubble_id = str(header.get("bubbleId") or "")
            bubble = None
            if bubble_id:
                try:
                    row = con.execute(
                        "SELECT value FROM cursorDiskKV WHERE key = ?",
                        (f"bubbleId:{chat_id}:{bubble_id}",),
                    ).fetchone()
                except sqlite3.Error:
                    row = None
                if row:
                    bubble = json_value(row[0])
            if bubble is None and bubble_id and isinstance(legacy.get(bubble_id), dict):
                bubble = legacy[bubble_id]
            found.append(bubble is not None)
            if bubble is None:
                bubble = {"type": header.get("type"), "text": ""}
            else:
                bubble = dict(bubble)
                bubble.setdefault("type", header.get("type"))
            if bubble_id:
                bubble["bubbleId"] = bubble_id
            bubbles.append(bubble)
    elif legacy:
        bubbles = [item for item in legacy.values() if isinstance(item, dict)]
    turns: list[dict] = []
    for bubble in bubbles:
        kind = bubble.get("type")
        role = "user" if kind == 1 else "assistant" if kind == 2 else ""
        if not role:
            continue
        bubble_id, at = str(bubble.get("bubbleId") or ""), _bubble_at(bubble)
        if role == "user":
            text = clean_user(_bubble_text(bubble))
            if text:
                push_user(turns, text, id=bubble_id, at=at)
            continue
        push_reply(turns, _bubble_text(bubble), _bubble_steps(bubble), id=bubble_id)
        if at:
            turns[-1]["at"] = at
    turns = filled(turns)
    root = cursor_state.packed(data.get("conversationState"))
    if root and (not any(turn["role"] == "assistant" and turn["text"] for turn in turns) or not all(found)):
        try:  # the messages are not where they used to be, but the pieces are
            return fuller(turns, state_turns(root, kv_piece(con), lambda: []))
        except sqlite3.Error:
            pass
    return turns


_composer_memo: dict[tuple[str, str], tuple[int, dict | None]] = {}  # a conversation that did not change is not parsed again


def _ide_item(db: Path, chat_id: str, data: dict) -> dict | None:
    headers = data.get("fullConversationHeadersOnly")
    legacy = data.get("conversationMap")
    count = len(headers) if isinstance(headers, list) else 0
    count = count or (len(legacy) if isinstance(legacy, dict) else 0)
    title = display_title(data.get("name") if isinstance(data.get("name"), str) else "")
    if not count and len(str(data.get("conversationState") or "")) > 40 or not title and count:
        con = open_db(db)
        if con is not None:
            try:
                turns = _turns_from_composer(con, chat_id, data)
            finally:
                con.close()
            title, count = title or title_of(turns, ""), len(turns)
    if not title and not count:
        return None  # a "new chat" nobody wrote in
    item = {
        "id": chat_id,
        "source": "cursor",
        "project": workspace_name(db) or "Cursor",
        "title": title,
        "updated": ms_iso(data.get("lastUpdatedAt") or data.get("createdAt")),
        "turns": count,
        "kind": "ide",
        "db": str(db),
    }
    if data.get("isArchived") is True:
        item["archived"] = True
    return item


def _ide_db(db: Path) -> list[dict]:
    # a range of keys uses the index; LIKE would walk through every message of a database of many gigabytes
    rows = sql(db, "cursorDiskKV", "SELECT key, value FROM cursorDiskKV WHERE key >= 'composerData:' AND key < 'composerData;'")
    items = []
    for key, value in rows:
        chat_id = str(key).split(":", 1)[-1]
        if not ID_RE.match(chat_id) or chat_id.startswith("task-"):
            continue
        mark = hash(value)
        known = _composer_memo.get((str(db), chat_id))
        if known and known[0] == mark:
            item = known[1]
        else:
            data = json_value(value)
            try:
                item = _ide_item(db, chat_id, data) if data else None
            except Exception as exc:
                note(f"ide|{db}#{chat_id}", exc)
                continue
            _composer_memo[(str(db), chat_id)] = (mark, item)
        if item:
            items.append(item)
    return items


def listed() -> list[dict]:
    return per_db("ide", cursor_dbs(), _ide_db)


def read(chat_id: str) -> dict | None:
    best = None
    for db in cursor_dbs():
        con = open_db(db)
        if con is None:
            continue
        try:
            data = _composer(con, chat_id)
            if not data:
                continue
            turns = _turns_from_composer(con, chat_id, data)
        finally:
            con.close()
        name = data.get("name") if isinstance(data.get("name"), str) else ""
        updated = ms_iso(data.get("lastUpdatedAt") or data.get("createdAt"))
        if best and not turns:
            continue
        best = {
            "id": chat_id,
            "source": "cursor",
            "project": workspace_name(db) or "Cursor",
            "title": display_title(name) or title_of(turns, ""),
            "updated": updated,
            "turns": turns,
            "state": "working" if data.get("status") == "generating" and age_of(updated) < 900 else "done",
        }
        if turns:
            break
    return best


def _uris(data: object, found: list[str], deep: int = 0) -> list[str]:
    """Paths of files and folders that Cursor keeps with a conversation, wherever in it they are."""
    if len(found) > 60 or deep > 7:
        return found
    if isinstance(data, dict):
        for key, value in data.items():
            if key.startswith("file://"):
                found.append(key)
            if key == "fsPath" and isinstance(value, str):
                found.append(value)
            elif isinstance(value, (dict, list)):
                _uris(value, found, deep + 1)
            elif isinstance(value, str) and value.startswith("file://"):
                found.append(value)
    elif isinstance(data, list):
        for value in data[:200]:
            if isinstance(value, str) and value.startswith("file://"):
                found.append(value)
            else:
                _uris(value, found, deep + 1)
    return found


def _disk_path(text: str) -> str:
    return url2pathname(urlparse(text).path) if text.startswith("file://") else text


def place(chat_id: str) -> tuple[list[str], str] | None:
    for db in cursor_dbs():
        con = open_db(db)
        if con is None:
            continue
        try:
            data = _composer(con, chat_id)
        finally:
            con.close()
        if data:
            return [_disk_path(text) for text in _uris(data, [])], ms_iso(data.get("createdAt"))
    return None


def files(chat_id: str) -> list[Path]:
    paths: list[Path] = []
    for db in cursor_dbs():
        con = open_db(db)
        if con is None:
            continue
        try:
            if _composer(con, chat_id):
                paths += with_journal(db)
        finally:
            con.close()
    return paths


SOURCE = Source("ide", listed, live=True, read=read, place=place, files=files)
