"""history: the questions that are left of a conversation whose transcript Claude Code has deleted."""
from __future__ import annotations

from pathlib import Path

from conversations.reading import ms_iso, own, read_lines, remember
from conversations.sources import Source
from conversations.sources.claude_code import best_files, claude_project_roots
from conversations.turns import ID_RE, leaf, push_user, title_of


# Claude Code deletes transcripts after a month (the setting cleanupPeriodDays). Its history.jsonl keeps every question
# ever typed, so a conversation whose transcript is gone is still listed, with the questions that are left of it.
def _history_file(path: Path) -> dict[str, dict]:
    found: dict[str, dict] = {}
    for row in read_lines(path):
        chat_id, said = str(row.get("sessionId") or ""), row.get("display")
        if not ID_RE.match(chat_id) or not isinstance(said, str) or not said.strip() or said.startswith("/") and " " not in said.strip():
            continue
        session = found.setdefault(chat_id, {"project": str(row.get("project") or ""), "turns": []})
        push_user(session["turns"], said.strip(), at=ms_iso(row.get("timestamp")))
    return found


def _history_sessions() -> dict[str, dict]:
    found: dict[str, dict] = {}
    for root in claude_project_roots():
        path = root.parent / "history.jsonl"
        if path.is_file():
            found.update(remember(f"history|{path}", [path], lambda: _history_file(path), default={}))
    return found


def _history_item(chat_id: str, session: dict) -> dict:
    turns = session["turns"]
    return {
        "id": chat_id,
        "source": "claude",
        "project": leaf(session["project"]) or "Claude Code",
        "title": title_of(turns, ""),
        "updated": turns[-1].get("at") or "",
        "turns": len(turns),
        "prompts": True,
    }


def listed() -> list[dict]:
    known = set(best_files())
    return [_history_item(chat_id, session) for chat_id, session in _history_sessions().items()
            if chat_id not in known and not own(session["project"])]


def read(chat_id: str) -> dict | None:
    session = _history_sessions().get(chat_id)
    if not session:
        return None
    return {**_history_item(chat_id, session), "turns": [dict(turn) for turn in session["turns"]]}


SOURCE = Source("history", listed, live=True, read=read)
