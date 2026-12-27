"""panel: the chat panel of Cursor before it had the composer."""
from __future__ import annotations

from pathlib import Path

from conversations.reading import ms_iso, mtime, per_db, sql
from conversations.sources import Source
from conversations.sources.cursor_common import cursor_dbs, workspace_name
from conversations.turns import ID_RE, clean_user, display_title, filled, json_value, push_reply, push_user, title_of


# The chat panel of Cursor before the composer kept its conversations in one entry of each workspace.
PANEL_KEY = "workbench.panel.aichat.view.aichat.chatdata"


def _panel_turns(tab: dict) -> list[dict]:
    turns: list[dict] = []
    for bubble in tab.get("bubbles") or []:
        if not isinstance(bubble, dict):
            continue
        text = next((bubble[key] for key in ("text", "rawText") if isinstance(bubble.get(key), str) and bubble[key].strip()), "")
        if bubble.get("type") == "user":
            if clean_user(text):
                push_user(turns, clean_user(text))
        elif bubble.get("type") == "ai" and text:
            push_reply(turns, text, [])
    return filled(turns)


def _panel_tabs(db: Path) -> list[dict]:
    items = []
    for (value,) in sql(db, "ItemTable", "SELECT value FROM ItemTable WHERE key = ?", (PANEL_KEY,)):
        data = json_value(value) or {}
        for tab in data.get("tabs") or []:
            chat_id = str(tab.get("tabId") or "") if isinstance(tab, dict) else ""
            if not ID_RE.match(chat_id):
                continue
            turns = _panel_turns(tab)
            if not turns:
                continue
            items.append({
                "id": chat_id,
                "source": "cursor",
                "project": workspace_name(db) or "Cursor",
                "title": display_title(tab.get("chatTitle") if isinstance(tab.get("chatTitle"), str) else "") or title_of(turns, ""),
                "updated": ms_iso(tab.get("lastSendTime")) or mtime(db),
                "turns": len(turns),
                "db": str(db),
            })
    return items


def listed() -> list[dict]:
    return per_db("panel", cursor_dbs(), _panel_tabs)


def read(chat_id: str) -> dict | None:
    for item in listed():
        if item["id"] != chat_id:
            continue
        for (value,) in sql(Path(item["db"]), "ItemTable", "SELECT value FROM ItemTable WHERE key = ?", (PANEL_KEY,)):
            for tab in (json_value(value) or {}).get("tabs") or []:
                if isinstance(tab, dict) and str(tab.get("tabId") or "") == chat_id:
                    return {**{key: item[key] for key in ("id", "source", "project", "title", "updated")}, "turns": _panel_turns(tab)}
    return None


SOURCE = Source("panel", listed, live=False, read=read)
