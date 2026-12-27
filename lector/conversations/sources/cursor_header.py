"""header: the lists in which Cursor names its conversations. Titles, no text."""
from __future__ import annotations

from pathlib import Path

from conversations.reading import ms_iso, per_db, sql
from conversations.sources import Source
from conversations.sources.cursor_common import cursor_dbs, workspace_name
from conversations.turns import ID_RE, display_title, json_value


def _header_item(chat_id: str, data: dict, project: str) -> dict | None:
    """One conversation as a list of Cursor names it. Without a name and without a text there is nothing to show."""
    title = display_title(data.get("name") if isinstance(data.get("name"), str) else "")
    if not ID_RE.match(chat_id) or chat_id.startswith("task-") or not title:
        return None
    return {
        "id": chat_id,
        "source": "cursor",
        "project": project or "Cursor",
        "title": title,
        "updated": ms_iso(data.get("lastUpdatedAt") or data.get("createdAt")),
        "turns": 0,
        **({"archived": True} if data.get("isArchived") is True else {}),
    }


def _header_db(db: Path) -> list[dict]:
    project = workspace_name(db)
    found: list[dict | None] = []
    columns = {str(row[1]) for row in sql(db, "composerHeaders", "PRAGMA table_info(composerHeaders)")}
    if {"composerId", "value"} <= columns:
        for chat_id, value in sql(db, "composerHeaders", "SELECT composerId, value FROM composerHeaders"):
            found.append(_header_item(str(chat_id), json_value(value) or {}, project))
    for (value,) in sql(db, "ItemTable", "SELECT value FROM ItemTable WHERE key IN ('composer.composerData', 'composer.composerHeaders')"):
        for entry in (json_value(value) or {}).get("allComposers") or []:
            if isinstance(entry, dict):
                found.append(_header_item(str(entry.get("composerId") or ""), entry, project))
    return [item for item in found if item]


def listed() -> list[dict]:
    return per_db("header", cursor_dbs(), _header_db)


SOURCE = Source("header", listed, live=False)
