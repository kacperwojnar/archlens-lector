"""cursor: the transcripts that Cursor writes for its agent, in ~/.cursor/projects."""
from __future__ import annotations

import os
import re
from pathlib import Path

from conversations.reading import files_lock, memo, mtime, other_homes, own, quiet_for, read_lines, remember
from conversations.sources import Source
from conversations.turns import ID_RE, add_text, blocks_text, clean_user, filled, new_reply, newest, push_reply, push_user, said_at, step_of, title_of, tool_names, tool_steps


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
            raw = blocks_text(content)
            text = clean_user(raw)
            if text:
                push_user(turns, text, at=said_at(raw))
            current = new_reply()
        elif role == "assistant":
            if current is None:
                current = new_reply()
            piece = blocks_text(content).strip()
            if piece:
                add_text(current, piece)
            current["tools"].extend(tool_names(content))
            current["parts"].extend(tool_steps(content))
    push_assistant()
    return newest(turns)


TRANSCRIPTS = (".jsonl", ".txt")
SPEAKER = re.compile(r"^(user|assistant|tool):[ \t]*$", re.M)
ASIDE = re.compile(r"^\[(Thinking|Tool call|Tool result)\][ \t]*(.*)$")


def _transcript_turns(path: Path) -> list[dict]:
    """A transcript that Cursor wrote for its agent: a JSON on every line or, in some versions, plain text."""
    if path.suffix != ".txt":
        return parse_cursor(read_lines(path))
    parts = SPEAKER.split(path.read_text(encoding="utf-8", errors="replace"))
    turns: list[dict] = []
    for role, text in zip(parts[1::2], parts[2::2]):
        words, steps, aside = [], [], ""
        for line in text.split("\n"):
            mark = ASIDE.match(line)
            if mark:  # what it thought and what a tool gave back goes on to the next mark or to an empty line
                aside = mark[1]
                if aside == "Tool call" and mark[2]:
                    steps.append(step_of(mark[2].strip(), {}))
            elif aside and line.strip():
                continue
            else:
                aside = ""
                words.append(line)
        said = "\n".join(words).strip()
        if role == "user":
            at, said = said_at(said), clean_user(said)
            if said:
                push_user(turns, said, at=at)
        elif role == "assistant" and (said or steps):
            push_reply(turns, said, steps)
    return filled(turns)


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
        if own(project.name) or not folder.is_dir():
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


def _cursor_summary(path: Path) -> dict:
    """What the list needs from an agent transcript. It has no times, so a new prompt is dated when it shows up."""
    name = "cursor|" + str(path)

    def make() -> dict:
        with files_lock:
            before = memo.get(name)
        turns = _transcript_turns(path)
        count = turns[-1]["n"] + 1 if turns else 0
        users = sum(1 for turn in turns if turn["role"] == "user")
        old = before[1] if before else {}
        fresh = not old or users > old.get("users", 0)
        return {
            "count": count,
            "users": users,
            "title": title_of(turns, ""),
            "asked": mtime(path) if fresh else old.get("asked", ""),
            "open": bool(turns) and turns[-1]["role"] == "user",
        }

    return remember(name, [path], make)


def _cursor_state(open_prompt: bool, path: Path) -> str:
    return "working" if quiet_for(path) < (120 if open_prompt else 12) else "done"


def listed() -> list[dict]:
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
            "updated": mtime(path),
            "asked": read["asked"],
            "state": _cursor_state(read["open"], path),
            "turns": read["count"],
        })
    return items


def located(chat_id: str) -> tuple[str, Path] | None:
    """The project and the transcript of a conversation."""
    return next(((project, path) for project, found_id, path in _cursor_files() if found_id == chat_id), None) if ID_RE.match(chat_id) else None


def read(chat_id: str) -> dict | None:
    found = located(chat_id)
    if not found:
        return None
    project, path = found
    turns = _transcript_turns(path)
    return {
        "id": chat_id,
        "source": "cursor",
        "project": project,
        "title": title_of(turns, ""),
        "updated": mtime(path),
        "state": _cursor_state(turns[-1]["role"] == "user", path) if turns else "done",
        "turns": turns,
    }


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


def place(chat_id: str) -> tuple[list[str], str] | None:
    found = located(chat_id)
    return ([folder for folder in [_unslug(found[0])] if folder], "") if found else None


def files(chat_id: str) -> list[Path]:
    found = located(chat_id)
    return [found[1]] if found else []


SOURCE = Source("cursor", listed, live=True, read=read, place=place, files=files)
