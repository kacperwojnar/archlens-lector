"""grok: the sessions of Grok in a terminal."""
from __future__ import annotations

import json
import os
from pathlib import Path

from conversations.reading import isolated, mtime, read_lines, remember
from conversations.sources import Source
from conversations.turns import ID_RE, TEXT_MAX, blocks_text, clean_user, display_title, leaf, title_of, tool_names


def grok_cli_root() -> Path | None:
    override = os.environ.get("LECTOR_GROK_CLI")
    if override:
        return Path(override)
    if os.environ.get("LECTOR_GROK_SESSIONS") or isolated():
        return None
    home = Path(os.environ.get("GROK_HOME") or (Path.home() / ".grok"))
    return home / "sessions"


def _cli_history_turns(path: Path) -> list[dict]:
    turns = []
    for row in read_lines(path):
        if not isinstance(row, dict):
            continue
        role = row.get("role") or row.get("type")
        if role not in ("user", "assistant"):
            continue
        content = row.get("content")
        if content is None:
            content = row.get("text") or row.get("message")
        text = content if isinstance(content, str) else blocks_text(content) if isinstance(content, list) else ""
        tools = tool_names(content) if isinstance(content, list) else []
        if role == "user":
            text = clean_user(text)
            if text:
                turns.append({"role": "user", "text": text[:TEXT_MAX], "tools": []})
        elif text.strip() or tools:
            turns.append({"role": "assistant", "text": text.strip()[:TEXT_MAX], "tools": tools})
    return turns


def _grok_cli_sessions() -> list[tuple[Path, str, dict]]:
    root = grok_cli_root()
    found = []
    if root is None or not root.is_dir():
        return found
    try:
        buckets = list(root.iterdir())
    except OSError:
        return found
    for bucket in buckets:
        if not bucket.is_dir():
            continue
        try:
            sessions = list(bucket.iterdir())
        except OSError:
            continue
        for session in sessions:
            if not session.is_dir() or not ID_RE.match(session.name):
                continue
            summary = session / "summary.json"
            history = session / "chat_history.jsonl"
            if not summary.is_file() and not history.is_file():
                continue
            meta = {}
            if summary.is_file():
                try:
                    loaded = json.loads(summary.read_text(encoding="utf-8"))
                except (OSError, json.JSONDecodeError):
                    loaded = {}
                if isinstance(loaded, dict):
                    meta = loaded
            found.append((session, session.name, meta))
    return found


def _grok_cli_title(meta: dict, turns: list[dict]) -> str:
    for key in ("generated_title", "session_summary", "title", "name"):
        value = meta.get(key)
        if isinstance(value, str):
            title = display_title(value)
            if title:
                return title
    info = meta.get("info") if isinstance(meta.get("info"), dict) else {}
    for key in ("title", "name"):
        value = info.get(key)
        if isinstance(value, str):
            title = display_title(value)
            if title:
                return title
    return title_of(turns, "")


def listed() -> list[dict]:
    items = []
    for session, session_id, meta in _grok_cli_sessions():
        history = session / "chat_history.jsonl"
        turns = remember(f"grok|{history}", [history], lambda: _cli_history_turns(history), default=[])
        title = _grok_cli_title(meta, turns)
        if not title and not turns:
            continue
        info = meta.get("info") if isinstance(meta.get("info"), dict) else {}
        cwd = meta.get("cwd") if isinstance(meta.get("cwd"), str) else info.get("cwd") if isinstance(info.get("cwd"), str) else ""
        items.append({
            "id": session_id,
            "source": "cursor",
            "project": leaf(cwd) or "Cursor",
            "title": title,
            "updated": mtime(session),
            "turns": len(turns),
        })
    return items


def read(chat_id: str) -> dict | None:
    for session, session_id, meta in _grok_cli_sessions():
        if session_id != chat_id:
            continue
        turns = _cli_history_turns(session / "chat_history.jsonl")
        info = meta.get("info") if isinstance(meta.get("info"), dict) else {}
        cwd = meta.get("cwd") if isinstance(meta.get("cwd"), str) else info.get("cwd") if isinstance(info.get("cwd"), str) else ""
        return {
            "id": chat_id,
            "source": "cursor",
            "project": leaf(cwd) or "Cursor",
            "title": _grok_cli_title(meta, turns),
            "updated": mtime(session),
            "turns": turns,
        }
    return None


def place(chat_id: str) -> tuple[list[str], str] | None:
    for _, found_id, meta in _grok_cli_sessions():
        if found_id == chat_id:
            info = meta.get("info") if isinstance(meta.get("info"), dict) else {}
            return [path for path in (meta.get("cwd"), info.get("cwd")) if isinstance(path, str)], ""
    return None


def files(chat_id: str) -> list[Path]:
    return [session / "chat_history.jsonl" for session, found_id, _ in _grok_cli_sessions() if found_id == chat_id]


SOURCE = Source("grok", listed, live=True, read=read, place=place, files=files)
