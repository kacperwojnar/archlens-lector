"""What was said, as the page shows it: the turns of a conversation, their steps, their titles.

Every source ends in the same turns: {"role", "text", "tools", "parts"}, where a part is a piece of text or a short step such as
"Read chats.py", never the output of a tool. Nothing here opens a file.
"""
from __future__ import annotations

import json
import re
from datetime import datetime, timedelta, timezone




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


def blocks_text(content: object) -> str:
    if isinstance(content, str):
        return content
    if not isinstance(content, list):
        return ""
    parts = []
    for block in content:
        if isinstance(block, dict) and block.get("type") == "text" and isinstance(block.get("text"), str):
            parts.append(block["text"])
    return "\n".join(parts)


def tool_names(content: object) -> list[str]:
    if not isinstance(content, list):
        return []
    names = []
    for block in content:
        if isinstance(block, dict) and block.get("type") == "tool_use" and isinstance(block.get("name"), str):
            names.append(block["name"][:80])
    return names


def short(value: object, size: int = 90) -> str:
    line = " ".join(str(value or "").split())
    return line if len(line) <= size else line[: size - 1] + "…"


def leaf(value: object) -> str:
    return re.split(r"[\\/]", str(value or "").rstrip("\\/"))[-1]


FILE_KEYS = ("file_path", "path", "target_file", "relative_workspace_path", "notebook_path", "targetFile", "filePath")
TEXT_KEYS = ("description", "title", "command", "query", "pattern", "search_term", "glob_pattern", "prompt", "url", "skill")


def step_of(name: str, data: object) -> dict:
    """One tool call as a name and the thing it touched: a file, a command, a question."""
    if isinstance(data, str):
        data = json_value(data) or ({"patch": data} if PATCH_FILE.search(data) else {})
    if not isinstance(data, dict):
        data = {}
    detail = ""
    questions = data.get("questions")
    if isinstance(questions, list) and questions and isinstance(questions[0], dict):
        detail = short(questions[0].get("question"), 300)
    if not detail:
        for key in FILE_KEYS:
            if isinstance(data.get(key), str) and data[key].strip():
                detail = short(leaf(data[key]))
                break
    if not detail:
        for key in TEXT_KEYS:
            if isinstance(data.get(key), str) and data[key].strip():
                detail = short(data[key])
                break
    shown = name.split("__")[-1] if name.startswith("mcp__") else name
    step = {"n": shown[:80], "d": detail}
    wrote = _edits(shown, data)
    if wrote:
        step["e"] = wrote
        step["d"] = detail or ", ".join(dict.fromkeys(short(leaf(edit["p"])) for edit in wrote))[:300]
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


def tool_steps(content: object) -> list[dict]:
    if not isinstance(content, list):
        return []
    return [
        step_of(block["name"], block.get("input"))
        for block in content
        if isinstance(block, dict) and block.get("type") == "tool_use" and isinstance(block.get("name"), str)
    ]


def newest(turns: list[dict]) -> list[dict]:
    """The newest turns, numbered by their place in the whole conversation."""
    for index, turn in enumerate(turns):
        turn["n"] = index
        turn.setdefault("id", f"t{index}")
    return turns[-MAX_TURNS:]


def clean_user(text: str) -> str:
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


def said_at(text: str) -> str:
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


def display_title(text: str) -> str:
    cleaned = clean_user(text) if text else ""
    line = " ".join(cleaned.split())
    if not line or line.startswith("<") or _looks_like_id(line):
        return ""
    return line if len(line) <= 90 else line[:89].rsplit(" ", 1)[0].rstrip(" ,.;:") + "…"


SKIP_TITLE = re.compile(
    r"^(?:caveat:|<command-name>|<command-message>|<local-command|<bash-input>|<bash-stdout>|"
    r"this session is being continued|\[request interrupted)",
    re.I,
)


def title_of(turns: list[dict], fallback: str) -> str:
    for turn in turns:
        if turn.get("role") == "user" and turn.get("text"):
            line = display_title(str(turn["text"]))
            if line and not SKIP_TITLE.search(line):
                return line
    shown = display_title(fallback)
    return shown


def new_reply() -> dict:
    return {"role": "assistant", "text": "", "tools": [], "parts": []}


def add_text(turn: dict, piece: str) -> None:
    turn["text"] = (turn["text"] + "\n\n" + piece).strip()
    turn["parts"].append({"t": piece})


def push_user(turns: list[dict], text: str, **more: str) -> None:
    turns.append({"role": "user", "text": text[:TEXT_MAX], "tools": [], **{k: v for k, v in more.items() if v}})


def push_reply(turns: list[dict], text: str, steps: list[dict], **more: str) -> None:
    """Add to the reply being written, or start one after a prompt."""
    if not turns or turns[-1]["role"] != "assistant":
        turns.append({**new_reply(), **{k: v for k, v in more.items() if v}})
    turn = turns[-1]
    text = text.strip()[:TEXT_MAX]
    if text:
        add_text(turn, text)
    for step in steps:
        turn["parts"].append(step)
        if step["n"] not in turn["tools"]:
            turn["tools"].append(step["n"])


def filled(turns: list[dict]) -> list[dict]:
    return newest([turn for turn in turns if turn.get("text") or turn.get("tools")])


def json_value(raw: object) -> dict | None:
    if isinstance(raw, bytes):
        raw = raw.decode("utf-8", "replace")
    if not isinstance(raw, str) or not raw.strip():
        return None
    try:
        item = json.loads(raw)
    except json.JSONDecodeError:
        return None
    return item if isinstance(item, dict) else None


def numbered(chat: dict | None) -> dict | None:
    if chat and chat["turns"] and "n" not in chat["turns"][0]:
        chat["turns"] = newest(chat["turns"])
    return chat
