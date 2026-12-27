"""What the sources of Cursor share: its databases, and the pieces in which its newer versions keep a conversation."""
from __future__ import annotations

import json
import os
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse
from urllib.request import url2pathname

from conversations import cursor_state
from conversations.reading import as_bytes, other_homes
from conversations.turns import clean_user, filled, json_value, leaf, push_reply, push_user, said_at, step_of, tool_steps


def cursor_dbs() -> list[Path]:
    override = os.environ.get("LECTOR_CURSOR_DB")
    if override:
        return [Path(override)]
    found = []
    roots = []
    appdata = os.environ.get("APPDATA")
    if appdata:
        base = Path(appdata)
        roots.extend([
            base / "Cursor" / "User",
            base / "Grok Build" / "User",
        ])
    roots.extend([
        Path.home() / ".config" / "Cursor" / "User",
        Path.home() / "Library" / "Application Support" / "Cursor" / "User",
        Path.home() / "Library" / "Application Support" / "Grok Build" / "User",
    ])
    for home in other_homes():
        roots.extend([home / "AppData" / "Roaming" / "Cursor" / "User", home / ".config" / "Cursor" / "User"])
    for root in roots:
        found.append(root / "globalStorage" / "state.vscdb")
        workspace = root / "workspaceStorage"
        if not workspace.is_dir():
            continue
        try:
            folders = list(workspace.iterdir())
        except OSError:
            continue
        for folder in folders:
            found.append(folder / "state.vscdb")
    return [path for path in found if path.is_file()]


def _entries_turns(entries: list[dict]) -> list[dict]:
    """Turns from the pieces in which the newer versions of Cursor keep a conversation."""
    turns: list[dict] = []
    for entry in entries:
        at = datetime.fromtimestamp(entry["at"] / 1000, timezone.utc).isoformat() if entry.get("at") else ""
        if entry["role"] == "user":
            text = clean_user(entry["text"])
            if text:
                push_user(turns, text, id=entry.get("id") or "", at=at)
            continue
        tool = entry.get("tool")
        push_reply(turns, entry["text"], [step_of(tool["name"], tool["args"])] if tool else [])
        if at:
            turns[-1]["at"] = at
    return filled(turns)


def _message_turns(messages) -> list[dict]:
    """Turns from messages as they went to the model."""
    turns: list[dict] = []
    for message in messages:
        if message.get("role") not in ("user", "assistant"):
            continue
        text, steps = _host_message_text(message.get("content"))
        steps += tool_steps(message.get("content"))
        if message["role"] == "user":
            at, text = said_at(text), clean_user(text)
            if text:
                push_user(turns, text, at=at)
        elif text.strip() or steps:
            push_reply(turns, text, steps)
    return filled(turns)


def fuller(*tries: list[dict]) -> list[dict]:
    """Of several readings of one conversation the one that holds the most of it; of two that hold as much, the earlier."""
    return max(tries, key=lambda turns: (sum(turn["role"] == "user" for turn in turns), sum(len(turn["text"]) for turn in turns)), default=[])


def state_turns(root: bytes, piece, everything) -> list[dict]:
    """A conversation that is kept in pieces. everything(): all the pieces there are, asked for only when the root does not lead to them."""
    told = _entries_turns(cursor_state.conversation(root, piece)) if root else []
    if told and cursor_state.whole(root, piece):
        return told
    sent = _message_turns(cursor_state.messages(root, piece)) if root else []
    if sent and not told and any(turn["role"] == "assistant" for turn in sent):
        return sent
    pieces = everything()
    known = dict(pieces)
    root = cursor_state.root_among(pieces)
    again = _entries_turns(cursor_state.conversation(root, known.get)) if root else []
    plain = _message_turns(filter(None, (json_value(data) for _, data in pieces if data[:1] == b"{")))
    return fuller(told, again, sent, _entries_turns(cursor_state.loose(data for _, data in pieces)), plain)


def kv_piece(con: sqlite3.Connection):
    """Gets a piece out of a database of the editor or of the agent host."""

    def piece(ref: bytes) -> bytes | None:
        row = con.execute("SELECT value FROM cursorDiskKV WHERE key = ?", ("agentKv:blob:" + ref.hex(),)).fetchone()
        return as_bytes(row[0]) if row and row[0] is not None else None

    return piece


def workspace_name(db: Path) -> str:
    """The project a database of one Cursor workspace belongs to."""
    try:
        data = json.loads((db.parent / "workspace.json").read_text(encoding="utf-8"))
        place = str(data.get("folder") or data.get("workspace") or "")
    except (OSError, ValueError, AttributeError):
        return ""
    return leaf(url2pathname(urlparse(place).path) if place.startswith("file:") else place).removesuffix(".code-workspace")


def _host_message_text(content: object) -> tuple[str, list[dict]]:
    if isinstance(content, str):
        return content, []
    if not isinstance(content, list):
        return "", []
    parts: list[str] = []
    steps: list[dict] = []
    for block in content:
        if not isinstance(block, dict):
            continue
        kind = block.get("type")
        if kind == "text" and isinstance(block.get("text"), str):
            parts.append(block["text"])
        elif kind == "tool-call":
            name = block.get("toolName") or block.get("name")
            if isinstance(name, str) and name.strip():
                steps.append(step_of(name.strip(), block.get("args") or block.get("input")))
    return "\n".join(parts), steps
