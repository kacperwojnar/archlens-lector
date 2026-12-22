"""Read local Cursor and Claude Code chats for the Lector page.

The page shows prompts and agent replies. Tool calls stay folded away.
Transcripts are read from the usual folders on this machine and are not copied.
"""
from __future__ import annotations

import json
import os
import re
from datetime import datetime, timezone
from pathlib import Path

ID_RE = re.compile(r"^[A-Za-z0-9._-]{1,120}$")
MAX_FILE = 8_000_000
MAX_CHATS = 80
MAX_TURNS = 400
TAG_RE = re.compile(
    r"</?(?:timestamp|user_query|user_info|image_files|attached_files|uploaded_documents|system_notification|system_reminder)>"
)
QUERY_RE = re.compile(r"<user_query>\s*([\s\S]*?)\s*</user_query>")
SKIP_USER = re.compile(
    r"<(?:system_notification|system_reminder|task-notification)\b",
    re.I,
)


def cursor_root() -> Path:
    override = os.environ.get("LECTOR_CURSOR_PROJECTS")
    if override:
        return Path(override)
    data = os.environ.get("CURSOR_DATA_DIR")
    if data:
        return Path(data) / "projects"
    return Path.home() / ".cursor" / "projects"


def claude_root() -> Path:
    override = os.environ.get("LECTOR_CLAUDE_PROJECTS")
    if override:
        return Path(override)
    config = os.environ.get("CLAUDE_CONFIG_DIR")
    base = Path(config) if config else Path.home() / ".claude"
    return base / "projects"


def _mtime(path: Path) -> str:
    try:
        stamp = datetime.fromtimestamp(path.stat().st_mtime, timezone.utc)
    except OSError:
        return ""
    return stamp.isoformat()


def _read_lines(path: Path) -> list[dict]:
    try:
        size = path.stat().st_size
    except OSError:
        return []
    if size <= 0 or size > MAX_FILE:
        return []
    rows: list[dict] = []
    try:
        with path.open(encoding="utf-8", errors="replace") as fh:
            for line in fh:
                line = line.strip()
                if not line:
                    continue
                try:
                    item = json.loads(line)
                except json.JSONDecodeError:
                    continue
                if isinstance(item, dict):
                    rows.append(item)
    except OSError:
        return []
    return rows


def _blocks_text(content: object) -> str:
    if isinstance(content, str):
        return content
    if not isinstance(content, list):
        return ""
    parts = []
    for block in content:
        if isinstance(block, dict) and block.get("type") == "text" and isinstance(block.get("text"), str):
            parts.append(block["text"])
    return "\n".join(parts)


def _tool_names(content: object) -> list[str]:
    if not isinstance(content, list):
        return []
    names = []
    for block in content:
        if isinstance(block, dict) and block.get("type") == "tool_use" and isinstance(block.get("name"), str):
            names.append(block["name"][:80])
    return names


def _clean_user(text: str) -> str:
    text = text.strip()
    if not text or SKIP_USER.search(text):
        return ""
    found = QUERY_RE.search(text)
    if found:
        text = found.group(1)
    text = TAG_RE.sub("", text)
    text = re.sub(r"\n{3,}", "\n\n", text).strip()
    return text[:20000]


def _title(turns: list[dict], fallback: str) -> str:
    for turn in turns:
        if turn.get("role") == "user" and turn.get("text"):
            line = " ".join(str(turn["text"]).split())
            return line[:90] or fallback
    return fallback


def parse_cursor(rows: list[dict]) -> list[dict]:
    turns: list[dict] = []
    current: dict | None = None

    def push_assistant() -> None:
        nonlocal current
        if current and (current.get("text") or current.get("tools")):
            turns.append(current)
        current = None

    for row in rows:
        role = row.get("role")
        message = row.get("message") if isinstance(row.get("message"), dict) else {}
        content = message.get("content")
        if role == "user":
            push_assistant()
            text = _clean_user(_blocks_text(content))
            if text:
                turns.append({"role": "user", "text": text, "tools": []})
            current = {"role": "assistant", "text": "", "tools": []}
        elif role == "assistant":
            if current is None:
                current = {"role": "assistant", "text": "", "tools": []}
            piece = _blocks_text(content).strip()
            if piece:
                current["text"] = (current["text"] + "\n\n" + piece).strip()
            current["tools"].extend(_tool_names(content))
        if len(turns) >= MAX_TURNS:
            break
    push_assistant()
    return turns[:MAX_TURNS]


def parse_claude(rows: list[dict]) -> list[dict]:
    turns: list[dict] = []
    current: dict | None = None
    seen_assistant: set[str] = set()

    def push_assistant() -> None:
        nonlocal current
        if current and (current.get("text") or current.get("tools")):
            turns.append(current)
        current = None

    for row in rows:
        if row.get("isSidechain") or row.get("isMeta"):
            continue
        kind = row.get("type")
        message = row.get("message") if isinstance(row.get("message"), dict) else {}
        content = message.get("content")
        if kind == "user":
            if isinstance(content, list) and content and all(
                isinstance(block, dict) and block.get("type") == "tool_result" for block in content
            ):
                continue
            text = _clean_user(_blocks_text(content) if not isinstance(content, str) else content)
            if not text:
                continue
            push_assistant()
            turns.append({"role": "user", "text": text, "tools": []})
            current = {"role": "assistant", "text": "", "tools": []}
        elif kind == "assistant":
            msg_id = str(message.get("id") or "")
            if current is None:
                current = {"role": "assistant", "text": "", "tools": []}
            piece = _blocks_text(content).strip()
            if piece:
                # Streaming writes one line per block. Keep later text, skip an exact repeat.
                if piece not in current["text"]:
                    current["text"] = (current["text"] + "\n\n" + piece).strip()
            for name in _tool_names(content):
                if name not in current["tools"]:
                    current["tools"].append(name)
            if msg_id:
                seen_assistant.add(msg_id)
        if len(turns) >= MAX_TURNS:
            break
    push_assistant()
    return turns[:MAX_TURNS]


def _cursor_files() -> list[tuple[str, str, Path]]:
    root = cursor_root()
    found: list[tuple[str, str, Path]] = []
    if not root.is_dir():
        return found
    try:
        projects = list(root.iterdir())
    except OSError:
        return found
    for project in projects:
        folder = project / "agent-transcripts"
        if not folder.is_dir():
            continue
        try:
            entries = list(folder.iterdir())
        except OSError:
            continue
        for entry in entries:
            path = None
            chat_id = ""
            if entry.is_dir() and ID_RE.match(entry.name):
                candidate = entry / (entry.name + ".jsonl")
                if candidate.is_file():
                    path, chat_id = candidate, entry.name
            elif entry.is_file() and entry.suffix == ".jsonl" and ID_RE.match(entry.stem):
                path, chat_id = entry, entry.stem
            if path is None:
                continue
            found.append((project.name, chat_id, path))
    return found


def _claude_files() -> list[tuple[str, str, Path]]:
    root = claude_root()
    found: list[tuple[str, str, Path]] = []
    if not root.is_dir():
        return found
    try:
        projects = list(root.iterdir())
    except OSError:
        return found
    for project in projects:
        if not project.is_dir():
            continue
        try:
            entries = list(project.glob("*.jsonl"))
        except OSError:
            continue
        for path in entries:
            if path.is_file() and ID_RE.match(path.stem):
                found.append((project.name, path.stem, path))
    return found


def _safe_file(source: str, chat_id: str) -> tuple[str, Path] | None:
    if source not in ("cursor", "claude") or not ID_RE.match(chat_id):
        return None
    files = _cursor_files() if source == "cursor" else _claude_files()
    for project, found_id, path in files:
        if found_id == chat_id:
            return project, path
    return None


def list_chats() -> list[dict]:
    items = []
    for source, files, parse in (
        ("cursor", _cursor_files(), parse_cursor),
        ("claude", _claude_files(), parse_claude),
    ):
        for project, chat_id, path in files:
            turns = parse(_read_lines(path))
            if not turns:
                continue
            items.append({
                "id": chat_id,
                "source": source,
                "project": project,
                "title": _title(turns, chat_id),
                "updated": _mtime(path),
                "turns": len(turns),
            })
    items.sort(key=lambda item: item.get("updated") or "", reverse=True)
    return items[:MAX_CHATS]


def read_chat(source: str, chat_id: str) -> dict | None:
    located = _safe_file(source, chat_id)
    if not located:
        return None
    project, path = located
    parse = parse_cursor if source == "cursor" else parse_claude
    turns = parse(_read_lines(path))
    return {
        "id": chat_id,
        "source": source,
        "project": project,
        "title": _title(turns, chat_id),
        "updated": _mtime(path),
        "turns": turns,
    }
