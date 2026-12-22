"""Read local Cursor and Claude Code chats for the Lector page.

The page shows prompts and agent replies. Tool calls stay folded away.
Chats are read from the editor database, CLI stores, and transcript files
on this machine. Nothing is copied.
"""
from __future__ import annotations

import json
import os
import re
import sqlite3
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
    appdata = os.environ.get("APPDATA")
    if appdata:
        base = Path(appdata)
        found.extend([
            base / "Cursor" / "User" / "globalStorage" / "state.vscdb",
            base / "Grok Build" / "User" / "globalStorage" / "state.vscdb",
        ])
    found.append(Path.home() / ".config" / "Cursor" / "User" / "globalStorage" / "state.vscdb")
    found.append(Path.home() / "Library" / "Application Support" / "Cursor" / "User" / "globalStorage" / "state.vscdb")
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
        return ide
    located = _safe_file(source, chat_id)
    if not located:
        return None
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
