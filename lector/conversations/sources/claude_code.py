"""claude: the transcripts of Claude Code, in ~/.claude/projects, in the folders of the Claude app, and those brought from the cloud.

A transcript that grows is read once: only the new lines are read on each visit."""
from __future__ import annotations

import json
import os
import re
from pathlib import Path

from conversations import kept
from conversations.reading import files_lock, ms_iso, mtime, note, other_homes, own, quiet_for, remember, store_apps
from conversations.sources import Source
from conversations.turns import ID_RE, SKIP_TITLE, add_text, blocks_text, clean_user, display_title, leaf, new_reply, newest, title_of, tool_names, tool_steps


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
    candidates.extend(store_apps())
    candidates.extend([
        home / "Library" / "Application Support" / "Claude",
        home / ".config" / "Claude",
    ])
    for base in candidates:
        found.append(base / "local-agent-mode-sessions")
        found.append(base / "claude-code-sessions")
    return found
SESSION_SKIP = {"audit", "journal", "history"}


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
            self.current = new_reply()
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
            raw = content if isinstance(content, str) else blocks_text(content)
            if INTERRUPTED.match(raw.strip()):
                if self.current:
                    self.current["stopped"] = True
                self.state = "done"
                return
            text = clean_user(raw)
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
            self.current = new_reply()
            self.state = "working"
            return
        turn = self._reply(row)
        piece = blocks_text(content).strip()
        # Streaming writes one line per block. Keep later text, skip an exact repeat.
        if piece and piece not in turn["text"]:
            add_text(turn, piece)
        for name in tool_names(content):
            if name not in turn["tools"]:
                turn["tools"].append(name)
        steps = tool_steps(content)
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
        return newest(self.whole())


def parse_claude(rows: list[dict]) -> list[dict]:
    parser = ClaudeTurns()
    for row in rows:
        parser.feed(row)
    return parser.result()


def settled(state: str, quiet: float) -> str:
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
_tails: dict[str, _Tail] = {}
TAILS = 8


def _claude_transcript(path: Path) -> dict:
    """Turns and state of one transcript file; the files in use stay open for more lines."""
    with files_lock:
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


def summary(path: Path) -> dict:
    """What the list needs from a transcript, without keeping its text."""

    def make() -> dict:
        read = _claude_transcript(path)
        said = (turn["text"] for turn in read["turns"] if turn["role"] == "user" and turn.get("text"))
        read["first"] = next((line for line in (display_title(text) for text in said) if line and not SKIP_TITLE.search(line)), "")
        del read["turns"]
        return read

    empty = {"count": 0, "marks": [], "origin": frozenset(), "title": "", "first": "", "stamp": "", "asked": "", "state": "done", "begun": "", "folders": []}
    return remember("claude|" + str(path), [path], make, default=empty)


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


def desktop_files() -> list[Path]:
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


def desktop_entry(path: Path) -> dict:
    def make() -> dict:
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}

    return remember(f"desktop|{path}", [path], make, default={})


def desktop_meta() -> dict[str, dict]:
    found: dict[str, dict] = {}
    for path in desktop_files():
        data = desktop_entry(path)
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


def _claude_files() -> list[tuple[str, str, Path]]:
    found: list[tuple[str, str, Path]] = []
    seen: set[str] = set()
    for root in _project_dirs():
        try:
            projects = list(root.iterdir())
        except OSError:
            continue
        for project in projects:
            if own(project.name) or not project.is_dir():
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


def best_files() -> dict[str, tuple[str, Path]]:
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


def _claude_index(path: Path, chat_id: str) -> dict:
    folder = path.parent.parent if path.parent.name == chat_id else path.parent
    index = folder / "sessions-index.json"
    return remember("index|" + str(index), [index], lambda: _index_entries(folder)).get(chat_id) or {}


def _claude_file_item(chat_id: str, project: str, path: Path, desktop: dict) -> dict | None:
    read = summary(path)
    if not read or not read["count"]:
        return None
    index = _claude_index(path, chat_id)
    meta = desktop.get(chat_id) or {}
    title = ""
    for value in (meta.get("title"), index.get("summary"), index.get("firstPrompt"), read["title"], read["first"]):
        title = display_title(value) if isinstance(value, str) else ""
        if title:
            break
    return {
        "id": chat_id,
        "source": "claude",
        "project": remember("label|" + str(path), [path.parent], lambda: _claude_label(project, path, index, meta), default=project),
        "title": title,
        "updated": (
            read["stamp"]
            or ms_iso(meta.get("lastActivityAt") or meta.get("createdAt"))
            or (index.get("modified") if isinstance(index.get("modified"), str) else "")
            or mtime(path)
        ),
        "asked": read["asked"],
        "state": settled(read["state"], quiet_for(path)),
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


def listed() -> list[dict]:
    desktop = desktop_meta()
    items: list[dict] = []
    for chat_id, (project, path) in best_files().items():
        try:
            item = _claude_file_item(chat_id, project, path, desktop)
        except Exception as exc:
            note(f"claude|{path}#list", exc)
            continue
        if item:
            items.append(item)
    return _collapse_claude(items)


def chat_of(chat_id: str, project: str, path: Path, desktop: dict | None = None) -> dict:
    read = _claude_transcript(path)
    index = _claude_index(path, chat_id)
    meta = (desktop_meta() if desktop is None else desktop).get(chat_id) or {}
    title = display_title(meta["title"]) if isinstance(meta.get("title"), str) else ""
    return {
        "id": chat_id,
        "source": "claude",
        "project": _claude_label(project, path, index, meta),
        "title": title or display_title(read["title"]) or title_of(read["turns"], ""),
        "updated": read["stamp"] or ms_iso(meta.get("lastActivityAt")) or mtime(path),
        "asked": read["asked"],
        "state": settled(read["state"], quiet_for(path)),
        "turns": read["turns"],
        **_there(chat_id, path),
    }


def same_name(located: tuple[str, Path]) -> list[str]:
    """A session in the cloud worked on a copy. The same repository is often on this computer too: the folder with its name in
    which another conversation works, the one used last first."""
    if not _there("", located[1]):
        return []
    found: dict[str, str] = {}
    for _, path in best_files().values():
        read = summary(path)
        for folder in read["folders"]:
            if leaf(folder).lower() == located[0].lower() and Path(folder).is_dir():
                found[folder] = max(found.get(folder, ""), read["stamp"])
    return sorted(found, key=found.__getitem__, reverse=True)


def located(chat_id: str) -> tuple[str, Path] | None:
    """The project and the transcript of a conversation."""
    return best_files().get(chat_id) if ID_RE.match(chat_id) else None


def read(chat_id: str) -> dict | None:
    found = located(chat_id)
    return chat_of(chat_id, *found) if found else None


def place(chat_id: str) -> tuple[list[str], str] | None:
    found = located(chat_id)
    return (summary(found[1])["folders"] or same_name(found), summary(found[1])["begun"]) if found else None


SOURCE = Source("claude", listed, live=True, read=read, place=place)
