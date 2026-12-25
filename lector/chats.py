"""Read local Cursor and Claude chats for the Lector page.

The page shows prompts and agent replies. Tool calls stay folded away: a turn
carries them as short steps ("Read chats.py"), never with their output.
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
import subprocess
import sys
import tempfile
import threading
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlparse
from urllib.request import url2pathname

import cursor_state
import kept

ID_RE = re.compile(r"^[A-Za-z0-9._~-]{1,160}$")
MAX_TURNS = 20_000
TEXT_MAX = 400_000  # one message; only a guard, a conversation is shown whole
EDIT_LINES = 10
EDITING = re.compile(r"edit|write|patch|replace|create_?file|delete_?file", re.I)
NOT_EDITING = re.compile(r"todo|stdin|memory|plan", re.I)
PATCH_FILE = re.compile(r"^\*\*\* (?:Add|Update|Delete) File: (.+)$", re.M)
NEW_KEYS = ("new_string", "new_str", "newString", "code_edit", "new_source", "file_text", "contents", "content", "streamingContent")
OLD_KEYS = ("old_string", "old_str", "oldString")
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


def _linux_homes() -> list[Path]:
    """The homes in the Linux systems that run inside this Windows (WSL). One that is switched off is not started for this."""
    said = subprocess.run(["wsl.exe", "--list", "--running", "--quiet"], capture_output=True, timeout=6, creationflags=0x08000000).stdout
    names = said.decode("utf-16-le" if b"\0" in said else "utf-8", "replace").replace("\ufeff", "").splitlines()
    return [home for name in map(str.strip, names) if name and not name.startswith("docker-desktop") for root in [Path(rf"\\wsl.localhost\{name}")] for home in [root / "root", *(root / "home").iterdir()]]


def _windows_homes() -> list[Path]:
    """The homes of Windows, seen from a Linux inside it."""
    if "microsoft" not in Path("/proc/version").read_text(encoding="utf-8", errors="replace").lower():
        return []
    return [home for disk in Path("/mnt").iterdir() if len(disk.name) == 1 for home in (disk / "Users").glob("*") if home.name not in ("Public", "Default", "All Users", "Default User")]


_homes: tuple[float, list[Path]] = (0.0, [])
HOMES_LOOK = 60.0


def other_homes() -> list[Path]:
    """Agents are often used on both sides of one computer, in Windows and in the Linux inside it. Each side has a home of its own."""
    global _homes
    override = os.environ.get("LECTOR_HOMES")
    if override is not None:
        return [Path(item) for item in override.split(os.pathsep) if item]
    if _isolated():
        return []
    if not _homes[0] or time.monotonic() - _homes[0] > HOMES_LOOK:
        found = []
        try:
            for home in _linux_homes() if os.name == "nt" else _windows_homes() if sys.platform == "linux" else []:
                try:
                    if any((home / name).is_dir() for name in (".claude", ".cursor", "AppData/Roaming/Cursor", ".config/Cursor")):
                        found.append(home)
                except OSError:
                    continue
        except (OSError, subprocess.SubprocessError):
            pass
        _homes = (time.monotonic(), found)
    return _homes[1]


def cursor_roots() -> list[Path]:
    return [cursor_root(), *(home / ".cursor" / "projects" for home in other_homes())]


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
    roots.extend(home / ".claude" / "projects" for home in other_homes())
    found: list[Path] = []
    seen: set[str] = set()
    for root in roots:
        key = str(root)
        if key in seen:
            continue
        seen.add(key)
        found.append(root)
    return found


def _store_apps() -> list[Path]:
    """Where the Claude app from the Microsoft Store or its installer package keeps what others keep in %APPDATA%/Claude."""
    local = os.environ.get("LOCALAPPDATA")
    try:
        return sorted((Path(local) / "Packages").glob("Claude_*/LocalCache/Roaming/Claude")) if local else []
    except OSError:
        return []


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
    candidates.extend(_store_apps())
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


def _short(value: object, size: int = 90) -> str:
    line = " ".join(str(value or "").split())
    return line if len(line) <= size else line[: size - 1] + "…"


def _leaf(value: object) -> str:
    return re.split(r"[\\/]", str(value or "").rstrip("\\/"))[-1]


FILE_KEYS = ("file_path", "path", "target_file", "relative_workspace_path", "notebook_path", "targetFile", "filePath")
TEXT_KEYS = ("description", "title", "command", "query", "pattern", "search_term", "glob_pattern", "prompt", "url", "skill")


def _step(name: str, data: object) -> dict:
    """One tool call as a name and the thing it touched: a file, a command, a question."""
    if isinstance(data, str):
        data = _json_value(data) or ({"patch": data} if PATCH_FILE.search(data) else {})
    if not isinstance(data, dict):
        data = {}
    detail = ""
    questions = data.get("questions")
    if isinstance(questions, list) and questions and isinstance(questions[0], dict):
        detail = _short(questions[0].get("question"), 300)
    if not detail:
        for key in FILE_KEYS:
            if isinstance(data.get(key), str) and data[key].strip():
                detail = _short(_leaf(data[key]))
                break
    if not detail:
        for key in TEXT_KEYS:
            if isinstance(data.get(key), str) and data[key].strip():
                detail = _short(data[key])
                break
    shown = name.split("__")[-1] if name.startswith("mcp__") else name
    step = {"n": shown[:80], "d": detail}
    wrote = _edits(shown, data)
    if wrote:
        step["e"] = wrote
        step["d"] = detail or ", ".join(dict.fromkeys(_short(_leaf(edit["p"])) for edit in wrote))[:300]
    return step


def _path_in(data: dict) -> str:
    return next((data[key].strip() for key in FILE_KEYS if isinstance(data.get(key), str) and data[key].strip()), "")


def _new_lines(new: object, old: object = "") -> list[str]:
    """The lines a person would know the edit by: those that were not there before, long enough to be found again."""
    if not isinstance(new, str):
        return []
    before = {line.strip() for line in old.splitlines()} if isinstance(old, str) else set()
    fresh = list(dict.fromkeys(line.strip() for line in new.splitlines() if len(line.strip()) > 9 and line.strip() not in before))
    step = max(1, len(fresh) // EDIT_LINES)
    return [line[:300] for line in fresh[::step]][:EDIT_LINES]


def _edits(name: str, data: dict) -> list[dict]:
    """What a tool call wrote: each file with some of its new lines. The map finds the place in the code by them.
    This stays on the server; the page never gets it (see bare)."""
    if not EDITING.search(name) or NOT_EDITING.search(name):
        return []
    patch = next((data[key] for key in ("patch", "input", "diff") if isinstance(data.get(key), str) and PATCH_FILE.search(data[key])), "")
    if patch:
        out = []
        for block in PATCH_FILE.finditer(patch):
            rest = patch[block.end():]
            stop = PATCH_FILE.search(rest)
            added = "\n".join(line[1:] for line in rest[: stop.start() if stop else None].splitlines() if line.startswith("+"))
            out.append({"p": block.group(1).strip()[:500], "l": _new_lines(added)})
        return out[:40]
    path = _path_in(data)
    if not path:
        return []
    pieces = data.get("edits") if isinstance(data.get("edits"), list) else [data]
    lines: list[str] = []
    for piece in pieces[:20]:
        if isinstance(piece, dict):
            new = next((piece[key] for key in NEW_KEYS if isinstance(piece.get(key), str)), "")
            lines += _new_lines(new, next((piece[key] for key in OLD_KEYS if isinstance(piece.get(key), str)), ""))
    return [{"p": path[:500], "l": list(dict.fromkeys(lines))[: EDIT_LINES * 2]}]


def bare(turns: list[dict]) -> list[dict]:
    """Turns as the page gets them: a step says what was touched, without the lines that were written."""
    return [
        {**turn, "parts": [{k: v for k, v in part.items() if k != "e"} for part in turn["parts"]]}
        if any("e" in part for part in turn.get("parts") or []) else turn
        for turn in turns
    ]


def _tool_steps(content: object) -> list[dict]:
    if not isinstance(content, list):
        return []
    return [
        _step(block["name"], block.get("input"))
        for block in content
        if isinstance(block, dict) and block.get("type") == "tool_use" and isinstance(block.get("name"), str)
    ]


def _window(turns: list[dict]) -> list[dict]:
    """The newest turns, numbered by their place in the whole conversation."""
    for index, turn in enumerate(turns):
        turn["n"] = index
        turn.setdefault("id", f"t{index}")
    return turns[-MAX_TURNS:]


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
    return text[:TEXT_MAX]


SAID_AT = re.compile(r"<timestamp>\s*\w+, (\w{3})\w* (\d{1,2}), (\d{4}),? (\d{1,2}:\d{2}) ?([AP]M) \(UTC([+-]\d{1,2})?(?::(\d{2}))?\)\s*</timestamp>")
MONTHS = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")


def _said_at(text: str) -> str:
    """The time that Cursor writes above a question, "" when there is none or it is written in another way."""
    found = SAID_AT.search(text)
    if not found or found[1] not in MONTHS:
        return ""
    try:
        hour, minute = map(int, found[4].split(":"))
        ahead = timedelta(hours=int(found[6] or 0), minutes=int((found[6] or "+")[0] + (found[7] or "0")))
        return datetime(int(found[3]), MONTHS.index(found[1]) + 1, int(found[2]), hour % 12 + (12 if found[5] == "PM" else 0), minute, tzinfo=timezone(ahead)).isoformat()
    except ValueError:
        return ""


def _looks_like_id(text: str) -> bool:
    return bool(UUID_RE.match(text.strip()))


def _display_title(text: str) -> str:
    cleaned = _clean_user(text) if text else ""
    line = " ".join(cleaned.split())
    if not line or line.startswith("<") or _looks_like_id(line):
        return ""
    return line if len(line) <= 90 else line[:89].rsplit(" ", 1)[0].rstrip(" ,.;:") + "…"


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


def _new_reply() -> dict:
    return {"role": "assistant", "text": "", "tools": [], "parts": []}


def _add_text(turn: dict, piece: str) -> None:
    turn["text"] = (turn["text"] + "\n\n" + piece).strip()
    turn["parts"].append({"t": piece})


def _push_user(turns: list[dict], text: str, **more: str) -> None:
    turns.append({"role": "user", "text": text[:TEXT_MAX], "tools": [], **{k: v for k, v in more.items() if v}})


def _push_reply(turns: list[dict], text: str, steps: list[dict], **more: str) -> None:
    """Add to the reply being written, or start one after a prompt."""
    if not turns or turns[-1]["role"] != "assistant":
        turns.append({**_new_reply(), **{k: v for k, v in more.items() if v}})
    turn = turns[-1]
    text = text.strip()[:TEXT_MAX]
    if text:
        _add_text(turn, text)
    for step in steps:
        turn["parts"].append(step)
        if step["n"] not in turn["tools"]:
            turn["tools"].append(step["n"])


def _filled(turns: list[dict]) -> list[dict]:
    return _window([turn for turn in turns if turn.get("text") or turn.get("tools")])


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
            raw = _blocks_text(content)
            text = _clean_user(raw)
            if text:
                _push_user(turns, text, at=_said_at(raw))
            current = _new_reply()
        elif role == "assistant":
            if current is None:
                current = _new_reply()
            piece = _blocks_text(content).strip()
            if piece:
                _add_text(current, piece)
            current["tools"].extend(_tool_names(content))
            current["parts"].extend(_tool_steps(content))
    push_assistant()
    return _window(turns)


INTERRUPTED = re.compile(r"^\[request interrupted", re.I)
ASKING = {"AskUserQuestion", "ExitPlanMode"}



def _sent_meanwhile(row: dict) -> dict:
    """What the person sent while the agent was working is kept as an attachment; as a message it reads like any other."""
    kept = row.get("attachment") if isinstance(row.get("attachment"), dict) else {}
    origin = kept.get("origin") if isinstance(kept.get("origin"), dict) else {}
    if kept.get("type") != "queued_command" or kept.get("isMeta") or kept.get("commandMode", "prompt") != "prompt" or origin.get("kind", "human") != "human":
        return {}
    return {**row, "type": "user", "message": {"role": "user", "content": kept.get("prompt")}}


ORIGIN = 24


class ClaudeTurns:
    """Turns of one Claude Code transcript, fed row by row so a growing file is read once."""

    def __init__(self) -> None:
        self.turns: list[dict] = []
        self.current: dict | None = None
        self.title = ""
        self.stamp = ""
        self.asked = ""
        self.state = "done"
        self.begun = ""
        self.folders: list[str] = []
        self.after: object = None
        self.origin: set[int] = set()  # ids and times of the first rows: a copy of a session keeps them, another session has its own

    def _reply(self, row: dict) -> dict:
        if self.current is None:
            self.current = _new_reply()
        if "id" not in self.current and isinstance(row.get("uuid"), str):
            self.current["id"] = row["uuid"]
        return self.current

    def _close(self) -> None:
        if self.current and (self.current["text"] or self.current["tools"]):
            self.turns.append(self.current)
        self.current = None

    def feed(self, row: dict) -> None:
        kind = row.get("type")
        if kind == "attachment":
            row = _sent_meanwhile(row)
            kind = row.get("type")
        if kind not in ("user", "assistant"):
            title = _row_title(row)
            if title:
                self.title = title
            return
        if row.get("isSidechain") or row.get("isMeta"):
            return
        stamp = row.get("timestamp") if isinstance(row.get("timestamp"), str) else ""
        self.stamp = stamp or self.stamp
        self.begun = self.begun or stamp
        cwd = row.get("cwd")
        if isinstance(cwd, str) and cwd and self.folders[-1:] != [cwd]:
            self.folders = [folder for folder in self.folders if folder != cwd] + [cwd]
        message = row.get("message") if isinstance(row.get("message"), dict) else {}
        content = message.get("content")
        if len(self.origin) < ORIGIN:
            self.origin.update(hash(value) for value in (row.get("uuid"), stamp, message.get("id")) if value and isinstance(value, str))
        if kind == "user":
            if isinstance(content, list) and content and all(
                isinstance(block, dict) and block.get("type") == "tool_result" for block in content
            ):
                self.state = "working"
                return
            raw = content if isinstance(content, str) else _blocks_text(content)
            if INTERRUPTED.match(raw.strip()):
                if self.current:
                    self.current["stopped"] = True
                self.state = "done"
                return
            text = _clean_user(raw)
            if not text:
                return
            self._close()
            after = row.get("parentUuid")
            if after and after == self.after and self.turns and self.turns[-1]["role"] == "user":
                self.turns.pop()  # stopped before any answer and sent again: both hang on the same message, the last one counts
            self.after = after
            turn = {"role": "user", "text": text, "tools": []}
            if isinstance(row.get("uuid"), str):
                turn["id"] = row["uuid"]
            if stamp:
                turn["at"] = stamp
            if row.get("isCompactSummary"):
                turn["kind"] = "summary"
            else:
                self.asked = stamp or self.asked
            self.turns.append(turn)
            self.current = _new_reply()
            self.state = "working"
            return
        turn = self._reply(row)
        piece = _blocks_text(content).strip()
        # Streaming writes one line per block. Keep later text, skip an exact repeat.
        if piece and piece not in turn["text"]:
            _add_text(turn, piece)
        for name in _tool_names(content):
            if name not in turn["tools"]:
                turn["tools"].append(name)
        steps = _tool_steps(content)
        turn["parts"].extend(steps)
        if stamp:
            turn["at"] = stamp
        stop = message.get("stop_reason")
        if any(step["n"] in ASKING for step in steps):
            self.state = "asks"
        elif steps or stop == "tool_use":
            self.state = "working"
        elif stop:
            self.state = "done"
        else:
            self.state = "writing" if piece else "working"

    def whole(self) -> list[dict]:
        turns = list(self.turns)
        if self.current and (self.current["text"] or self.current["tools"]):
            turns.append(self.current)
        return turns

    def result(self) -> list[dict]:
        return _window(self.whole())


def parse_claude(rows: list[dict]) -> list[dict]:
    parser = ClaudeTurns()
    for row in rows:
        parser.feed(row)
    return parser.result()


def _settled(state: str, quiet: float) -> str:
    """What the agent is doing, once the time since the last written line is known."""
    if state == "writing":
        return "working" if quiet < 45 else "done"
    if state == "working":
        return "working" if quiet < 900 else "done"
    if state == "asks":
        return "asks" if quiet < 86_400 else "done"
    return "done"


class _Tail:
    """A transcript that keeps growing: only the new lines are read on each visit."""

    def __init__(self, path: Path) -> None:
        self.path = path
        self.offset = 0
        self.key: tuple | None = None
        self.parser = ClaudeTurns()

    def read(self) -> ClaudeTurns:
        try:
            stat = self.path.stat()
        except OSError:
            return self.parser
        if self.key and (stat.st_ino != self.key[0] or stat.st_size < self.offset):
            self.offset, self.parser = 0, ClaudeTurns()
        elif self.key == (stat.st_ino, stat.st_mtime_ns, stat.st_size):
            return self.parser
        self.key = (stat.st_ino, stat.st_mtime_ns, stat.st_size)
        try:
            with self.path.open("rb") as fh:
                fh.seek(self.offset)
                data = fh.read()
        except OSError:
            return self.parser
        lines = data.split(b"\n")
        tail = lines.pop()
        for line in lines:
            self._feed(line)
        self.offset += len(data) - len(tail)
        # The last line has no newline yet: take it when it is already whole.
        if tail.strip() and self._feed(tail):
            self.offset += len(tail)
        return self.parser

    def _feed(self, line: bytes) -> bool:
        if not line.strip():
            return False
        try:
            row = json.loads(line.decode("utf-8", "replace"))
        except json.JSONDecodeError:
            return False
        if isinstance(row, dict):
            self.parser.feed(row)
        return True


_files_lock = threading.RLock()
_tails: dict[str, _Tail] = {}
_memo: dict[str, tuple[tuple, object]] = {}
TAILS = 8


def _stat_key(*paths: Path) -> tuple:
    key = []
    for path in paths:
        try:
            stat = path.stat()
            key.append((stat.st_ino, stat.st_mtime_ns, stat.st_size))
        except OSError:
            key.append(None)
    return tuple(key)


_trouble: dict[str, str] = {}  # what could not be read the last time: "source|place" -> why


def _note(name: str, exc: BaseException | None) -> None:
    if exc is None:
        _trouble.pop(name, None)
    else:
        _trouble[name] = f"{type(exc).__name__}: {exc}"[:300]


def problems() -> list[dict]:
    """Places that hold conversations and could not be read."""
    out: dict[str, dict] = {}
    for name, why in sorted(_trouble.items()):
        source, _, place = name.partition("|")
        out.setdefault(place or source, {"source": source, "place": place, "why": why})  # one broken file is one problem
    return list(out.values())


def _remember(name: str, paths: list[Path], make, default=None, age: float = 0.0):
    """The value made from these files, made again only after one of them changed (or, with age, when it is that old:
    Windows can write into a database without moving its time). When making it fails, because a program is writing
    just now or a file is damaged, what was read before stays and the failure is noted."""
    key = _stat_key(*paths)
    with _files_lock:
        known = _memo.get(name)
        if known and known[0] == key and not (age and time.monotonic() - _made.get(name, 0.0) > age):
            return known[1]
    try:
        value = make()
    except Exception as exc:  # one file never takes the others with it
        _note(name, exc)
        return known[1] if known else default
    _note(name, None)
    with _files_lock:
        _memo[name] = (key, value)
        _made[name] = time.monotonic()
    return value


_made: dict[str, float] = {}
DB_AGE = 30.0


def _sql(db: Path, table: str, query: str, args: tuple = ()) -> list[tuple]:
    """The rows of a query on one table; none when the database has no such table. Raises when it cannot be read now."""
    con = _reading(db)
    try:
        if not con.execute("SELECT 1 FROM sqlite_master WHERE name = ?", (table,)).fetchone():
            return []
        return con.execute(query, args).fetchall()
    finally:
        con.close()


def _per_db(source: str, dbs: list[Path], read) -> list[dict]:
    """What read() finds in each database, each read again only after it changed."""
    items: list[dict] = []
    for db in dbs:
        if db.is_file():
            items.extend(_remember(f"{source}|{db}", _wal(db), lambda db=db: read(db), default=[], age=DB_AGE))
    return items


def _claude_transcript(path: Path) -> dict:
    """Turns and state of one transcript file; the files in use stay open for more lines."""
    with _files_lock:
        name = str(path)
        tail = _tails.pop(name, None) or _Tail(path)
        parser = tail.read()
        _tails[name] = tail
        while len(_tails) > TAILS:
            _tails.pop(next(iter(_tails)))
        turns = [dict(turn, parts=list(turn["parts"])) if "parts" in turn else dict(turn) for turn in parser.result()]
        return {
            "turns": turns,
            "count": turns[-1]["n"] + 1 if turns else 0,
            "marks": [hash((turn["role"], turn.get("text") or "")) for turn in parser.whole()],
            "origin": frozenset(parser.origin),
            "title": parser.title,
            "stamp": parser.stamp,
            "asked": parser.asked,
            "state": parser.state,
            "begun": parser.begun,
            "folders": parser.folders[::-1],
        }


def _claude_summary(path: Path) -> dict:
    """What the list needs from a transcript, without keeping its text."""

    def make() -> dict:
        read = _claude_transcript(path)
        said = (turn["text"] for turn in read["turns"] if turn["role"] == "user" and turn.get("text"))
        read["first"] = next((line for line in (_display_title(text) for text in said) if line and not SKIP_TITLE.search(line)), "")
        del read["turns"]
        return read

    empty = {"count": 0, "marks": [], "origin": frozenset(), "title": "", "first": "", "stamp": "", "asked": "", "state": "done", "begun": "", "folders": []}
    return _remember("claude|" + str(path), [path], make, default=empty)


def _quiet(path: Path) -> float:
    try:
        return max(0.0, time.time() - path.stat().st_mtime)
    except OSError:
        return 1e9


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


def _age(iso: str) -> float:
    try:
        stamp = datetime.fromisoformat(iso.replace("Z", "+00:00"))
    except ValueError:
        return 1e9
    if stamp.tzinfo is None:
        stamp = stamp.replace(tzinfo=timezone.utc)
    return max(0.0, time.time() - stamp.timestamp())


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


def _db_uri(path: Path) -> str:
    """Read only. A file on a share (\\\\wsl.localhost\\...) has its server written as a part of the path: SQLite refuses it as a host."""
    uri = path.resolve().as_uri()
    return (uri if uri.startswith("file:///") else "file:////" + uri.removeprefix("file://")) + "?mode=ro"


class _Copied(sqlite3.Connection):
    """A database that is read from a copy; the copy goes with the connection."""
    folder = ""

    def close(self) -> None:
        super().close()
        if self.folder:
            shutil.rmtree(self.folder, ignore_errors=True)


COPY_MAX = 400 * 1024 * 1024


def _reading(path: Path) -> sqlite3.Connection:
    """The database, only to read it. One with a journal beside it (WAL) may be opened only where a file can be made next to it:
    when that is refused, a finished one is read as it lies and one in use from a copy. Raises when nothing helps."""

    def tried(where: str, **more) -> sqlite3.Connection:
        con = sqlite3.connect(where, uri=True, timeout=3, **more)
        try:
            con.execute("PRAGMA query_only=ON")
            con.execute("SELECT 1 FROM sqlite_master LIMIT 1").fetchone()
        except sqlite3.Error:
            con.close()
            raise
        return con

    try:
        return tried(_db_uri(path))
    except sqlite3.OperationalError as exc:
        if "locked" in str(exc) or "busy" in str(exc) or not path.is_file():
            raise
        journal = path.with_name(path.name + "-wal")
        try:
            waiting = journal.stat().st_size
        except OSError:
            waiting = 0
        if not waiting:
            return tried(_db_uri(path).replace("mode=ro", "immutable=1"))
        if path.stat().st_size + waiting > COPY_MAX:
            raise
        folder = tempfile.mkdtemp(prefix="lector-db-")
        try:
            for one in (path, journal):
                shutil.copyfile(one, Path(folder) / one.name)
            con = tried((Path(folder) / path.name).as_uri(), factory=_Copied)
        except (OSError, sqlite3.Error):
            shutil.rmtree(folder, ignore_errors=True)
            raise
        con.folder = folder
        return con


def _open_db(path: Path) -> sqlite3.Connection | None:
    try:
        return _reading(path)
    except (OSError, sqlite3.Error):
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


def _composer(con: sqlite3.Connection, chat_id: str) -> dict | None:
    try:
        row = con.execute("SELECT value FROM cursorDiskKV WHERE key = ?", ("composerData:" + chat_id,)).fetchone()
    except sqlite3.Error:
        return None
    return _json_value(row[0]) if row else None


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
            return [_step(name.strip(), tool.get("rawArgs") or tool.get("params"))]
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
                    bubble = _json_value(row[0])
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
            text = _clean_user(_bubble_text(bubble))
            if text:
                _push_user(turns, text, id=bubble_id, at=at)
            continue
        _push_reply(turns, _bubble_text(bubble), _bubble_steps(bubble), id=bubble_id)
        if at:
            turns[-1]["at"] = at
    turns = _filled(turns)
    root = cursor_state.packed(data.get("conversationState"))
    if root and (not any(turn["role"] == "assistant" and turn["text"] for turn in turns) or not all(found)):
        try:  # the messages are not where they used to be, but the pieces are
            return _fuller(turns, _state_turns(root, _kv_piece(con), lambda: []))
        except sqlite3.Error:
            pass
    return turns


def _entries_turns(entries: list[dict]) -> list[dict]:
    """Turns from the pieces in which the newer versions of Cursor keep a conversation."""
    turns: list[dict] = []
    for entry in entries:
        at = datetime.fromtimestamp(entry["at"] / 1000, timezone.utc).isoformat() if entry.get("at") else ""
        if entry["role"] == "user":
            text = _clean_user(entry["text"])
            if text:
                _push_user(turns, text, id=entry.get("id") or "", at=at)
            continue
        tool = entry.get("tool")
        _push_reply(turns, entry["text"], [_step(tool["name"], tool["args"])] if tool else [])
        if at:
            turns[-1]["at"] = at
    return _filled(turns)


def _message_turns(messages) -> list[dict]:
    """Turns from messages as they went to the model."""
    turns: list[dict] = []
    for message in messages:
        if message.get("role") not in ("user", "assistant"):
            continue
        text, steps = _host_message_text(message.get("content"))
        steps += _tool_steps(message.get("content"))
        if message["role"] == "user":
            at, text = _said_at(text), _clean_user(text)
            if text:
                _push_user(turns, text, at=at)
        elif text.strip() or steps:
            _push_reply(turns, text, steps)
    return _filled(turns)


def _fuller(*tries: list[dict]) -> list[dict]:
    """Of several readings of one conversation the one that holds the most of it; of two that hold as much, the earlier."""
    return max(tries, key=lambda turns: (sum(turn["role"] == "user" for turn in turns), sum(len(turn["text"]) for turn in turns)), default=[])


def _state_turns(root: bytes, piece, everything) -> list[dict]:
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
    plain = _message_turns(filter(None, (_json_value(data) for _, data in pieces if data[:1] == b"{")))
    return _fuller(told, again, sent, _entries_turns(cursor_state.loose(data for _, data in pieces)), plain)


def _kv_piece(con: sqlite3.Connection):
    """Gets a piece out of a database of the editor or of the agent host."""

    def piece(ref: bytes) -> bytes | None:
        row = con.execute("SELECT value FROM cursorDiskKV WHERE key = ?", ("agentKv:blob:" + ref.hex(),)).fetchone()
        return _bytes(row[0]) if row and row[0] is not None else None

    return piece


_composer_memo: dict[tuple[str, str], tuple[int, dict | None]] = {}  # a conversation that did not change is not parsed again


def _workspace_name(db: Path) -> str:
    """The project a database of one Cursor workspace belongs to."""
    try:
        data = json.loads((db.parent / "workspace.json").read_text(encoding="utf-8"))
        place = str(data.get("folder") or data.get("workspace") or "")
    except (OSError, ValueError, AttributeError):
        return ""
    return _leaf(url2pathname(urlparse(place).path) if place.startswith("file:") else place).removesuffix(".code-workspace")


def _ide_item(db: Path, chat_id: str, data: dict) -> dict | None:
    headers = data.get("fullConversationHeadersOnly")
    legacy = data.get("conversationMap")
    count = len(headers) if isinstance(headers, list) else 0
    count = count or (len(legacy) if isinstance(legacy, dict) else 0)
    title = _display_title(data.get("name") if isinstance(data.get("name"), str) else "")
    if not count and len(str(data.get("conversationState") or "")) > 40 or not title and count:
        con = _open_db(db)
        if con is not None:
            try:
                turns = _turns_from_composer(con, chat_id, data)
            finally:
                con.close()
            title, count = title or _title(turns, ""), len(turns)
    if not title and not count:
        return None  # a "new chat" nobody wrote in
    item = {
        "id": chat_id,
        "source": "cursor",
        "project": _workspace_name(db) or "Cursor",
        "title": title,
        "updated": _ms_iso(data.get("lastUpdatedAt") or data.get("createdAt")),
        "turns": count,
        "kind": "ide",
        "db": str(db),
    }
    if data.get("isArchived") is True:
        item["archived"] = True
    return item


def _ide_db(db: Path) -> list[dict]:
    # a range of keys uses the index; LIKE would walk through every message of a database of many gigabytes
    rows = _sql(db, "cursorDiskKV", "SELECT key, value FROM cursorDiskKV WHERE key >= 'composerData:' AND key < 'composerData;'")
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
            data = _json_value(value)
            try:
                item = _ide_item(db, chat_id, data) if data else None
            except Exception as exc:
                _note(f"ide|{db}#{chat_id}", exc)
                continue
            _composer_memo[(str(db), chat_id)] = (mark, item)
        if item:
            items.append(item)
    return items


def _ide_chats() -> list[dict]:
    return _per_db("ide", cursor_dbs(), _ide_db)


# The chat panel of Cursor before the composer kept its conversations in one entry of each workspace.
PANEL_KEY = "workbench.panel.aichat.view.aichat.chatdata"


def _panel_turns(tab: dict) -> list[dict]:
    turns: list[dict] = []
    for bubble in tab.get("bubbles") or []:
        if not isinstance(bubble, dict):
            continue
        text = next((bubble[key] for key in ("text", "rawText") if isinstance(bubble.get(key), str) and bubble[key].strip()), "")
        if bubble.get("type") == "user":
            if _clean_user(text):
                _push_user(turns, _clean_user(text))
        elif bubble.get("type") == "ai" and text:
            _push_reply(turns, text, [])
    return _filled(turns)


def _panel_tabs(db: Path) -> list[dict]:
    items = []
    for (value,) in _sql(db, "ItemTable", "SELECT value FROM ItemTable WHERE key = ?", (PANEL_KEY,)):
        data = _json_value(value) or {}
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
                "project": _workspace_name(db) or "Cursor",
                "title": _display_title(tab.get("chatTitle") if isinstance(tab.get("chatTitle"), str) else "") or _title(turns, ""),
                "updated": _ms_iso(tab.get("lastSendTime")) or _mtime(db),
                "turns": len(turns),
                "db": str(db),
            })
    return items


def _panel_chats() -> list[dict]:
    return _per_db("panel", cursor_dbs(), _panel_tabs)


def _read_panel(chat_id: str) -> dict | None:
    for item in _panel_chats():
        if item["id"] != chat_id:
            continue
        for (value,) in _sql(Path(item["db"]), "ItemTable", "SELECT value FROM ItemTable WHERE key = ?", (PANEL_KEY,)):
            for tab in (_json_value(value) or {}).get("tabs") or []:
                if isinstance(tab, dict) and str(tab.get("tabId") or "") == chat_id:
                    return {**{key: item[key] for key in ("id", "source", "project", "title", "updated")}, "turns": _panel_turns(tab)}
    return None


def _wal(db: Path) -> list[Path]:
    return [db, db.with_name(db.name + "-wal")]


def _read_ide(chat_id: str) -> dict | None:
    best = None
    for db in cursor_dbs():
        con = _open_db(db)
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
        updated = _ms_iso(data.get("lastUpdatedAt") or data.get("createdAt"))
        if best and not turns:
            continue
        best = {
            "id": chat_id,
            "source": "cursor",
            "project": _workspace_name(db) or "Cursor",
            "title": _display_title(name) or _title(turns, ""),
            "updated": updated,
            "turns": turns,
            "state": "working" if data.get("status") == "generating" and _age(updated) < 900 else "done",
        }
        if turns:
            break
    return best


def cursor_cli_root() -> Path:
    override = os.environ.get("LECTOR_CURSOR_CHATS")
    if override:
        return Path(override)
    config = os.environ.get("CURSOR_CONFIG_DIR")
    return Path(config) / "chats" if config else Path.home() / ".cursor" / "chats"


def _cli_sessions() -> list[tuple[str, str, Path]]:
    found = []
    buckets: list[Path] = []
    for root in [cursor_cli_root(), *(home / ".cursor" / "chats" for home in other_homes())]:
        try:
            buckets.extend(root.iterdir() if root.is_dir() else [])
        except OSError:
            continue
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
    """A session of the agent. Its root is named in the table meta, as JSON that is written in hex."""
    con = _reading(session / "store.db")
    try:
        if "blobs" not in _tables(con):
            return []
        root_id = ""
        if "meta" in _tables(con):
            for (value,) in con.execute("SELECT value FROM meta ORDER BY key = '0' DESC"):
                raw = _bytes(value)
                try:
                    meta = _json_value(bytes.fromhex(raw.decode("ascii"))) if raw[:1] != b"{" else _json_value(raw)
                except ValueError:
                    continue
                root_id = root_id or str((meta or {}).get("latestRootBlobId") or "")

        def piece(ref: bytes) -> bytes | None:
            row = con.execute("SELECT data FROM blobs WHERE id = ?", (ref.hex(),)).fetchone()
            return _bytes(row[0]) if row and row[0] is not None else None

        def everything() -> list[tuple[bytes, bytes]]:
            return [(hashlib.sha256(data).digest(), data) for (raw,) in con.execute("SELECT data FROM blobs ORDER BY rowid") if (data := _bytes(raw))]

        root = piece(bytes.fromhex(root_id)) if re.fullmatch(r"(?:[0-9a-fA-F]{2})+", root_id) else b""
        return _state_turns(root or b"", piece, everything)
    finally:
        con.close()


TRANSCRIPTS = (".jsonl", ".txt")
SPEAKER = re.compile(r"^(user|assistant|tool):[ \t]*$", re.M)
ASIDE = re.compile(r"^\[(Thinking|Tool call|Tool result)\][ \t]*(.*)$")


def _transcript_turns(path: Path) -> list[dict]:
    """A transcript that Cursor wrote for its agent: a JSON on every line or, in some versions, plain text."""
    if path.suffix != ".txt":
        return parse_cursor(_read_lines(path))
    parts = SPEAKER.split(path.read_text(encoding="utf-8", errors="replace"))
    turns: list[dict] = []
    for role, text in zip(parts[1::2], parts[2::2]):
        words, steps, aside = [], [], ""
        for line in text.split("\n"):
            mark = ASIDE.match(line)
            if mark:  # what it thought and what a tool gave back goes on to the next mark or to an empty line
                aside = mark[1]
                if aside == "Tool call" and mark[2]:
                    steps.append(_step(mark[2].strip(), {}))
            elif aside and line.strip():
                continue
            else:
                aside = ""
                words.append(line)
        said = "\n".join(words).strip()
        if role == "user":
            at, said = _said_at(said), _clean_user(said)
            if said:
                _push_user(turns, said, at=at)
        elif role == "assistant" and (said or steps):
            _push_reply(turns, said, steps)
    return _filled(turns)


def _cursor_files() -> list[tuple[str, str, Path]]:
    found: list[tuple[str, str, Path]] = []
    projects: list[Path] = []
    for root in cursor_roots():
        try:
            projects.extend(root.iterdir() if root.is_dir() else [])
        except OSError:
            continue
    for project in projects:
        folder = project / "agent-transcripts"
        if _own(project.name) or not folder.is_dir():
            continue
        try:
            entries = list(folder.iterdir())
        except OSError:
            continue
        for entry in entries:
            path = None
            chat_id = ""
            if entry.is_dir() and ID_RE.match(entry.name):
                candidate = next((file for file in (entry / (entry.name + end) for end in TRANSCRIPTS) if file.is_file()), None)
                if candidate:
                    path, chat_id = candidate, entry.name
            elif entry.is_file() and entry.suffix in TRANSCRIPTS and ID_RE.match(entry.stem):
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
    if kept.cloud():
        add(kept.cloud())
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


def _desktop_files() -> list[Path]:
    """The descriptions the Claude app keeps of its sessions: of Code and of Cowork."""
    found: list[Path] = []
    for root in claude_desktop_roots():
        if root.is_dir():
            for pattern in ("local_*.json", "*/local_*.json", "*/*/local_*.json"):
                try:
                    found.extend(root.glob(pattern))
                except OSError:
                    pass
    return found


def _desktop_entry(path: Path) -> dict:
    def make() -> dict:
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}

    return _remember(f"desktop|{path}", [path], make, default={})


def _desktop_meta() -> dict[str, dict]:
    found: dict[str, dict] = {}
    for path in _desktop_files():
        data = _desktop_entry(path)
        cli_id = str(data.get("cliSessionId") or "")
        if ID_RE.match(cli_id):
            found[cli_id] = data
    return found


# A session of the Claude app whose transcript is nowhere else: Cowork keeps its own record beside the description.
def _audit_turns(path: Path) -> list[dict]:
    parser = ClaudeTurns()
    for row in _read_lines(path):
        parser.feed({**row, "timestamp": row.get("timestamp") or row.get("_audit_timestamp")})
    return parser.result()


def _cowork_sessions(known: set[str]) -> list[tuple[dict, list[dict]]]:
    found: dict[str, tuple[dict, list[dict]]] = {}
    for path in _desktop_files():
        meta = _desktop_entry(path)
        cli_id = str(meta.get("cliSessionId") or "")
        chat_id = cli_id or path.stem
        if not ID_RE.match(chat_id) or chat_id in known or chat_id in found:
            continue
        audit = path.with_suffix("") / "audit.jsonl"
        turns = _remember(f"cowork|{audit}", [audit], lambda: _audit_turns(audit), default=[]) if audit.is_file() else []
        said = next((meta[key] for key in ("title", "initialMessage") if isinstance(meta.get(key), str) and meta[key].strip()), "")
        if not said and not turns:
            continue
        cwd = next((meta[key] for key in ("originCwd", "cwd") if isinstance(meta.get(key), str) and meta[key].strip()), "")
        found[chat_id] = ({
            "id": chat_id,
            "source": "claude",
            "project": _leaf(cwd) or "Claude",
            "title": _display_title(said) or _title(turns, ""),
            "updated": _ms_iso(meta.get("lastActivityAt") or meta.get("createdAt")) or _mtime(path),
            "turns": len(turns),
            **({"archived": True} if meta.get("isArchived") is True else {}),
        }, turns)
    return list(found.values())


def _cowork_chats() -> list[dict]:
    return [item for item, _ in _cowork_sessions(set(_best_claude_files()))]


def _read_cowork(chat_id: str) -> dict | None:
    for item, turns in _cowork_sessions(set()):
        if item["id"] == chat_id:
            return {**item, "turns": [dict(turn) for turn in turns]}
    return None


# Claude Code deletes transcripts after a month (the setting cleanupPeriodDays). Its history.jsonl keeps every question
# ever typed, so a conversation whose transcript is gone is still listed, with the questions that are left of it.
def _history_file(path: Path) -> dict[str, dict]:
    found: dict[str, dict] = {}
    for row in _read_lines(path):
        chat_id, said = str(row.get("sessionId") or ""), row.get("display")
        if not ID_RE.match(chat_id) or not isinstance(said, str) or not said.strip() or said.startswith("/") and " " not in said.strip():
            continue
        session = found.setdefault(chat_id, {"project": str(row.get("project") or ""), "turns": []})
        _push_user(session["turns"], said.strip(), at=_ms_iso(row.get("timestamp")))
    return found


def _history_sessions() -> dict[str, dict]:
    found: dict[str, dict] = {}
    for root in claude_project_roots():
        path = root.parent / "history.jsonl"
        if path.is_file():
            found.update(_remember(f"history|{path}", [path], lambda: _history_file(path), default={}))
    return found


def _history_item(chat_id: str, session: dict) -> dict:
    turns = session["turns"]
    return {
        "id": chat_id,
        "source": "claude",
        "project": _leaf(session["project"]) or "Claude Code",
        "title": _title(turns, ""),
        "updated": turns[-1].get("at") or "",
        "turns": len(turns),
        "prompts": True,
    }


def _history_chats() -> list[dict]:
    known = set(_best_claude_files())
    return [_history_item(chat_id, session) for chat_id, session in _history_sessions().items()
            if chat_id not in known and not _own(session["project"])]


def _read_history(chat_id: str) -> dict | None:
    session = _history_sessions().get(chat_id)
    if not session:
        return None
    return {**_history_item(chat_id, session), "turns": [dict(turn) for turn in session["turns"]]}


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


def _row_title(row: dict) -> str:
    kind = row.get("type")
    if kind not in ("ai-title", "custom-title", "summary"):
        return ""
    for key in ("aiTitle", "customTitle", "title", "summary", "text"):
        value = row.get(key)
        if isinstance(value, str) and value.strip():
            return " ".join(value.split())[:90]
    message = row.get("message") if isinstance(row.get("message"), dict) else {}
    if kind == "summary" and isinstance(message.get("content"), str) and message["content"].strip():
        return " ".join(message["content"].split())[:90]
    return ""


# serve.py runs the CLIs in folders with these names. What Lector asks for itself is not a conversation.
OWN_RE = re.compile(r"(?:lector-(?:claude|cursor)|archlens-(?:claude|cursor|draw))-[A-Za-z0-9_-]{8}$")


def _own(folder: str) -> bool:
    return bool(OWN_RE.search(folder.rstrip("/\\")))


def _claude_files() -> list[tuple[str, str, Path]]:
    found: list[tuple[str, str, Path]] = []
    seen: set[str] = set()
    for root in _project_dirs():
        try:
            projects = list(root.iterdir())
        except OSError:
            continue
        for project in projects:
            if _own(project.name) or not project.is_dir():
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


def _collapse_claude(items: list[dict]) -> list[dict]:
    """A resumed session is written into a new file that begins with a copy of the old one. Such a copy is left out.
    Two conversations in which the same words were said are two conversations: a copy also has the ids or the times of the
    old rows. Rows that carry neither are compared by their words alone."""
    ordered = sorted(items, key=lambda item: (len(item.get("_marks") or []), item.get("updated") or ""), reverse=True)
    kept: list[dict] = []
    begun: dict[int, list[tuple[list[int], frozenset]]] = {}  # by the first mark
    for item in ordered:
        marks = item.get("_marks") or []
        if marks:
            origin = item.get("_origin") or frozenset()
            if any(other[: len(marks)] == marks and (not origin or not theirs or origin & theirs) for other, theirs in begun.get(marks[0], [])):
                continue
            begun.setdefault(marks[0], []).append((marks, origin))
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


PUBLIC = ("id", "source", "project", "title", "updated", "turns", "asked", "state", "link", "bare", "behind", "archived", "prompts", "there")


def _public(item: dict) -> dict:
    return {key: item[key] for key in PUBLIC if key in item}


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
                steps.append(_step(name.strip(), block.get("args") or block.get("input")))
    return "\n".join(parts), steps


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
        piece = _kv_piece(con)
        root = piece(bytes.fromhex(root_id)) if re.fullmatch(r"[0-9a-fA-F]{64}", root_id or "") else b""
        if root and hashlib.sha256(root).hexdigest() != root_id.lower():
            root = b""

        def everything() -> list[tuple[bytes, bytes]]:
            rows = con.execute("SELECT value FROM cursorDiskKV WHERE key >= 'agentKv:blob:' AND key < 'agentKv:blob;' ORDER BY rowid")
            return [(hashlib.sha256(data).digest(), data) for (raw,) in rows if (data := _bytes(raw))]

        return _state_turns(root or b"", piece, everything)
    except sqlite3.Error:
        return []
    finally:
        con.close()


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
            seen.add(session_id)
            found.append((session, session_id, meta))
    return found


def _host_chats() -> list[dict]:
    items = []
    for session, session_id, meta in _host_sessions():
        turns = _remember(f"host|{session}", [*_wal(session / "session.sqlite"), session / "meta.json"], lambda: _host_turns(session), default=[])
        title = _display_title(meta.get("title") if isinstance(meta.get("title"), str) else "") or _title(turns, "")
        if not title and not turns:
            continue
        paths = meta.get("workspacePaths") if isinstance(meta.get("workspacePaths"), list) else []
        cwd = next((item for item in paths if isinstance(item, str) and item.strip()), "")
        items.append({
            "id": session_id,
            "source": "cursor",
            "project": _leaf(cwd) or "Cursor",
            "title": title,
            "updated": _ms_iso(meta.get("updatedAtMs") or meta.get("createdAtMs")) or _mtime(session),
            "turns": len(turns) if turns else 0,
            **({"archived": True} if meta.get("isArchived") is True else {}),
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
        history = session / "chat_history.jsonl"
        turns = _remember(f"grok|{history}", [history], lambda: _cli_history_turns(history), default=[])
        title = _grok_cli_title(meta, turns)
        if not title and not turns:
            continue
        info = meta.get("info") if isinstance(meta.get("info"), dict) else {}
        cwd = meta.get("cwd") if isinstance(meta.get("cwd"), str) else info.get("cwd") if isinstance(info.get("cwd"), str) else ""
        items.append({
            "id": session_id,
            "source": "cursor",
            "project": _leaf(cwd) or "Cursor",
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
            "project": _leaf(cwd) or "Cursor",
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
            "project": _leaf(cwd) or "Cursor",
            "title": title,
            "updated": _ms_iso(meta.get("updatedAtMs") or meta.get("createdAtMs")) or _mtime(session),
            "turns": turns,
        }
    return None


def _header_item(chat_id: str, data: dict, project: str) -> dict | None:
    """One conversation as a list of Cursor names it. Without a name and without a text there is nothing to show."""
    title = _display_title(data.get("name") if isinstance(data.get("name"), str) else "")
    if not ID_RE.match(chat_id) or chat_id.startswith("task-") or not title:
        return None
    return {
        "id": chat_id,
        "source": "cursor",
        "project": project or "Cursor",
        "title": title,
        "updated": _ms_iso(data.get("lastUpdatedAt") or data.get("createdAt")),
        "turns": 0,
        **({"archived": True} if data.get("isArchived") is True else {}),
    }


def _header_db(db: Path) -> list[dict]:
    project = _workspace_name(db)
    found: list[dict | None] = []
    columns = {str(row[1]) for row in _sql(db, "composerHeaders", "PRAGMA table_info(composerHeaders)")}
    if {"composerId", "value"} <= columns:
        for chat_id, value in _sql(db, "composerHeaders", "SELECT composerId, value FROM composerHeaders"):
            found.append(_header_item(str(chat_id), _json_value(value) or {}, project))
    for (value,) in _sql(db, "ItemTable", "SELECT value FROM ItemTable WHERE key IN ('composer.composerData', 'composer.composerHeaders')"):
        for entry in (_json_value(value) or {}).get("allComposers") or []:
            if isinstance(entry, dict):
                found.append(_header_item(str(entry.get("composerId") or ""), entry, project))
    return [item for item in found if item]


def _header_chats() -> list[dict]:
    return _per_db("header", cursor_dbs(), _header_db)


def _search_db(db: Path) -> Path:
    return db.parent / "conversation-search.db"


def _search_index(path: Path) -> list[dict]:
    rows = _sql(path, "conversations", "SELECT id, title, source, updated_at, is_archived FROM conversations")
    told: dict[str, str] = {}
    if _sql(path, "conversation_fts", "SELECT 1"):
        told = dict(_sql(path, "conversations",
                         "SELECT c.id, substr(f.body, 1, 200) FROM conversations c JOIN conversation_fts f ON f.rowid = c.fts_rowid WHERE length(f.body) > 0"))
    items = []
    for chat_id, title, source, updated, archived in rows:
        chat_id = str(chat_id or "")
        if not ID_RE.match(chat_id):
            continue
        shown = _display_title(title if isinstance(title, str) else "") or _display_title(str(told.get(chat_id) or ""))
        if not shown:
            continue
        items.append({
            "id": chat_id,
            "source": "cursor",
            "project": "Cursor",
            "title": shown,
            "updated": _ms_iso(updated),
            "turns": 1 if chat_id in told else 0,
            "kind": "cloud" if source == "cloud-cache" else "search",
            **({"archived": True} if archived else {}),
        })
    return items


def _search_rows() -> list[dict]:
    paths = []
    override = os.environ.get("LECTOR_CURSOR_SEARCH")
    if override:
        paths.append(Path(override))
    elif not _isolated():
        paths.extend(_search_db(db) for db in cursor_dbs())
    elif os.environ.get("LECTOR_CURSOR_DB"):
        paths.append(_search_db(Path(os.environ["LECTOR_CURSOR_DB"])))
    items, seen = [], set()
    for item in _per_db("search", list(dict.fromkeys(paths)), _search_index):
        if item["id"] not in seen:
            seen.add(item["id"])
            items.append(item)
    return items


def _cloud_agents(db: Path) -> list[dict]:
    items = []
    for (value,) in _sql(db, "ItemTable", "SELECT value FROM ItemTable WHERE key LIKE 'cloudAgentRepository.agents.%'"):
        raw = value.decode("utf-8", "replace") if isinstance(value, bytes) else value
        try:
            agents = json.loads(raw) if isinstance(raw, str) else None
        except json.JSONDecodeError:
            agents = None
        if not isinstance(agents, list):
            continue
        for agent in agents:
            chat_id = str(agent.get("bcId") or "") if isinstance(agent, dict) else ""
            if not ID_RE.match(chat_id):
                continue
            repo = agent.get("repoUrl") if isinstance(agent.get("repoUrl"), str) else ""
            items.append({
                "id": chat_id,
                "source": "cursor",
                "project": repo.rstrip("/").split("/")[-1] or "Cursor",
                "title": _display_title(agent.get("name") if isinstance(agent.get("name"), str) else ""),
                "updated": _ms_iso(agent.get("lastMessageActivityAtMs") or agent.get("updatedAt") or agent.get("createdAt")),
                "turns": 0,
                **({"archived": True} if agent.get("isArchived") is True else {}),
            })
    return items


def _cloud_repo_chats() -> list[dict]:
    return _per_db("cloud", cursor_dbs(), _cloud_agents)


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


def _molten_counts(con: sqlite3.Connection) -> dict[str, int]:
    """How many entries each session has, by its id."""
    try:
        if "turns" not in _tables(con):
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
    columns = {str(row[1]) for row in _sql(path, "sessions", "PRAGMA table_info(sessions)")}
    if not {"session_id", "title"} <= columns:
        return []
    rows = _sql(path, "sessions", "SELECT session_id, title, updated_at, workspace, side_chat FROM sessions")
    con = _open_db(path)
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
        shown = _display_title(title if isinstance(title, str) else "")
        if not shown and not counts.get(chat_id):
            continue
        place = workspace if isinstance(workspace, str) else ""
        items.append({
            "id": chat_id,
            "source": "cursor",
            "project": place.rstrip("/").split("/")[-1] or "Cursor",
            "title": shown,
            "updated": _ms_iso(updated),
            "turns": counts.get(chat_id, 0),
            "index": str(path),
        })
    return items


def _molten_rows() -> list[dict]:
    items, seen = [], set()
    for item in _per_db("molten", molten_indexes(), _molten_index):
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
            turns.append({"role": "user", "text": _clean_user(slot["user"])[:TEXT_MAX], "tools": []})
        agent = "\n\n".join(slot["agent"]).strip()
        if agent:
            turns.append({"role": "assistant", "text": agent[:TEXT_MAX], "tools": []})
    return turns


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
            turns.append({"role": "user", "text": _clean_user(user_text)[:TEXT_MAX], "tools": []})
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
        bases.extend(Path(local) / maker / "User Data" for maker in (
            "Microsoft/Edge", "Microsoft/Edge Beta", "Microsoft/Edge Dev", "Google/Chrome", "Google/Chrome Beta", "Google/Chrome SxS",
            "BraveSoftware/Brave-Browser", "Vivaldi", "Chromium", "Perplexity/Comet",
        ))
        bases.extend(Path(local).glob("Packages/TheBrowserCompany.Arc_*/LocalCache/Local/Arc/User Data"))
    if appdata:
        bases.extend([
            Path(appdata) / "Claude",
            Path(appdata) / "Cursor",
            Path(appdata) / "Grok Build",
            Path(appdata) / "Opera Software" / "Opera Stable",
            Path(appdata) / "Opera Software" / "Opera GX Stable",
        ])
    bases.extend(_store_apps())
    mac = Path.home() / "Library" / "Application Support"
    bases.extend(mac / name for name in ("Claude", "Google/Chrome", "Microsoft Edge", "BraveSoftware/Brave-Browser", "Arc/User Data", "Vivaldi"))
    linux = Path.home() / ".config"
    bases.extend(linux / name for name in ("Claude", "google-chrome", "chromium", "microsoft-edge", "BraveSoftware/Brave-Browser"))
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


OLD_VERSIONS = 8


def _queries(cache: dict) -> list:
    state = _plain(cache.get("clientState"))
    queries = state.get("queries") if isinstance(state, dict) else None
    return queries if isinstance(queries, list) else []


def _cache_from_store(store) -> dict:
    """What claude.ai keeps: the newest version, and from older ones that are still in the store the conversations whose
    text the newest one has dropped. The store holds the versions in the order in which they were written."""
    raw = store._raw_db
    values = raw.make_prefix(store._dbid_no, store._obj_store_id, 1)
    # the newest value first; everything else, the list of large values too, with the newest last, because there the last one counts
    raw._fetched_records.sort(key=lambda record: -record.seq if record.key.startswith(values) else record.seq)
    newest, have, older, versions = {}, set(), [], 0
    for record in store.iterate_records(bad_deserializer_data_handler=_ignore_idb_error):
        try:
            data = _plain(record.value) if record.key is not None and str(record.key.value).startswith("react-query") else None
        except Exception:
            continue
        if not isinstance(data, dict) or not data:
            continue
        if not newest:
            newest = data
            have = set(_claude_trees(data))
        else:
            for query in _queries(data):
                for chat_id in _claude_trees({"clientState": {"queries": [query]}}):
                    if chat_id not in have:
                        have.add(chat_id)
                        older.append(query)
        versions += 1
        # a large value lies in a file of its own, and the reader gives every version the newest file: nothing older there
        if versions >= OLD_VERSIONS or getattr(record, "external_value_path", None):
            break
    if not older:
        return newest
    return {**newest, "clientState": {"queries": [*_queries(newest), *older]}}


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
            except Exception as exc:
                _note(f"web|{leveldb}", exc)
                cache = cache or {}
            finally:
                if wrapper is not None:
                    try:
                        wrapper.close()
                    except Exception:
                        pass
            if cache and (_claude_list_rows(cache) or _claude_trees(cache)):
                _note(f"web|{leveldb}", None)
                return cache
    except Exception as exc:
        _note(f"web|{leveldb}", exc)
        cache = cache or {}
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    if cache and (_claude_list_rows(cache) or _claude_trees(cache)):
        return cache
    scanned = _scan_claude_files(leveldb, blob)
    if scanned:
        _note(f"web|{leveldb}", None)
        return scanned
    return cache if isinstance(cache, dict) else {}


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
        mark = {"_archived": True} if filt.get("archived") is True else {}
        data = _plain((query.get("state") or {}).get("data") if isinstance(query.get("state"), dict) else None)
        if isinstance(data, list):
            rows.extend({**item, **mark} for item in data if isinstance(item, dict))
            continue
        pages = data.get("pages") if isinstance(data, dict) else None
        if not isinstance(pages, list):
            continue
        for page in pages:
            page = _plain(page)
            chunk = page.get("data") if isinstance(page, dict) else page if isinstance(page, list) else None
            if isinstance(chunk, list):
                rows.extend({**item, **mark} for item in chunk if isinstance(item, dict))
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


def _fenced(title: str, text: str, language: str = "") -> str:
    ticks = "`" * max(3, 1 + max((len(run) for run in re.findall(r"`+", text)), default=0))
    return (f"**{title}**\n\n" if title else "") + f"{ticks}{language}\n{text}\n{ticks}"


def _claude_made(block: dict) -> str:
    """What Claude made beside the conversation, an artifact or a file, belongs to what it said."""
    data = block.get("input")
    if not isinstance(data, dict):
        return ""
    text = data.get("content") if block.get("name") == "artifacts" else data.get("file_text") if block.get("name") == "create_file" else None
    if not isinstance(text, str) or not text.strip():
        return ""
    path = str(data.get("path") or "")
    kind = str(data.get("language") or "") or {"image/svg+xml": "svg", "text/html": "html", "text/markdown": "markdown", "application/vnd.ant.react": "jsx",
                                               "application/vnd.ant.mermaid": "mermaid"}.get(str(data.get("type")), path.rsplit(".", 1)[-1] if "." in path else "")
    return _fenced(str(data.get("title") or _leaf(path) or "")[:200], text.strip(), re.sub(r"[^\w+#-]", "", kind)[:20])


def _claude_attached(message: dict) -> str:
    """Pasted text that claude.ai turned into an attachment, and the names of files and pictures."""
    out, named = [], set()
    for item in message.get("attachments") or []:
        if isinstance(item, dict):
            name = str(item.get("file_name") or "").strip()
            named.add(name)
            text = item.get("extracted_content")
            out.append((f"[{name}]\n" if name else "") + (text.strip() if isinstance(text, str) else ""))
    for item in [*(message.get("files") or []), *(message.get("files_v2") or [])]:
        name = str(item.get("file_name") or "").strip() if isinstance(item, dict) else ""
        if name and name not in named:
            named.add(name)
            out.append(f"[{name}]")
    return "\n\n".join(piece.strip() for piece in out if piece.strip())


def _claude_path(tree: dict) -> list[dict]:
    """The messages as claude.ai shows them. After an edited question or another try it keeps the older versions too; they stay out."""
    messages = [item for item in tree.get("chat_messages") or tree.get("messages") or [] if isinstance(item, dict)]
    known = {item["uuid"]: item for item in messages if isinstance(item.get("uuid"), str)}
    if not messages or not any(item.get("parent_message_uuid") in known for item in messages):
        return messages
    at, path, seen = known.get(tree.get("current_leaf_message_uuid")) or messages[-1], [], set()
    while at and at.get("uuid") not in seen:
        seen.add(at.get("uuid"))
        path.append(at)
        at = known.get(at.get("parent_message_uuid"))
    return path[::-1]


def _claude_tree_turns(tree: dict) -> list[dict]:
    turns: list[dict] = []
    for message in _claude_path(tree):
        sender = message.get("sender") or message.get("role")
        content = message.get("content")
        blocks = [block for block in content if isinstance(block, dict)] if isinstance(content, list) else []
        whole = next((value for value in (message.get("text"), content) if isinstance(value, str) and value.strip()), "")
        said = [block["text"] for block in blocks if block.get("type") == "text" and isinstance(block.get("text"), str) and block["text"].strip()]
        more = {"at": str(message.get("created_at") or "")}
        if sender in ("human", "user"):
            text = "\n\n".join(piece for piece in ("\n".join(said).strip() or whole.strip(), _claude_attached(message)) if piece)
            if text:
                _push_user(turns, text, **more)
        elif sender == "assistant":
            if not said and whole:
                _push_reply(turns, whole, [], **more)
            for block in blocks:
                if block.get("type") == "text" and isinstance(block.get("text"), str):
                    _push_reply(turns, block["text"], [], **more)
                elif block.get("type") == "tool_use" and isinstance(block.get("name"), str):
                    _push_reply(turns, _claude_made(block), [_step(block["name"], block.get("input"))], **more)
    return [turn for turn in turns if turn.get("text") or turn.get("tools")]


def claude_talk(tree: dict) -> tuple[str, str, str, list[dict]] | None:
    """(id, title, updated, turns) of one conversation of claude.ai, from the browser or from an export."""
    chat_id = str(tree.get("uuid") or tree.get("id") or "")
    turns = _claude_tree_turns(tree)
    if not ID_RE.match(chat_id) or not turns:
        return None
    title = next((tree[key] for key in ("name", "title") if isinstance(tree.get(key), str)), "")
    return chat_id, _display_title(title) or _title(turns, ""), str(tree.get("updated_at") or tree.get("created_at") or ""), turns


# claude.ai keeps the titles of all conversations in the browser, but the text only of those it had open lately, and drops it
# again after a while. What was read once stays in kept.py. Reading a store can take seconds.
WEB_LINK = "https://claude.ai/chat/"
WEB_KEPT = 400
WEB_LOOK = 20.0
_web: dict[str, dict] = {}
_web_lock = threading.Lock()
_web_dirs: tuple[float, list[Path]] = (0.0, [])


def _web_stores() -> list[Path]:
    """The stores of claude.ai in the browsers and the Claude app of this computer."""
    global _web_dirs
    override = os.environ.get("LECTOR_CLAUDE_WEB")
    if override:
        return [Path(override)]
    if not _web_dirs[0] or time.monotonic() - _web_dirs[0] > WEB_LOOK:
        _web_dirs = (time.monotonic(), _claude_idb_dirs())
    return _web_dirs[1]


def _web_key(store: Path) -> tuple:
    if store.is_file():
        return _stat_key(store)
    try:
        return _stat_key(*sorted(store.iterdir()))
    except OSError:
        return ()


def _web_store(store: Path, fresh: bool) -> dict:
    """{"rows", "turns"} of one store. It is read again only after it changed, and, unless fresh is asked for, not even then."""
    name = str(store)
    known = _web.get(name)
    if known and (not fresh or known["key"] == _web_key(store)):
        return known
    with _web_lock:
        known, key = _web.get(name), _web_key(store)
        if known and known["key"] == key:
            return known
        cache = (_claude_web_fixture() or {}) if os.environ.get("LECTOR_CLAUDE_WEB") else _read_idb_cache(store)
        rows = _claude_list_rows(cache) or (known["rows"] if known else [])
        dated = {str(row.get("uuid") or ""): row for row in rows}
        talks = []
        for chat_id, tree in _claude_trees(cache).items():
            row = dated.get(chat_id) or {}
            talk = claude_talk({**tree, "uuid": chat_id, "name": tree.get("name") or row.get("name"), "updated_at": tree.get("updated_at") or row.get("updated_at")})
            if talk:
                talks.append((talk, tree.get("is_temporary")))
        kept.keep([talk for talk, passing in talks if not passing])  # an incognito chat is not written down
        turns = {talk[0]: talk[3] for talk, _ in talks}
        older = {chat_id: read for chat_id, read in (known["turns"] if known else {}).items() if chat_id not in turns}
        while len(older) + len(turns) > WEB_KEPT and older:
            older.pop(next(iter(older)))
        # a browser that writes at this moment can hide the text, so a store without any is looked into again
        got = {"key": key if turns else None, "rows": rows, "turns": {**older, **turns}}
        _web[name] = got
        return got


def _web_all(fresh: bool) -> tuple[dict[str, dict], dict[str, list[dict]]]:
    """Every conversation once, although two browsers may know it: the newest title and the longest text."""
    rows: dict[str, dict] = {chat_id: {"uuid": chat_id, "name": head.get("title"), "updated_at": head.get("updated"), "_archived": head.get("archived")}
                             for chat_id, head in kept.listed("chat").items()}  # what the add-on for the browser says there is
    turns: dict[str, list[dict]] = {}
    for store in _web_stores():
        got = _web_store(store, fresh)
        for row in got["rows"]:
            chat_id = str(row.get("uuid") or "")
            if ID_RE.match(chat_id) and str(row.get("updated_at") or "") >= str((rows.get(chat_id) or {}).get("updated_at") or ""):
                rows[chat_id] = row
        for chat_id, read in got["turns"].items():
            if len(read) > len(turns.get(chat_id) or []):
                turns[chat_id] = read
    return rows, turns


def _web_chat(chat_id: str, row: dict, turns: list[dict], head: dict) -> dict:
    """head: what kept.py knows about the conversation. behind: since when claude.ai may have more than is known here."""
    listed = row.get("updated_at") if isinstance(row.get("updated_at"), str) else ""
    known = head.get("updated") or ""
    chat = {
        "id": chat_id,
        "source": "claude",
        "project": "Claude",
        "title": _display_title(row.get("name") if isinstance(row.get("name"), str) else "") or head.get("title") or _title(turns, ""),
        "updated": listed if kept.when(listed) >= kept.when(known) else known,
        "link": WEB_LINK + chat_id,
        "bare": not turns and not head.get("count"),
    }
    if known and kept.when(listed) - kept.when(known) > 90:
        chat["behind"] = known
    if row.get("_archived") is True:
        chat["archived"] = True
    return chat


def _claude_web_chats() -> list[dict]:
    rows, turns = _web_all(fresh=True)
    heads = kept.heads()
    items = []
    for chat_id in {**rows, **heads}:
        read, head = turns.get(chat_id) or [], heads.get(chat_id) or {}
        items.append({**_web_chat(chat_id, rows.get(chat_id) or {}, read, head), "turns": head.get("count") or len(read)})
    return items


def _read_claude_web(chat_id: str, fresh: bool = True) -> dict | None:
    """One conversation. Without fresh, text that is already known is given back at once."""
    head = kept.heads().get(chat_id) or {}
    rows, turns = _web_all(fresh=False) if not fresh else ({}, {})
    if chat_id not in turns and (fresh or not head):
        rows, turns = _web_all(fresh=True)
        head = kept.heads().get(chat_id) or {}
    if chat_id not in rows and chat_id not in turns and not head:
        return None
    read = [dict(turn) for turn in kept.turns(chat_id) or turns.get(chat_id) or []]
    return {**_web_chat(chat_id, rows.get(chat_id) or {}, read, head), "turns": read}


def _cursor_summary(path: Path) -> dict:
    """What the list needs from an agent transcript. It has no times, so a new prompt is dated when it shows up."""
    name = "cursor|" + str(path)

    def make() -> dict:
        with _files_lock:
            before = _memo.get(name)
        turns = _transcript_turns(path)
        count = turns[-1]["n"] + 1 if turns else 0
        users = sum(1 for turn in turns if turn["role"] == "user")
        old = before[1] if before else {}
        fresh = not old or users > old.get("users", 0)
        return {
            "count": count,
            "users": users,
            "title": _title(turns, ""),
            "asked": _mtime(path) if fresh else old.get("asked", ""),
            "open": bool(turns) and turns[-1]["role"] == "user",
        }

    return _remember(name, [path], make)


def _cursor_state(open_prompt: bool, path: Path) -> str:
    return "working" if _quiet(path) < (120 if open_prompt else 12) else "done"


def _cursor_file_chats() -> list[dict]:
    items = []
    for project, chat_id, path in _cursor_files():
        read = _cursor_summary(path)
        if not read or not read["count"]:
            continue
        items.append({
            "id": chat_id,
            "source": "cursor",
            "project": project,
            "title": read["title"],
            "updated": _mtime(path),
            "asked": read["asked"],
            "state": _cursor_state(read["open"], path),
            "turns": read["count"],
        })
    return items


def _cursor_cli_chats() -> list[dict]:
    items = []
    for project, chat_id, session in _cli_sessions():
        meta = _cli_meta(session)
        if isinstance(meta.get("cwd"), str) and _own(meta["cwd"]):
            continue
        turns = _remember("cli|" + str(session), _wal(session / "store.db"), lambda: _cli_turns(session), default=[])
        title = _display_title(meta.get("title") if isinstance(meta.get("title"), str) else "") or _title(turns, "")
        if not title and not turns:
            continue
        cwd = meta.get("cwd") if isinstance(meta.get("cwd"), str) else ""
        items.append({
            "id": chat_id,
            "source": "cursor",
            "project": _leaf(cwd) or project,
            "title": title,
            "updated": _ms_iso(meta.get("updatedAtMs") or meta.get("createdAtMs")) or _mtime(session),
            "turns": len(turns),
        })
    return items


def _claude_index(path: Path, chat_id: str) -> dict:
    folder = path.parent.parent if path.parent.name == chat_id else path.parent
    index = folder / "sessions-index.json"
    return _remember("index|" + str(index), [index], lambda: _index_entries(folder)).get(chat_id) or {}


def _claude_file_item(chat_id: str, project: str, path: Path, desktop: dict) -> dict | None:
    read = _claude_summary(path)
    if not read or not read["count"]:
        return None
    index = _claude_index(path, chat_id)
    meta = desktop.get(chat_id) or {}
    title = ""
    for value in (meta.get("title"), index.get("summary"), index.get("firstPrompt"), read["title"], read["first"]):
        title = _display_title(value) if isinstance(value, str) else ""
        if title:
            break
    return {
        "id": chat_id,
        "source": "claude",
        "project": _remember("label|" + str(path), [path.parent], lambda: _claude_label(project, path, index, meta), default=project),
        "title": title,
        "updated": (
            read["stamp"]
            or _ms_iso(meta.get("lastActivityAt") or meta.get("createdAt"))
            or (index.get("modified") if isinstance(index.get("modified"), str) else "")
            or _mtime(path)
        ),
        "asked": read["asked"],
        "state": _settled(read["state"], _quiet(path)),
        "turns": read["count"],
        "_marks": read["marks"],
        "_origin": read["origin"],
        **_there(chat_id, path),
        **({"archived": True} if meta.get("isArchived") is True else {}),
    }


# Sessions that run in the cloud. The add-on for the browser brings them, and cloud.py writes them down as Claude Code writes its own.
CODE_LINK = "https://claude.ai/code/"


def _there(chat_id: str, path: Path) -> dict:
    root = kept.cloud()
    return {"there": CODE_LINK + chat_id} if root and root in path.parents else {}


def _online_chats() -> list[dict]:
    """Every session in the cloud by its title, also those whose text is not here yet."""
    return [{
        "id": chat_id, "source": "claude", "project": head.get("repo") or "Claude Code", "title": _display_title(head.get("title") or ""),
        "updated": head.get("updated") or "", "turns": 0, "there": CODE_LINK + chat_id, **({"archived": True} if head.get("archived") else {}),
    } for chat_id, head in kept.listed("code").items()]


def _read_online(chat_id: str) -> dict | None:
    return next(({**item, "turns": [], "bare": True} for item in _online_chats() if item["id"] == chat_id), None)


def _claude_file_chats() -> list[dict]:
    desktop = _desktop_meta()
    items: list[dict] = []
    for chat_id, (project, path) in _best_claude_files().items():
        try:
            item = _claude_file_item(chat_id, project, path, desktop)
        except Exception as exc:
            _note(f"claude|{path}#list", exc)
            continue
        if item:
            items.append(item)
    return _collapse_claude(items)


# Where chats come from, in the order that wins when two places hold the same chat.
# "live" ones are plain files or one database and are cheap to look at again; the rest are
# databases and caches that are read again only after they changed, and can take seconds then.
GROUPS = (
    ("ide", _ide_chats, True),
    ("header", _header_chats, False),
    ("search", _search_rows, False),
    ("cloud", _cloud_repo_chats, False),
    ("host", _host_chats, True),
    ("grok", _grok_cli_chats, True),
    ("molten", _molten_rows, False),
    ("panel", _panel_chats, False),
    ("cursor", _cursor_file_chats, True),
    ("cli", _cursor_cli_chats, True),
    ("claude", _claude_file_chats, True),
    ("online", _online_chats, True),
    ("cowork", _cowork_chats, True),
    ("web", _claude_web_chats, False),
    ("history", _history_chats, True),
)
FIRST = ("claude", "cursor", "cli", "host", "grok", "cowork", "history", "ide")  # what a waiting page sees soonest
REST = 5.0  # a slow source is looked at again this often; reading it costs little while nothing changed
_groups_lock = threading.Lock()
_groups: dict[str, tuple[float, float, list[dict]]] = {}
_group_locks: dict[str, threading.Lock] = {}


def _group(name: str, make, live: bool, watching: bool, quick: bool) -> list[dict]:
    """One source of chats. While someone is watching, a source is read again only after resting
    for ten times as long as the last read took, so a large store never keeps the disk busy.
    A source that fails keeps what it had, and never takes the others with it."""
    with _groups_lock:
        known = _groups.get(name)
        lock = _group_locks.setdefault(name, threading.Lock())
    if watching and known:
        rest = max(1.0, known[1] * 10) if live else max(REST, known[1] * 10)
        if time.monotonic() - known[0] < rest:
            return known[2]
    if quick and not live:
        return known[2] if known else []
    asked = time.monotonic()
    with lock:  # one reader at a time: whoever comes meanwhile takes what that one read
        with _groups_lock:
            known = _groups.get(name)
        if watching and known and known[0] >= asked:
            return known[2]
        begun = time.monotonic()
        try:
            rows = make()
            _note(name, None)
        except Exception as exc:
            _note(name, exc)
            rows = known[2] if known else []
        ended = time.monotonic()
        with _groups_lock:
            _groups[name] = (ended, ended - begun, rows)
    return rows


def look_again(name: str) -> None:
    """The next list reads this source at once."""
    with _groups_lock:
        _groups.pop(name, None)


def _together(found_by: dict[str, list[dict]]) -> list[dict]:
    """Every chat once, newest first."""
    found: dict[tuple[str, str], dict] = {}
    for name, _, _ in GROUPS:
        for item in found_by.get(name) or []:
            key = (item["source"], item["id"])
            known = found.get(key)
            if known is None:
                found[key] = item
                continue
            better = item if not known.get("turns") and item.get("turns") else known
            merged = dict(better)
            if better is item:
                # one place knew only the title; the place with the text also knows the project and what the agent does
                merged["updated"] = max(known.get("updated") or "", item.get("updated") or "")
            merged["title"] = known.get("title") or item.get("title") or ""
            for more in ("archived", "there"):
                if known.get(more) or item.get(more):
                    merged[more] = known.get(more) or item.get(more)
            found[key] = merged
    items = sorted(found.values(), key=lambda item: item.get("updated") or "", reverse=True)
    return [_public(item if item.get("turns") else {**item, "bare": True}) for item in items]


def list_chats(watching: bool = False, quick: bool = False, each=None) -> list[dict]:
    """Every chat, newest first. watching: reuse what was read a moment ago. quick: leave out sources
    that take seconds, unless they are already known. each: called with what is there so far, as sources are read."""
    found_by: dict[str, list[dict]] = {}
    order = sorted(GROUPS, key=lambda group: FIRST.index(group[0]) if group[0] in FIRST else len(FIRST))
    for number, (name, make, live) in enumerate(order):
        found_by[name] = _group(name, make, live, watching, quick)
        if each and number + 1 < len(order):
            later = order[number + 1]
            sofar = _together(found_by)
            if sofar or not later[2]:  # nothing yet: the page is told when the quick sources are through
                each(sofar)
    return _together(found_by)


def report() -> list[dict]:
    """How many chats each source gives, and what could not be read there. For the person and for finding faults:
    counts and places only, nothing of what was said."""
    return [
        {"source": name, "found": len(_group(name, make, live, False, False)),
         "problems": [{"place": key.partition("|")[2], "why": why} for key, why in sorted(_trouble.items()) if key.partition("|")[0] == name]}
        for name, make, live in GROUPS
    ]


def _read_transcript(chat_id: str) -> dict | None:
    located = _safe_file("cursor", chat_id)
    if not located:
        return None
    project, path = located
    turns = _transcript_turns(path)
    return {
        "id": chat_id,
        "source": "cursor",
        "project": project,
        "title": _title(turns, ""),
        "updated": _mtime(path),
        "state": _cursor_state(turns[-1]["role"] == "user", path) if turns else "done",
        "turns": turns,
    }


def _read_cli(chat_id: str) -> dict | None:
    best = None
    for project, found_id, session in _cli_sessions():
        if found_id != chat_id:
            continue
        turns = _cli_turns(session)
        meta = _cli_meta(session)
        cwd = meta.get("cwd") if isinstance(meta.get("cwd"), str) else ""
        if best and not turns:
            continue
        best = {
            "id": chat_id,
            "source": "cursor",
            "project": _leaf(cwd) or project,
            "title": _display_title(meta.get("title") if isinstance(meta.get("title"), str) else "") or _title(turns, ""),
            "updated": _ms_iso(meta.get("updatedAtMs") or meta.get("createdAtMs")) or _mtime(session),
            "turns": turns,
        }
        if turns:
            break
    return best


CURSOR_READERS = ("_read_ide", "_read_transcript", "_read_cli", "_read_host", "_read_grok_cli", "_read_molten", "_read_panel", "_read_search")


def _read_cursor(chat_id: str) -> dict | None:
    """A conversation lies in one or more of several places. The first that has the replies too is taken; a place that has only
    the questions, only a name or cannot be read just now does not stand in the way of the others."""
    best = None
    for name in CURSOR_READERS:
        try:
            chat = globals()[name](chat_id)
        except Exception as exc:
            _note(name + "|" + chat_id, exc)
            continue
        _note(name + "|" + chat_id, None)
        if not chat:
            continue
        if any(turn["role"] == "assistant" and turn.get("text") for turn in chat["turns"]):
            if best:
                chat["title"] = best["title"] or chat["title"]
            return chat
        if best is None or len(chat["turns"]) > len(best["turns"]):
            chat["title"] = (best or chat)["title"] or chat["title"]
            best = chat
    return best


def _read_claude(chat_id: str) -> dict | None:
    located = _safe_file("claude", chat_id)
    if not located:
        web = _read_claude_web(chat_id)
        if web and web["turns"]:
            return web
        return _read_cowork(chat_id) or _read_history(chat_id) or web or _read_online(chat_id)
    project, path = located
    return _claude_chat(chat_id, project, path)


def _claude_chat(chat_id: str, project: str, path: Path, desktop: dict | None = None) -> dict:
    read = _claude_transcript(path)
    index = _claude_index(path, chat_id)
    meta = (_desktop_meta() if desktop is None else desktop).get(chat_id) or {}
    title = _display_title(meta["title"]) if isinstance(meta.get("title"), str) else ""
    return {
        "id": chat_id,
        "source": "claude",
        "project": _claude_label(project, path, index, meta),
        "title": title or _display_title(read["title"]) or _title(read["turns"], ""),
        "updated": read["stamp"] or _ms_iso(meta.get("lastActivityAt")) or _mtime(path),
        "asked": read["asked"],
        "state": _settled(read["state"], _quiet(path)),
        "turns": read["turns"],
        **_there(chat_id, path),
    }


def _project(key: str) -> str:
    """The folder of a project that is asked about without a conversation."""
    import known  # noqa: PLC0415  (it needs this module itself)

    return known.root_of(key)


def read_chat(source: str, chat_id: str) -> dict | None:
    if source == "project":
        root = _project(chat_id) if ID_RE.match(chat_id) else ""
        return {"id": chat_id, "source": source, "project": _leaf(root), "title": _leaf(root), "updated": "", "state": "done", "turns": []} if root else None
    if source not in ("cursor", "claude") or not ID_RE.match(chat_id):
        return None
    return _numbered(_read_claude(chat_id) if source == "claude" else _read_cursor(chat_id))


def _numbered(chat: dict | None) -> dict | None:
    if chat and chat["turns"] and "n" not in chat["turns"][0]:
        chat["turns"] = _window(chat["turns"])
    return chat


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


def _unslug(slug: str) -> str:
    """The folder whose path Cursor wrote as one name, with a dash for everything that is not a letter or a digit."""
    want = re.sub(r"[^A-Za-z0-9]+", "-", slug).strip("-").lower()

    def walk(folder: Path, rest: str, deep: int) -> str:
        if not rest:
            return str(folder)
        if deep > 14:
            return ""
        try:
            names = [entry for entry in os.scandir(folder) if entry.is_dir()]
        except OSError:
            return ""
        for entry in sorted(names, key=lambda item: -len(item.name)):
            part = re.sub(r"[^A-Za-z0-9]+", "-", entry.name).strip("-").lower()
            if part and (rest == part or rest.startswith(part + "-")):
                got = walk(Path(entry.path), rest[len(part) + 1:], deep + 1)
                if got:
                    return got
        return ""

    drive = re.match(r"^([a-z])-(.+)$", want) if os.name == "nt" else None
    return walk(Path(drive.group(1) + ":\\"), drive.group(2), 0) if drive else walk(Path("/"), want, 0)


def _cursor_place(chat_id: str) -> tuple[list[str], str]:
    for db in cursor_dbs():
        con = _open_db(db)
        if con is None:
            continue
        try:
            data = _composer(con, chat_id)
        finally:
            con.close()
        if data:
            return [_disk_path(text) for text in _uris(data, [])], _ms_iso(data.get("createdAt"))
    located = _safe_file("cursor", chat_id)
    if located:
        return [folder for folder in [_unslug(located[0])] if folder], ""
    for _, found_id, session in _cli_sessions():
        if found_id == chat_id:
            meta = _cli_meta(session)
            return [meta["cwd"]] if isinstance(meta.get("cwd"), str) else [], _ms_iso(meta.get("createdAtMs"))
    for _, found_id, meta in _host_sessions():
        if found_id == chat_id:
            paths = meta.get("workspacePaths") if isinstance(meta.get("workspacePaths"), list) else []
            return [path for path in paths if isinstance(path, str)], _ms_iso(meta.get("createdAtMs"))
    for _, found_id, meta in _grok_cli_sessions():
        if found_id == chat_id:
            info = meta.get("info") if isinstance(meta.get("info"), dict) else {}
            return [path for path in (meta.get("cwd"), info.get("cwd")) if isinstance(path, str)], ""
    return [], ""


def _same_name(located: tuple[str, Path]) -> list[str]:
    """A session in the cloud worked on a copy. The same repository is often on this computer too: the folder with its name in
    which another conversation works, the one used last first."""
    if not _there("", located[1]):
        return []
    found: dict[str, str] = {}
    for _, path in _best_claude_files().values():
        read = _claude_summary(path)
        for folder in read["folders"]:
            if _leaf(folder).lower() == located[0].lower() and Path(folder).is_dir():
                found[folder] = max(found.get(folder, ""), read["stamp"])
    return sorted(found, key=found.__getitem__, reverse=True)


def folders_of(source: str, chat_id: str) -> list[str]:
    """The folders a conversation was started in, without reading what was said."""
    if source == "project":
        return [_project(chat_id)]
    if source != "claude":
        return _cursor_place(chat_id)[0]
    located = _safe_file("claude", chat_id)
    return (_claude_summary(located[1])["folders"] or _same_name(located)) if located else []


def place_of(source: str, chat_id: str) -> dict | None:
    """Where on this disk a conversation works and when: the folders it was started in, newest first, and its edits by turn."""
    if source == "project":
        root = _project(chat_id) if ID_RE.match(chat_id) else ""
        return {"folders": [root], "begun": "", "updated": "", "state": "", "edits": {}} if root else None
    chat = read_chat(source, chat_id)
    if not chat:
        return None
    folders, begun = [], ""
    if source == "claude":
        located = _safe_file("claude", chat_id)
        if located:
            read = _claude_summary(located[1])
            folders, begun = read["folders"] or _same_name(located), read["begun"]
    else:
        folders, begun = _cursor_place(chat_id)
    edits = {
        turn["id"]: [edit for part in turn.get("parts") or [] for edit in part.get("e") or []]
        for turn in chat["turns"]
    }
    return {
        "folders": folders,
        "begun": begun or next((turn["at"] for turn in chat["turns"] if turn.get("at")), ""),
        "updated": chat.get("updated") or "",
        "state": chat.get("state") or "",
        "edits": {turn: wrote for turn, wrote in edits.items() if wrote},
    }


class Watch:
    """One open conversation. read() gives it back only when something in it has changed."""

    def __init__(self, source: str, chat_id: str) -> None:
        self.source = source
        self.id = chat_id
        self.key: tuple | None = None
        self.cost = 0.0
        self.at = 0.0
        self.claude: tuple[str, Path] | None = None
        self.desktop: dict = {}
        self.paths: list[Path] = []
        self.web = False
        if source == "claude" and ID_RE.match(chat_id):
            self.claude = _safe_file("claude", chat_id)
            self.desktop = _desktop_meta() if self.claude else {}
            self.paths = [self.claude[1]] if self.claude else []
            self.web = not self.claude  # claude.ai, or a session of the Claude app or of the history without a transcript
            if self.web:
                self.paths = [path.with_suffix("") / "audit.jsonl" for path in _desktop_files()
                              if chat_id in (path.stem, _desktop_entry(path).get("cliSessionId"))]
        elif source == "cursor" and ID_RE.match(chat_id):
            self.paths = self._cursor_paths(chat_id)

    @staticmethod
    def _cursor_paths(chat_id: str) -> list[Path]:
        """Every place that holds something of it: one can have the name and another one the words."""
        paths: list[Path] = []
        for db in cursor_dbs():
            con = _open_db(db)
            if con is None:
                continue
            try:
                if _composer(con, chat_id):
                    paths += _wal(db)
            finally:
                con.close()
        located = _safe_file("cursor", chat_id)
        if located:
            paths.append(located[1])
        for _, found_id, session in _cli_sessions():
            if found_id == chat_id:
                paths += [*_wal(session / "store.db"), session / "meta.json"]
        for session, found_id, _ in _host_sessions():
            if found_id == chat_id:
                paths += [*_wal(session / "session.sqlite"), session / "meta.json"]
        for session, found_id, _ in _grok_cli_sessions():
            if found_id == chat_id:
                paths.append(session / "chat_history.jsonl")
        return paths

    def read(self) -> dict | None:
        key = (*map(_web_key, _web_stores()), kept.stamp(), *_stat_key(*self.paths)) if self.web else _stat_key(*self.paths)
        if self.key is not None and (key == self.key or time.monotonic() - self.at < self.cost * 6):
            return None
        begun = time.monotonic()
        if self.claude:
            chat = _claude_chat(self.id, *self.claude, desktop=self.desktop)
        elif self.web and self.key is None:  # first what is known, then what is on the disk now
            known = _read_claude_web(self.id, fresh=False)
            chat, key = _numbered(known if known and known["turns"] else read_chat(self.source, self.id)), ("known",)
        else:
            chat = read_chat(self.source, self.id)
        self.at = time.monotonic()
        self.cost = self.at - begun
        self.key = key
        return chat

    def state(self) -> str:
        """The agent can also finish by falling silent, which changes no file."""
        if self.claude:
            return _settled(_claude_summary(self.claude[1])["state"], _quiet(self.claude[1]))
        if not self.web and len(self.paths) == 1 and self.paths[0].suffix == ".jsonl":
            return "working" if _quiet(self.paths[0]) < 12 else "done"
        return ""


def _places() -> list[str]:
    """Where this computer was looked at, only what is there."""
    places = [*cursor_dbs(), *molten_indexes(), *claude_project_roots(), *claude_desktop_roots(), *cursor_roots(), cursor_cli_root(), *([kept.cloud()] if kept.cloud() else []), *_web_stores()]
    return [str(path) for path in dict.fromkeys(places) if path.exists()]


if __name__ == "__main__":  # python lector/chats.py: how many conversations are found, and where. No text of any of them.
    began = time.monotonic()
    for row in report():
        print(f"{row['source']:8} {row['found']:6}")
        for trouble in row["problems"]:
            print(f"         could not read {trouble['place'] or row['source']}: {trouble['why']}")
    print(f"all      {len(list_chats()):6}   ({time.monotonic() - began:.1f} s)")
    print("looked at:")
    for place in _places():
        print("  " + place)
