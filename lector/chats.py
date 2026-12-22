"""Read local Cursor and Claude chats for the Lector page.

The page shows prompts and agent replies. Tool calls stay folded away.
Chats are read from the editor database, agent sessions, CLI stores,
transcript files, and the Claude chat list cached by the browser.
The browser cache is read from a temporary copy. Nothing is written back.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import sqlite3
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

ID_RE = re.compile(r"^[A-Za-z0-9._~-]{1,160}$")
MAX_TURNS = 400
TAG_RE = re.compile(
    r"</?(?:timestamp|user_query|user_info|image_files|attached_files|uploaded_documents|system_notification|system_reminder)>"
)
QUERY_RE = re.compile(r"<user_query>\s*([\s\S]*?)\s*</user_query>")
SKIP_USER = re.compile(
    r"<(?:system_notification|system_reminder|task-notification)\b",
    re.I,
)
WAKE_RE = re.compile(r"<wake\b[^>]*>([\s\S]*?)</wake>", re.I)
INNER_RE = re.compile(r"<(?:project|channel|mention)\b[^>]*>([\s\S]*?)</(?:project|channel|mention)>", re.I)
MARKUP_RE = re.compile(
    r"</?(?:wake|project|channel|mention|timestamp|user_query|user_info|image_files|attached_files|"
    r"uploaded_documents|system_notification|system_reminder|task-notification)\b[^>]*>",
    re.I,
)
UUID_RE = re.compile(
    r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$"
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
    roots = claude_project_roots()
    return roots[0] if roots else Path.home() / ".claude" / "projects"


def claude_project_roots() -> list[Path]:
    override = os.environ.get("LECTOR_CLAUDE_PROJECTS")
    if override:
        return [Path(override)]
    roots: list[Path] = []
    config = os.environ.get("CLAUDE_CONFIG_DIR")
    if config:
        roots.append(Path(config) / "projects")
    roots.append(Path.home() / ".claude" / "projects")
    found: list[Path] = []
    seen: set[str] = set()
    for root in roots:
        key = str(root)
        if key in seen:
            continue
        seen.add(key)
        found.append(root)
    return found


def claude_desktop_roots() -> list[Path]:
    override = os.environ.get("LECTOR_CLAUDE_DESKTOP")
    if override:
        base = Path(override)
        return [base / "local-agent-mode-sessions", base / "claude-code-sessions"]
    if os.environ.get("LECTOR_CLAUDE_PROJECTS"):
        return []
    found: list[Path] = []
    appdata = os.environ.get("APPDATA")
    local = os.environ.get("LOCALAPPDATA")
    home = Path.home()
    candidates = []
    if appdata:
        candidates.append(Path(appdata) / "Claude")
    if local:
        candidates.append(Path(local) / "Claude")
    candidates.extend([
        home / "Library" / "Application Support" / "Claude",
        home / ".config" / "Claude",
    ])
    for base in candidates:
        found.append(base / "local-agent-mode-sessions")
        found.append(base / "claude-code-sessions")
    return found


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
    if size <= 0:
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
    if not text:
        return ""
    found = QUERY_RE.search(text)
    if found:
        text = found.group(1)
    else:
        wake = WAKE_RE.search(text)
        if wake:
            text = wake.group(1)
        inner = INNER_RE.search(text)
        if inner and inner.group(1).strip():
            text = inner.group(1)
    if SKIP_USER.search(text):
        return ""
    text = TAG_RE.sub("", text)
    text = MARKUP_RE.sub("", text)
    text = re.sub(r"\n{3,}", "\n\n", text).strip()
    if not text or text.startswith("<"):
        return ""
    return text[:20000]


def _looks_like_id(text: str) -> bool:
    return bool(UUID_RE.match(text.strip()))


def _display_title(text: str) -> str:
    cleaned = _clean_user(text) if text else ""
    line = " ".join(cleaned.split())
    if not line or line.startswith("<") or _looks_like_id(line):
        return ""
    return line[:90]


SKIP_TITLE = re.compile(
    r"^(?:caveat:|<command-name>|<command-message>|<local-command|<bash-input>|<bash-stdout>|"
    r"this session is being continued|\[request interrupted)",
    re.I,
)
SESSION_SKIP = {"audit", "journal", "history"}


def _title(turns: list[dict], fallback: str) -> str:
    for turn in turns:
        if turn.get("role") == "user" and turn.get("text"):
            line = _display_title(str(turn["text"]))
            if line and not SKIP_TITLE.search(line):
                return line
    shown = _display_title(fallback)
    return shown


def _user_texts(turns: list[dict]) -> list[str]:
    texts = []
    for turn in turns:
        if turn.get("role") != "user" or not turn.get("text"):
            continue
        line = " ".join(str(turn["text"]).split())
        if line and not SKIP_TITLE.search(line):
            texts.append(line)
    return texts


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


def _json_value(raw: object) -> dict | None:
    if isinstance(raw, bytes):
        raw = raw.decode("utf-8", "replace")
    if not isinstance(raw, str) or not raw.strip():
        return None
    try:
        item = json.loads(raw)
    except json.JSONDecodeError:
        return None
    return item if isinstance(item, dict) else None


def _ms_iso(value: object) -> str:
    try:
        stamp = float(value)
    except (TypeError, ValueError):
        return ""
    if stamp > 10_000_000_000:
        stamp = stamp / 1000
    if stamp <= 0:
        return ""
    return datetime.fromtimestamp(stamp, timezone.utc).isoformat()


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


def _open_db(path: Path) -> sqlite3.Connection | None:
    try:
        uri = path.resolve().as_uri() + "?mode=ro"
        con = sqlite3.connect(uri, uri=True, timeout=2)
        con.execute("PRAGMA query_only=ON")
        return con
    except sqlite3.Error:
        return None


def _tables(con: sqlite3.Connection) -> set[str]:
    try:
        rows = con.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()
    except sqlite3.Error:
        return set()
    return {str(row[0]) for row in rows}


def _composer_rows(con: sqlite3.Connection) -> list[tuple[str, dict]]:
    if "cursorDiskKV" not in _tables(con):
        return []
    try:
        rows = con.execute("SELECT key, value FROM cursorDiskKV WHERE key LIKE 'composerData:%'").fetchall()
    except sqlite3.Error:
        return []
    found = []
    for key, value in rows:
        chat_id = str(key).split(":", 1)[-1]
        if not ID_RE.match(chat_id) or chat_id.startswith("task-"):
            continue
        data = _json_value(value)
        if data:
            found.append((chat_id, data))
    return found


def _bubble_text(bubble: dict) -> str:
    text = bubble.get("text")
    if isinstance(text, str) and text.strip():
        return text.strip()
    rich = bubble.get("richText")
    if isinstance(rich, str) and rich.strip() and not rich.strip().startswith("{"):
        return rich.strip()
    return ""


def _bubble_tool(bubble: dict) -> str:
    tool = bubble.get("toolFormerData")
    if isinstance(tool, dict):
        name = tool.get("name") or tool.get("tool")
        if isinstance(name, str) and name.strip():
            return name.strip()[:80]
    return ""


def _turns_from_composer(con: sqlite3.Connection, chat_id: str, data: dict) -> list[dict]:
    headers = data.get("fullConversationHeadersOnly")
    legacy = data.get("conversationMap") if isinstance(data.get("conversationMap"), dict) else {}
    bubbles: list[dict] = []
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
                    bubble = _json_value(row[0])
            if bubble is None and bubble_id and isinstance(legacy.get(bubble_id), dict):
                bubble = legacy[bubble_id]
            if bubble is None:
                bubble = {"type": header.get("type"), "text": ""}
            elif "type" not in bubble:
                bubble = dict(bubble)
                bubble["type"] = header.get("type")
            bubbles.append(bubble)
    elif legacy:
        bubbles = [item for item in legacy.values() if isinstance(item, dict)]
    turns: list[dict] = []
    for bubble in bubbles:
        kind = bubble.get("type")
        role = "user" if kind == 1 else "assistant" if kind == 2 else ""
        if not role:
            continue
        text = _clean_user(_bubble_text(bubble)) if role == "user" else _bubble_text(bubble)
        tool = _bubble_tool(bubble)
        if role == "user":
            if text:
                turns.append({"role": "user", "text": text[:20000], "tools": []})
            continue
        if not turns or turns[-1]["role"] != "assistant":
            turns.append({"role": "assistant", "text": "", "tools": []})
        if text:
            prev = turns[-1]["text"]
            turns[-1]["text"] = (prev + "\n\n" + text).strip()[:20000]
        if tool and tool not in turns[-1]["tools"]:
            turns[-1]["tools"].append(tool)
        if len(turns) >= MAX_TURNS:
            break
    return [turn for turn in turns if turn.get("text") or turn.get("tools")][:MAX_TURNS]


def _ide_chats() -> list[dict]:
    items = []
    seen = set()
    for db in cursor_dbs():
        con = _open_db(db)
        if con is None:
            continue
        try:
            for chat_id, data in _composer_rows(con):
                if chat_id in seen:
                    continue
                seen.add(chat_id)
                headers = data.get("fullConversationHeadersOnly")
                count = len(headers) if isinstance(headers, list) else 0
                name = data.get("name") if isinstance(data.get("name"), str) else ""
                title = _display_title(name)
                turns = []
                if not title and count:
                    turns = _turns_from_composer(con, chat_id, data)
                    title = _title(turns, "")
                    count = len(turns) or count
                if not title:
                    continue
                updated = _ms_iso(data.get("lastUpdatedAt") or data.get("createdAt"))
                items.append({
                    "id": chat_id,
                    "source": "cursor",
                    "project": "Cursor",
                    "title": title,
                    "updated": updated,
                    "turns": count,
                    "kind": "ide",
                    "db": str(db),
                })
        finally:
            con.close()
    return items


def _read_ide(chat_id: str) -> dict | None:
    for db in cursor_dbs():
        con = _open_db(db)
        if con is None:
            continue
        try:
            for found_id, data in _composer_rows(con):
                if found_id != chat_id:
                    continue
                turns = _turns_from_composer(con, chat_id, data)
                name = data.get("name") if isinstance(data.get("name"), str) else ""
                return {
                    "id": chat_id,
                    "source": "cursor",
                    "project": "Cursor",
                    "title": _display_title(name) or _title(turns, ""),
                    "updated": _ms_iso(data.get("lastUpdatedAt") or data.get("createdAt")),
                    "turns": turns,
                }
        finally:
            con.close()
    return None


def cursor_cli_root() -> Path:
    override = os.environ.get("LECTOR_CURSOR_CHATS")
    if override:
        return Path(override)
    config = os.environ.get("CURSOR_CONFIG_DIR")
    return Path(config) / "chats" if config else Path.home() / ".cursor" / "chats"


def _cli_sessions() -> list[tuple[str, str, Path]]:
    root = cursor_cli_root()
    found = []
    if not root.is_dir():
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
    db = session / "store.db"
    con = _open_db(db)
    if con is None:
        return []
    turns: list[dict] = []
    try:
        if "blobs" not in _tables(con):
            return []
        rows = con.execute("SELECT data FROM blobs").fetchall()
    except sqlite3.Error:
        return []
    finally:
        con.close()
    for (raw,) in rows:
        data = _json_value(raw)
        if not data:
            continue
        role = data.get("role")
        if role not in ("user", "assistant"):
            continue
        content = data.get("content")
        text = _blocks_text(content) if not isinstance(content, str) else content
        tools = _tool_names(content) if isinstance(content, list) else []
        if isinstance(content, list):
            for block in content:
                if isinstance(block, dict) and block.get("type") == "tool-call":
                    name = block.get("toolName") or block.get("name")
                    if isinstance(name, str):
                        tools.append(name[:80])
        if role == "user":
            text = _clean_user(text)
            if text:
                turns.append({"role": "user", "text": text, "tools": []})
        elif text or tools:
            turns.append({"role": "assistant", "text": text.strip()[:20000], "tools": tools})
        if len(turns) >= MAX_TURNS:
            break
    return turns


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


def _session_stem(path: Path) -> bool:
    stem = path.stem
    if path.suffix != ".jsonl" or stem in SESSION_SKIP:
        return False
    if stem.startswith("agent-") or stem.startswith("toolu_"):
        return False
    return bool(ID_RE.match(stem))


def _walk_dirs(root: Path):
    if not root.is_dir():
        return
    stack = [root]
    while stack:
        current = stack.pop()
        try:
            entries = list(current.iterdir())
        except OSError:
            continue
        for entry in entries:
            if not entry.is_dir():
                continue
            name = entry.name
            if name in {"node_modules", ".git", "IndexedDB", "Cache", "Code Cache", "GPUCache"}:
                continue
            yield entry
            if name != "projects":
                stack.append(entry)


def _project_dirs() -> list[Path]:
    found: list[Path] = []
    seen: set[str] = set()

    def add(path: Path) -> None:
        try:
            key = str(path.resolve())
        except OSError:
            key = str(path)
        if key in seen or not path.is_dir():
            return
        seen.add(key)
        found.append(path)

    for root in claude_project_roots():
        add(root)
    for root in claude_desktop_roots():
        if root.name == "local-agent-mode-sessions":
            for folder in _walk_dirs(root):
                if folder.name == "projects":
                    add(folder)
    return found


def _index_entries(project: Path) -> dict[str, dict]:
    path = project / "sessions-index.json"
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}
    entries = data.get("entries") if isinstance(data, dict) else None
    if not isinstance(entries, list):
        return {}
    found = {}
    for entry in entries:
        if not isinstance(entry, dict):
            continue
        session_id = str(entry.get("sessionId") or "")
        if ID_RE.match(session_id):
            found[session_id] = entry
    return found


def _desktop_meta() -> dict[str, dict]:
    found: dict[str, dict] = {}
    for root in claude_desktop_roots():
        if root.name != "claude-code-sessions" or not root.is_dir():
            continue
        for folder in _walk_dirs(root):
            try:
                files = list(folder.glob("local_*.json"))
            except OSError:
                continue
            for path in files:
                try:
                    data = json.loads(path.read_text(encoding="utf-8"))
                except (OSError, json.JSONDecodeError):
                    continue
                if not isinstance(data, dict):
                    continue
                cli_id = str(data.get("cliSessionId") or "")
                if not ID_RE.match(cli_id):
                    continue
                found[cli_id] = data
        try:
            direct = list(root.glob("local_*.json"))
        except OSError:
            direct = []
        for path in direct:
            try:
                data = json.loads(path.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError):
                continue
            if isinstance(data, dict):
                cli_id = str(data.get("cliSessionId") or "")
                if ID_RE.match(cli_id):
                    found[cli_id] = data
    return found


def _claude_label(project: str, path: Path, index: dict, desktop: dict) -> str:
    for source in (desktop, index):
        for key in ("cwd", "projectPath", "originCwd"):
            value = source.get(key)
            if isinstance(value, str) and value.strip():
                return Path(value).name or value.strip()
    try:
        with path.open(encoding="utf-8", errors="replace") as fh:
            for _ in range(30):
                line = fh.readline()
                if not line:
                    break
                try:
                    row = json.loads(line)
                except json.JSONDecodeError:
                    continue
                cwd = row.get("cwd") if isinstance(row, dict) else None
                if isinstance(cwd, str) and cwd.strip():
                    return Path(cwd).name or cwd.strip()
    except OSError:
        pass
    if project.startswith("-") or "--" in project:
        return project
    return project


def _record_title(rows: list[dict]) -> str:
    for row in rows:
        kind = row.get("type")
        if kind in ("ai-title", "custom-title", "summary"):
            for key in ("aiTitle", "customTitle", "title", "summary", "text"):
                value = row.get(key)
                if isinstance(value, str) and value.strip():
                    return " ".join(value.split())[:90]
        message = row.get("message") if isinstance(row.get("message"), dict) else {}
        if kind == "summary" and isinstance(message.get("content"), str) and message["content"].strip():
            return " ".join(message["content"].split())[:90]
    return ""


def _claude_files() -> list[tuple[str, str, Path]]:
    found: list[tuple[str, str, Path]] = []
    seen: set[str] = set()
    for root in _project_dirs():
        try:
            projects = list(root.iterdir())
        except OSError:
            continue
        for project in projects:
            if not project.is_dir():
                continue
            candidates: list[Path] = []
            try:
                candidates.extend(path for path in project.glob("*.jsonl") if path.is_file())
                for child in project.iterdir():
                    if child.is_dir() and ID_RE.match(child.name):
                        nested = child / (child.name + ".jsonl")
                        if nested.is_file():
                            candidates.append(nested)
            except OSError:
                continue
            index = _index_entries(project)
            for session_id, entry in index.items():
                full = entry.get("fullPath")
                if isinstance(full, str) and full.strip():
                    path = Path(full).expanduser()
                    if path.is_file():
                        candidates.append(path)
            for path in candidates:
                if not _session_stem(path):
                    continue
                chat_id = path.stem
                marker = str(path)
                if marker in seen:
                    continue
                seen.add(marker)
                found.append((project.name, chat_id, path))
    return found


def _claude_rank(path: Path) -> tuple[int, float]:
    try:
        stat = path.stat()
    except OSError:
        return (0, 0.0)
    return (stat.st_size, stat.st_mtime)


def _best_claude_files() -> dict[str, tuple[str, Path]]:
    best: dict[str, tuple[str, Path]] = {}
    for project, chat_id, path in _claude_files():
        current = best.get(chat_id)
        if current is None or _claude_rank(path) > _claude_rank(current[1]):
            best[chat_id] = (project, path)
    return best


def _same_resume(shorter: list[str], longer: list[str]) -> bool:
    if not shorter or len(shorter) > len(longer):
        return False
    if shorter != longer[: len(shorter)]:
        return False
    if len(shorter) >= 2:
        return True
    return len(shorter[0]) >= 40


def _collapse_claude(items: list[dict]) -> list[dict]:
    ordered = sorted(items, key=lambda item: (len(item.get("_users") or []), item.get("updated") or ""), reverse=True)
    kept: list[dict] = []
    for item in ordered:
        users = item.get("_users") or []
        if any(_same_resume(users, other.get("_users") or []) for other in kept):
            continue
        kept.append(item)
    return kept


def _safe_file(source: str, chat_id: str) -> tuple[str, Path] | None:
    if source not in ("cursor", "claude") or not ID_RE.match(chat_id):
        return None
    if source == "claude":
        found = _best_claude_files().get(chat_id)
        if not found:
            return None
        return found
    for project, found_id, path in _cursor_files():
        if found_id == chat_id:
            return project, path
    return None


def _public(item: dict) -> dict:
    return {key: item[key] for key in ("id", "source", "project", "title", "updated", "turns") if key in item}


def _isolated() -> bool:
    return any(os.environ.get(name) for name in (
        "LECTOR_CURSOR_DB",
        "LECTOR_CURSOR_PROJECTS",
        "LECTOR_CURSOR_CHATS",
        "LECTOR_CLAUDE_PROJECTS",
    ))


def _bytes(raw: object) -> bytes:
    if isinstance(raw, bytes):
        return raw
    if isinstance(raw, str):
        return raw.encode("utf-8")
    return b""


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


def grok_session_roots() -> list[Path]:
    override = os.environ.get("LECTOR_GROK_SESSIONS")
    if override:
        return [Path(override)]
    if _isolated():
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
    con = _open_db(db)
    if con is None:
        return set()
    found: set[str] = set()
    try:
        if "ItemTable" not in _tables(con):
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
        text = _bytes(value).decode("utf-8", "replace").strip()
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


def _host_message_text(content: object) -> tuple[str, list[str]]:
    if isinstance(content, str):
        return content, []
    if not isinstance(content, list):
        return "", []
    parts: list[str] = []
    tools: list[str] = []
    for block in content:
        if not isinstance(block, dict):
            continue
        kind = block.get("type")
        if kind == "text" and isinstance(block.get("text"), str):
            parts.append(block["text"])
        elif kind == "tool-call":
            name = block.get("toolName") or block.get("name")
            if isinstance(name, str) and name.strip():
                tools.append(name.strip()[:80])
    return "\n".join(parts), tools


def _host_turns(session: Path) -> list[dict]:
    db = session / "session.sqlite"
    con = _open_db(db)
    if con is None:
        return []
    turns: list[dict] = []
    try:
        tables = _tables(con)
        if "cursorDiskKV" not in tables:
            return []
        root_id = ""
        if "ItemTable" in tables:
            row = con.execute(
                "SELECT value FROM ItemTable WHERE key = ?",
                ("agentHost:sessionManifest",),
            ).fetchone()
            manifest = _json_value(row[0]) if row else None
            if manifest and isinstance(manifest.get("latestRootBlobIdHex"), str):
                root_id = manifest["latestRootBlobIdHex"]
        if not root_id:
            meta = _host_meta(session)
            if isinstance(meta.get("latestRootBlobIdHex"), str):
                root_id = meta["latestRootBlobIdHex"]
        if not re.fullmatch(r"[0-9a-fA-F]{64}", root_id or ""):
            return []
        row = con.execute(
            "SELECT value FROM cursorDiskKV WHERE key = ?",
            ("agentKv:blob:" + root_id.lower(),),
        ).fetchone()
        if not row:
            return []
        root = _bytes(row[0])
        if hashlib.sha256(root).hexdigest() != root_id.lower():
            return []
        for reference in _pb_chunks(root, 1):
            raw = reference
            if len(reference) == 32:
                blob_id = reference.hex()
                blob = con.execute(
                    "SELECT value FROM cursorDiskKV WHERE key = ?",
                    ("agentKv:blob:" + blob_id,),
                ).fetchone()
                if blob:
                    raw = _bytes(blob[0])
                    if hashlib.sha256(raw).hexdigest() != blob_id:
                        continue
            message = _json_value(raw)
            if not message:
                continue
            role = message.get("role")
            if role not in ("user", "assistant"):
                continue
            text, tools = _host_message_text(message.get("content"))
            if role == "user":
                text = _clean_user(text)
                if text:
                    turns.append({"role": "user", "text": text[:20000], "tools": []})
            elif text.strip() or tools:
                if turns and turns[-1]["role"] == "assistant":
                    prev = turns[-1]["text"]
                    turns[-1]["text"] = (prev + "\n\n" + text.strip()).strip()[:20000]
                    for tool in tools:
                        if tool not in turns[-1]["tools"]:
                            turns[-1]["tools"].append(tool)
                else:
                    turns.append({"role": "assistant", "text": text.strip()[:20000], "tools": tools})
            if len(turns) >= MAX_TURNS:
                break
    except sqlite3.Error:
        return []
    finally:
        con.close()
    return [turn for turn in turns if turn.get("text") or turn.get("tools")][:MAX_TURNS]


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
            if meta.get("isArchived") is True:
                continue
            seen.add(session_id)
            found.append((session, session_id, meta))
    return found


def _host_chats() -> list[dict]:
    items = []
    for session, session_id, meta in _host_sessions():
        turns = _host_turns(session)
        title = _display_title(meta.get("title") if isinstance(meta.get("title"), str) else "") or _title(turns, "")
        if not title:
            continue
        paths = meta.get("workspacePaths") if isinstance(meta.get("workspacePaths"), list) else []
        cwd = next((item for item in paths if isinstance(item, str) and item.strip()), "")
        items.append({
            "id": session_id,
            "source": "cursor",
            "project": Path(cwd).name if cwd else "Cursor",
            "title": title,
            "updated": _ms_iso(meta.get("updatedAtMs") or meta.get("createdAtMs")) or _mtime(session),
            "turns": len(turns) if turns else 0,
        })
    return items


def grok_cli_root() -> Path | None:
    override = os.environ.get("LECTOR_GROK_CLI")
    if override:
        return Path(override)
    if os.environ.get("LECTOR_GROK_SESSIONS") or _isolated():
        return None
    home = Path(os.environ.get("GROK_HOME") or (Path.home() / ".grok"))
    return home / "sessions"


def _cli_history_turns(path: Path) -> list[dict]:
    turns = []
    for row in _read_lines(path):
        if not isinstance(row, dict):
            continue
        role = row.get("role") or row.get("type")
        if role not in ("user", "assistant"):
            continue
        content = row.get("content")
        if content is None:
            content = row.get("text") or row.get("message")
        text = content if isinstance(content, str) else _blocks_text(content) if isinstance(content, list) else ""
        tools = _tool_names(content) if isinstance(content, list) else []
        if role == "user":
            text = _clean_user(text)
            if text:
                turns.append({"role": "user", "text": text[:20000], "tools": []})
        elif text.strip() or tools:
            turns.append({"role": "assistant", "text": text.strip()[:20000], "tools": tools})
        if len(turns) >= MAX_TURNS:
            break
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
            title = _display_title(value)
            if title:
                return title
    info = meta.get("info") if isinstance(meta.get("info"), dict) else {}
    for key in ("title", "name"):
        value = info.get(key)
        if isinstance(value, str):
            title = _display_title(value)
            if title:
                return title
    return _title(turns, "")


def _grok_cli_chats() -> list[dict]:
    items = []
    for session, session_id, meta in _grok_cli_sessions():
        turns = _cli_history_turns(session / "chat_history.jsonl")
        title = _grok_cli_title(meta, turns)
        if not title:
            continue
        info = meta.get("info") if isinstance(meta.get("info"), dict) else {}
        cwd = meta.get("cwd") if isinstance(meta.get("cwd"), str) else info.get("cwd") if isinstance(info.get("cwd"), str) else ""
        items.append({
            "id": session_id,
            "source": "cursor",
            "project": Path(cwd).name if cwd else "Cursor",
            "title": title,
            "updated": _mtime(session),
            "turns": len(turns),
        })
    return items


def _read_grok_cli(chat_id: str) -> dict | None:
    for session, session_id, meta in _grok_cli_sessions():
        if session_id != chat_id:
            continue
        turns = _cli_history_turns(session / "chat_history.jsonl")
        info = meta.get("info") if isinstance(meta.get("info"), dict) else {}
        cwd = meta.get("cwd") if isinstance(meta.get("cwd"), str) else info.get("cwd") if isinstance(info.get("cwd"), str) else ""
        return {
            "id": chat_id,
            "source": "cursor",
            "project": Path(cwd).name if cwd else "Cursor",
            "title": _grok_cli_title(meta, turns),
            "updated": _mtime(session),
            "turns": turns,
        }
    return None


def _read_host(chat_id: str) -> dict | None:
    for session, session_id, meta in _host_sessions():
        if session_id != chat_id:
            continue
        turns = _host_turns(session)
        title = _display_title(meta.get("title") if isinstance(meta.get("title"), str) else "") or _title(turns, "")
        paths = meta.get("workspacePaths") if isinstance(meta.get("workspacePaths"), list) else []
        cwd = next((item for item in paths if isinstance(item, str) and item.strip()), "")
        return {
            "id": chat_id,
            "source": "cursor",
            "project": Path(cwd).name if cwd else "Cursor",
            "title": title,
            "updated": _ms_iso(meta.get("updatedAtMs") or meta.get("createdAtMs")) or _mtime(session),
            "turns": turns,
        }
    return None


def _header_chats() -> list[dict]:
    items = []
    for db in cursor_dbs():
        con = _open_db(db)
        if con is None:
            continue
        rows = []
        try:
            if "composerHeaders" not in _tables(con):
                continue
            columns = {str(row[1]) for row in con.execute("PRAGMA table_info(composerHeaders)").fetchall()}
            if "composerId" not in columns or "value" not in columns:
                continue
            rows = con.execute("SELECT composerId, value FROM composerHeaders").fetchall()
        except sqlite3.Error:
            continue
        finally:
            con.close()
        for chat_id, value in rows:
            chat_id = str(chat_id)
            if not ID_RE.match(chat_id) or chat_id.startswith("task-"):
                continue
            data = _json_value(value)
            if not data or data.get("isArchived") is True:
                continue
            title = _display_title(data.get("name") if isinstance(data.get("name"), str) else "")
            if not title:
                continue
            items.append({
                "id": chat_id,
                "source": "cursor",
                "project": "Cursor",
                "title": title,
                "updated": _ms_iso(data.get("lastUpdatedAt") or data.get("createdAt")),
                "turns": 0,
            })
    return items


def _search_db(db: Path) -> Path:
    return db.parent / "conversation-search.db"


def _search_rows() -> list[dict]:
    items = []
    seen: set[str] = set()
    paths = []
    override = os.environ.get("LECTOR_CURSOR_SEARCH")
    if override:
        paths.append(Path(override))
    elif not _isolated():
        for db in cursor_dbs():
            paths.append(_search_db(db))
    elif os.environ.get("LECTOR_CURSOR_DB"):
        paths.append(_search_db(Path(os.environ["LECTOR_CURSOR_DB"])))
    for path in paths:
        if not path.is_file():
            continue
        con = _open_db(path)
        if con is None:
            continue
        try:
            if "conversations" not in _tables(con):
                continue
            rows = con.execute(
                "SELECT id, title, source, updated_at, is_archived FROM conversations"
            ).fetchall()
        except sqlite3.Error:
            continue
        finally:
            con.close()
        for chat_id, title, source, updated, archived in rows:
            chat_id = str(chat_id or "")
            if chat_id in seen or not ID_RE.match(chat_id) or archived:
                continue
            shown = _display_title(title if isinstance(title, str) else "")
            if not shown:
                continue
            seen.add(chat_id)
            items.append({
                "id": chat_id,
                "source": "cursor",
                "project": "Cursor",
                "title": shown,
                "updated": _ms_iso(updated),
                "turns": 0,
                "kind": "cloud" if source == "cloud-cache" else "search",
            })
    return items


def _cloud_repo_chats() -> list[dict]:
    items = []
    for db in cursor_dbs():
        con = _open_db(db)
        if con is None:
            continue
        try:
            if "ItemTable" not in _tables(con):
                continue
            rows = con.execute(
                "SELECT value FROM ItemTable WHERE key LIKE 'cloudAgentRepository.agents.%'"
            ).fetchall()
        except sqlite3.Error:
            continue
        finally:
            con.close()
        for (value,) in rows:
            raw = value.decode("utf-8", "replace") if isinstance(value, bytes) else value
            try:
                agents = json.loads(raw) if isinstance(raw, str) else None
            except json.JSONDecodeError:
                agents = None
            if not isinstance(agents, list):
                continue
            for agent in agents:
                if not isinstance(agent, dict) or agent.get("isArchived") is True:
                    continue
                chat_id = str(agent.get("bcId") or "")
                title = _display_title(agent.get("name") if isinstance(agent.get("name"), str) else "")
                if not ID_RE.match(chat_id) or not title:
                    continue
                repo = agent.get("repoUrl") if isinstance(agent.get("repoUrl"), str) else ""
                items.append({
                    "id": chat_id,
                    "source": "cursor",
                    "project": repo.rstrip("/").split("/")[-1] or "Cursor",
                    "title": title,
                    "updated": _ms_iso(agent.get("lastMessageActivityAtMs") or agent.get("updatedAt") or agent.get("createdAt")),
                    "turns": 0,
                })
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
        con = _open_db(path)
        if con is None:
            continue
        try:
            if "conversations" not in _tables(con) or "conversation_fts" not in _tables(con):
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


def molten_indexes() -> list[Path]:
    override = os.environ.get("LECTOR_MOLTEN_INDEX")
    if override:
        path = Path(override)
        return [path] if path.is_file() else []
    if _isolated():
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


def _molten_rows() -> list[dict]:
    items = []
    seen: set[str] = set()
    for path in molten_indexes():
        con = _open_db(path)
        if con is None:
            continue
        try:
            if "sessions" not in _tables(con):
                continue
            columns = {str(row[1]) for row in con.execute("PRAGMA table_info(sessions)").fetchall()}
            if "session_id" not in columns or "title" not in columns:
                continue
            rows = con.execute(
                "SELECT session_id, title, updated_at, workspace, side_chat FROM sessions"
            ).fetchall()
        except sqlite3.Error:
            continue
        finally:
            con.close()
        for session_id, title, updated, workspace, side_chat in rows:
            chat_id = str(session_id or "")
            if chat_id in seen or not ID_RE.match(chat_id) or side_chat:
                continue
            shown = _display_title(title if isinstance(title, str) else "")
            if not shown:
                continue
            seen.add(chat_id)
            place = workspace if isinstance(workspace, str) else ""
            items.append({
                "id": chat_id,
                "source": "cursor",
                "project": place.rstrip("/").split("/")[-1] or "Cursor",
                "title": shown,
                "updated": _ms_iso(updated),
                "turns": 0,
                "index": str(path),
            })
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
    tables = _tables(con)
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
            turns.append({"role": "user", "text": _clean_user(slot["user"])[:20000], "tools": []})
        agent = "\n\n".join(slot["agent"]).strip()
        if agent:
            turns.append({"role": "assistant", "text": agent[:20000], "tools": []})
        if len(turns) >= MAX_TURNS:
            break
    return turns[:MAX_TURNS]


def _molten_turns(path: Path, chat_id: str) -> list[dict]:
    con = _open_db(path)
    if con is None:
        return []
    turns: list[dict] = []
    rows = []
    try:
        tables = _tables(con)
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
            turns.append({"role": "user", "text": _clean_user(user_text)[:20000], "tools": []})
        if isinstance(steps, bytes):
            continue
        step_text, tools = _molten_steps(steps)
        if step_text or tools:
            turns.append({"role": "assistant", "text": step_text[:20000], "tools": tools})
        if len(turns) >= MAX_TURNS:
            break
    return [turn for turn in turns if turn.get("text") or turn.get("tools")][:MAX_TURNS]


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
        return _blocks_text(value)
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
            return _blocks_text(parsed.get("content")) if isinstance(parsed.get("content"), list) else ""
        if isinstance(parsed, list):
            return _blocks_text(parsed)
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


def _read_molten(chat_id: str) -> dict | None:
    for item in _molten_rows():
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


def _read_search(chat_id: str) -> dict | None:
    for item in _search_rows() + _cloud_repo_chats() + _header_chats():
        if item["id"] != chat_id:
            continue
        body = _search_body(chat_id)
        turns = []
        if body:
            turns.append({"role": "assistant", "text": body[:20000], "tools": []})
        return {
            "id": chat_id,
            "source": "cursor",
            "project": item.get("project") or "Cursor",
            "title": item["title"],
            "updated": item.get("updated") or "",
            "turns": turns,
        }
    return None


def _plain(value: object) -> object:
    if isinstance(value, bytes):
        value = value.decode("utf-8", "replace")
    if isinstance(value, str):
        text = value.strip()
        if text[:1] in "{[":
            try:
                return json.loads(text)
            except json.JSONDecodeError:
                return value
        return value
    return value


def _claude_web_fixture() -> dict | None:
    override = os.environ.get("LECTOR_CLAUDE_WEB")
    if not override:
        return None
    path = Path(override)
    if not path.is_file():
        return {}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}
    return data if isinstance(data, dict) else {}


def _claude_idb_dirs() -> list[Path]:
    if os.environ.get("LECTOR_CLAUDE_WEB") or _isolated():
        return []
    found: list[Path] = []
    local = os.environ.get("LOCALAPPDATA")
    appdata = os.environ.get("APPDATA")
    bases: list[Path] = []
    if local:
        bases.extend([
            Path(local) / "Microsoft" / "Edge" / "User Data",
            Path(local) / "Google" / "Chrome" / "User Data",
            Path(local) / "BraveSoftware" / "Brave-Browser" / "User Data",
        ])
    if appdata:
        bases.extend([
            Path(appdata) / "Claude",
            Path(appdata) / "Cursor",
            Path(appdata) / "Grok Build",
        ])
    for base in bases:
        if not base.is_dir():
            continue
        candidates = [base / "IndexedDB"]
        try:
            candidates.extend(child / "IndexedDB" for child in base.iterdir() if child.is_dir())
        except OSError:
            pass
        for folder in candidates:
            if not folder.is_dir():
                continue
            try:
                entries = list(folder.iterdir())
            except OSError:
                continue
            for entry in entries:
                if entry.is_dir() and entry.name.endswith(".indexeddb.leveldb") and "claude.ai" in entry.name:
                    found.append(entry)
    return found


def _indexeddb():
    vendor = str(Path(__file__).resolve().parent / "vendor")
    if vendor not in sys.path:
        sys.path.insert(0, vendor)
    from ccl_chromium_reader import ccl_chromium_indexeddb
    return ccl_chromium_indexeddb


def _copy_readable(src: Path, dst: Path) -> None:
    dst.mkdir(parents=True, exist_ok=True)
    try:
        entries = list(src.iterdir())
    except OSError:
        return
    for entry in entries:
        target = dst / entry.name
        try:
            if entry.is_dir():
                _copy_readable(entry, target)
            elif entry.is_file():
                shutil.copy2(entry, target)
        except OSError:
            continue


def _ignore_idb_error(key, data) -> None:
    return None


def _cache_from_store(store) -> dict:
    found = {}
    for live_only in (True, False):
        try:
            records = store.iterate_records(
                live_only=live_only,
                bad_deserializer_data_handler=_ignore_idb_error,
            )
        except Exception:
            continue
        for record in records:
            try:
                key = record.key.value if record.key is not None else None
                if key != "react-query-cache":
                    continue
                data = _plain(record.value)
            except Exception:
                continue
            if isinstance(data, dict) and data:
                if live_only:
                    return data
                if not found:
                    found = data
    return found


def _decode_payload(raw: bytes) -> list[bytes]:
    payloads = [raw]
    vendor = str(Path(__file__).resolve().parent / "vendor")
    if vendor not in sys.path:
        sys.path.insert(0, vendor)
    try:
        from ccl_simplesnappy import ccl_simplesnappy
        import io
        payloads.append(ccl_simplesnappy.decompress(io.BytesIO(raw)))
    except Exception:
        pass
    return payloads


def _texts_from_bytes(raw: bytes) -> list[str]:
    texts = []
    for payload in _decode_payload(raw):
        texts.append(payload.decode("utf-8", "replace"))
        if len(payload) >= 2:
            texts.append(payload.decode("utf-16-le", "replace"))
    return texts


def _conversation_rows(text: str) -> list[dict]:
    rows = []
    for match in re.finditer(
        r'"uuid"\s*:\s*"([0-9a-fA-F-]{36})"',
        text,
    ):
        window = text[max(0, match.start() - 400): match.end() + 800]
        name = re.search(r'"name"\s*:\s*"((?:\\.|[^"\\])*)"', window)
        if not name:
            continue
        try:
            title = json.loads('"' + name.group(1) + '"')
        except json.JSONDecodeError:
            title = name.group(1)
        if not isinstance(title, str) or not title.strip():
            continue
        updated = ""
        stamp = re.search(r'"updated_at"\s*:\s*"([^"]+)"', window)
        if stamp:
            updated = stamp.group(1)
        rows.append({"uuid": match.group(1), "name": title, "updated_at": updated})
    return rows


def _conversation_trees(text: str) -> list[dict]:
    trees = []
    for match in re.finditer(r'"chat_messages"\s*:', text):
        start = text.rfind("{", 0, match.start())
        if start < 0:
            continue
        depth = 0
        end = None
        in_string = False
        escape = False
        for index in range(start, min(len(text), start + 2_000_000)):
            char = text[index]
            if in_string:
                if escape:
                    escape = False
                elif char == "\\":
                    escape = True
                elif char == '"':
                    in_string = False
                continue
            if char == '"':
                in_string = True
            elif char == "{":
                depth += 1
            elif char == "}":
                depth -= 1
                if depth == 0:
                    end = index + 1
                    break
        if end is None:
            continue
        try:
            data = json.loads(text[start:end])
        except json.JSONDecodeError:
            continue
        if isinstance(data, dict) and isinstance(data.get("uuid"), str):
            trees.append(data)
    return trees


def _scan_claude_files(leveldb: Path, blob: Path) -> dict:
    rows = []
    trees = []
    seen_rows: set[str] = set()
    seen_trees: set[str] = set()
    roots = [leveldb]
    if blob.is_dir():
        roots.append(blob)
    files: list[Path] = []
    for root in roots:
        try:
            files.extend(path for path in root.rglob("*") if path.is_file())
        except OSError:
            continue
    for path in files:
        try:
            if path.stat().st_size > 40_000_000:
                continue
            raw = path.read_bytes()
        except OSError:
            continue
        for text in _texts_from_bytes(raw):
            if "uuid" not in text and "chat_messages" not in text:
                continue
            for row in _conversation_rows(text):
                if row["uuid"] in seen_rows:
                    continue
                seen_rows.add(row["uuid"])
                rows.append(row)
            for tree in _conversation_trees(text):
                chat_id = str(tree.get("uuid") or "")
                if not chat_id or chat_id in seen_trees:
                    continue
                seen_trees.add(chat_id)
                trees.append(tree)
    if not rows and not trees:
        return {}
    queries = []
    if rows:
        queries.append({
            "queryKey": ["chat_conversation_list", "scan", "infinite", {"starred": None, "archived": False}],
            "state": {"data": {"pages": [{"data": rows}]}},
        })
    for tree in trees:
        queries.append({
            "queryKey": ["chat_conversation_tree", tree.get("uuid")],
            "state": {"data": tree},
        })
    return {"clientState": {"queries": queries}}


def _read_idb_cache(leveldb: Path) -> dict:
    blob = leveldb.with_name(leveldb.name[: -len(".leveldb")] + ".blob")
    tmp = Path(tempfile.mkdtemp(prefix="lector-claude-"))
    cache = {}
    try:
        copied = tmp / leveldb.name
        _copy_readable(leveldb, copied)
        lock = copied / "LOCK"
        if lock.exists():
            try:
                lock.unlink()
            except OSError:
                pass
        blob_dir = blob if blob.is_dir() else None
        module = _indexeddb()
        for folder in (copied, leveldb):
            if not folder.is_dir():
                continue
            wrapper = None
            try:
                wrapper = module.WrappedIndexDB(folder, blob_dir)
                if "keyval-store" in wrapper:
                    cache = _cache_from_store(wrapper["keyval-store"]["keyval"])
            except Exception:
                cache = cache or {}
            finally:
                if wrapper is not None:
                    try:
                        wrapper.close()
                    except Exception:
                        pass
            if cache and _claude_list_rows(cache):
                return cache
    except Exception:
        cache = cache or {}
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    if cache and _claude_list_rows(cache):
        return cache
    scanned = _scan_claude_files(leveldb, blob)
    if scanned:
        return scanned
    return cache if isinstance(cache, dict) else {}


def _claude_caches() -> list[dict]:
    fixture = _claude_web_fixture()
    if fixture is not None:
        return [fixture] if fixture else []
    caches = []
    for leveldb in _claude_idb_dirs():
        cache = _read_idb_cache(leveldb)
        if cache:
            caches.append(cache)
    return caches


def _query_name(query: dict) -> str:
    key = query.get("queryKey")
    if not isinstance(key, list) or not key:
        return ""
    name = _plain(key[0])
    return name if isinstance(name, str) else ""


def _claude_list_rows(cache: dict) -> list[dict]:
    state = _plain(cache.get("clientState"))
    queries = state.get("queries") if isinstance(state, dict) else None
    if not isinstance(queries, list):
        return []
    rows = []
    for query in queries:
        if not isinstance(query, dict) or _query_name(query) != "chat_conversation_list":
            continue
        key = query.get("queryKey")
        if not isinstance(key, list) or not key:
            continue
        filt = {}
        for part in key[1:]:
            plain = _plain(part)
            if isinstance(plain, dict):
                filt = plain
        if filt.get("starred") is True or filt.get("archived") is True:
            continue
        data = _plain((query.get("state") or {}).get("data") if isinstance(query.get("state"), dict) else None)
        if isinstance(data, list):
            rows.extend(item for item in data if isinstance(item, dict))
            continue
        pages = data.get("pages") if isinstance(data, dict) else None
        if not isinstance(pages, list):
            continue
        for page in pages:
            page = _plain(page)
            chunk = page.get("data") if isinstance(page, dict) else page if isinstance(page, list) else None
            if isinstance(chunk, list):
                rows.extend(item for item in chunk if isinstance(item, dict))
    return rows


def _claude_trees(cache: dict) -> dict[str, dict]:
    state = _plain(cache.get("clientState"))
    queries = state.get("queries") if isinstance(state, dict) else None
    found: dict[str, dict] = {}
    if not isinstance(queries, list):
        return found
    for query in queries:
        if not isinstance(query, dict) or _query_name(query) != "chat_conversation_tree":
            continue
        data = _plain((query.get("state") or {}).get("data") if isinstance(query.get("state"), dict) else None)
        if not isinstance(data, dict):
            continue
        chat_id = str(data.get("uuid") or "")
        if ID_RE.match(chat_id):
            found[chat_id] = data
    return found


def _claude_message_text(message: dict) -> tuple[str, list[str]]:
    tools: list[str] = []
    content = message.get("content")
    parts: list[str] = []
    if isinstance(content, list):
        for block in content:
            if not isinstance(block, dict):
                continue
            if block.get("type") == "text" and isinstance(block.get("text"), str):
                parts.append(block["text"])
            elif block.get("type") == "tool_use" and isinstance(block.get("name"), str):
                tools.append(block["name"][:80])
    text = "\n".join(parts).strip()
    if not text and isinstance(message.get("text"), str):
        text = message["text"].strip()
    return text, tools


def _claude_tree_turns(tree: dict) -> list[dict]:
    messages = tree.get("chat_messages")
    if not isinstance(messages, list):
        return []
    turns = []
    for message in messages:
        if not isinstance(message, dict):
            continue
        sender = message.get("sender")
        role = "user" if sender == "human" else "assistant" if sender == "assistant" else ""
        if not role:
            continue
        text, tools = _claude_message_text(message)
        if role == "user":
            text = _clean_user(text)
            if text:
                turns.append({"role": "user", "text": text[:20000], "tools": []})
        elif text or tools:
            turns.append({"role": "assistant", "text": text[:20000], "tools": tools})
        if len(turns) >= MAX_TURNS:
            break
    return turns


def _claude_web_chats() -> list[dict]:
    items = []
    seen: set[str] = set()
    for cache in _claude_caches():
        trees = _claude_trees(cache)
        for row in _claude_list_rows(cache):
            chat_id = str(row.get("uuid") or "")
            title = _display_title(row.get("name") if isinstance(row.get("name"), str) else "")
            if chat_id in seen or not ID_RE.match(chat_id) or not title:
                continue
            seen.add(chat_id)
            tree = trees.get(chat_id) or {}
            turns = _claude_tree_turns(tree) if tree else []
            updated = row.get("updated_at") if isinstance(row.get("updated_at"), str) else ""
            items.append({
                "id": chat_id,
                "source": "claude",
                "project": "Claude",
                "title": title,
                "updated": updated,
                "turns": len(turns),
            })
    return items


def _read_claude_web(chat_id: str) -> dict | None:
    for cache in _claude_caches():
        trees = _claude_trees(cache)
        for row in _claude_list_rows(cache):
            if str(row.get("uuid") or "") != chat_id:
                continue
            title = _display_title(row.get("name") if isinstance(row.get("name"), str) else "")
            turns = _claude_tree_turns(trees.get(chat_id) or {})
            updated = row.get("updated_at") if isinstance(row.get("updated_at"), str) else ""
            return {
                "id": chat_id,
                "source": "claude",
                "project": "Claude",
                "title": title or _title(turns, ""),
                "updated": updated,
                "turns": turns,
            }
    return None


def list_chats() -> list[dict]:
    items: list[dict] = []
    seen: set[tuple[str, str]] = set()

    def add(item: dict) -> None:
        key = (item["source"], item["id"])
        if key in seen:
            return
        seen.add(key)
        items.append(item)

    for item in _ide_chats():
        add(item)
    for item in _header_chats():
        add(item)
    for item in _search_rows():
        add(item)
    for item in _cloud_repo_chats():
        add(item)
    for item in _host_chats():
        add(item)
    for item in _grok_cli_chats():
        add(item)
    for item in _molten_rows():
        add(item)
    for project, chat_id, path in _cursor_files():
        turns = parse_cursor(_read_lines(path))
        if not turns:
            continue
        title = _title(turns, "")
        if not title:
            continue
        add({
            "id": chat_id,
            "source": "cursor",
            "project": project,
            "title": title,
            "updated": _mtime(path),
            "turns": len(turns),
        })
    for project, chat_id, session in _cli_sessions():
        meta = _cli_meta(session)
        turns = _cli_turns(session)
        title = _display_title(meta.get("title") if isinstance(meta.get("title"), str) else "") or _title(turns, "")
        if not title:
            continue
        cwd = meta.get("cwd") if isinstance(meta.get("cwd"), str) else ""
        add({
            "id": chat_id,
            "source": "cursor",
            "project": Path(cwd).name if cwd else project,
            "title": title,
            "updated": _ms_iso(meta.get("updatedAtMs") or meta.get("createdAtMs")) or _mtime(session),
            "turns": len(turns),
        })
    desktop = _desktop_meta()
    claude_items: list[dict] = []
    for chat_id, (project, path) in _best_claude_files().items():
        rows = _read_lines(path)
        turns = parse_claude(rows)
        if not turns:
            continue
        index = {}
        if path.parent.name == chat_id:
            index = _index_entries(path.parent.parent).get(chat_id) or {}
        else:
            index = _index_entries(path.parent).get(chat_id) or {}
        meta = desktop.get(chat_id) or {}
        title = ""
        if isinstance(meta.get("title"), str):
            title = _display_title(meta["title"])
        if not title and isinstance(index.get("summary"), str):
            title = _display_title(index["summary"])
        if not title and isinstance(index.get("firstPrompt"), str):
            title = _display_title(index["firstPrompt"])
        if not title:
            title = _display_title(_record_title(rows)) or _title(turns, "")
        if not title:
            continue
        updated = (
            _ms_iso(meta.get("lastActivityAt") or meta.get("createdAt"))
            or (index.get("modified") if isinstance(index.get("modified"), str) else "")
            or _mtime(path)
        )
        claude_items.append({
            "id": chat_id,
            "source": "claude",
            "project": _claude_label(project, path, index, meta),
            "title": title,
            "updated": updated,
            "turns": len(turns),
            "_users": _user_texts(turns),
        })
    for item in _collapse_claude(claude_items):
        add(item)
    for item in _claude_web_chats():
        add(item)
    items.sort(key=lambda item: item.get("updated") or "", reverse=True)
    return [_public(item) for item in items]


def read_chat(source: str, chat_id: str) -> dict | None:
    if source not in ("cursor", "claude") or not ID_RE.match(chat_id):
        return None
    if source == "cursor":
        ide = _read_ide(chat_id)
        if ide and ide["turns"]:
            return ide
        located = _safe_file(source, chat_id)
        if located:
            project, path = located
            turns = parse_cursor(_read_lines(path))
            if turns:
                return {
                    "id": chat_id,
                    "source": source,
                    "project": project,
                    "title": _title(turns, ""),
                    "updated": _mtime(path),
                    "turns": turns,
                }
        for project, found_id, session in _cli_sessions():
            if found_id != chat_id:
                continue
            turns = _cli_turns(session)
            meta = _cli_meta(session)
            title = meta.get("title") if isinstance(meta.get("title"), str) else ""
            return {
                "id": chat_id,
                "source": source,
                "project": meta.get("cwd") if isinstance(meta.get("cwd"), str) else project,
                "title": _display_title(title) or _title(turns, ""),
                "updated": _ms_iso(meta.get("updatedAtMs") or meta.get("createdAtMs")) or _mtime(session),
                "turns": turns,
            }
        host = _read_host(chat_id)
        if host:
            return host
        cli = _read_grok_cli(chat_id)
        if cli:
            return cli
        molten = _read_molten(chat_id)
        if molten:
            return molten
        cached = _read_search(chat_id)
        if cached:
            return cached
        return ide
    located = _safe_file(source, chat_id)
    if not located:
        return _read_claude_web(chat_id)
    project, path = located
    rows = _read_lines(path)
    turns = parse_claude(rows)
    index = _index_entries(path.parent.parent if path.parent.name == chat_id else path.parent).get(chat_id) or {}
    meta = _desktop_meta().get(chat_id) or {}
    title = ""
    if isinstance(meta.get("title"), str):
        title = _display_title(meta["title"])
    if not title:
        title = _display_title(_record_title(rows)) or _title(turns, "")
    return {
        "id": chat_id,
        "source": source,
        "project": _claude_label(project, path, index, meta),
        "title": title,
        "updated": _ms_iso(meta.get("lastActivityAt")) or _mtime(path),
        "turns": turns,
    }
