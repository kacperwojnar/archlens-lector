"""The conversations with agents that are on this computer: the list of them, one of them, and where it worked.

The page shows prompts and agent replies. Tool calls stay folded away: a turn carries them as short steps ("Read chats.py"), never with
their output. Each place where conversations are kept has a file in sources/; here they are put together. Nothing is written back.
"""
from __future__ import annotations

import threading
import time
from collections.abc import Callable
from pathlib import Path

from conversations import kept
from conversations.reading import note, quiet_for, stat_key, trouble
from conversations.sources import Source, claude_code, claude_cowork, claude_history, claude_online, claude_web, cursor_cli, cursor_cloud, cursor_files, cursor_header, cursor_ide, cursor_panel, cursor_search, grok_cli, grok_host, molten
from conversations.sources.cursor_common import cursor_dbs
from conversations.turns import ID_RE, leaf, numbered

# The folder of a project that is asked about without a conversation, by its key. Which projects there are is known in projects/known.py,
# which needs this module; so it puts its answer here, and nothing here imports it.
project_folder: Callable[[str], str] = lambda key: ""  # noqa: E731

PUBLIC = ("id", "source", "project", "title", "updated", "turns", "asked", "state", "link", "bare", "behind", "archived", "prompts", "there")

# In the order that wins when two places hold the same chat.
GROUPS = (cursor_ide.SOURCE, cursor_header.SOURCE, cursor_search.SOURCE, cursor_cloud.SOURCE, grok_host.SOURCE, grok_cli.SOURCE, molten.SOURCE, cursor_panel.SOURCE, cursor_files.SOURCE, cursor_cli.SOURCE,
          claude_code.SOURCE, claude_online.SOURCE, claude_cowork.SOURCE, claude_web.SOURCE, claude_history.SOURCE)
# In the order in which the words of one conversation are looked for, each with the name under which the page is told that it could not be read.
CURSOR = (("_read_ide", cursor_ide.SOURCE), ("_read_transcript", cursor_files.SOURCE), ("_read_cli", cursor_cli.SOURCE), ("_read_host", grok_host.SOURCE), ("_read_grok_cli", grok_cli.SOURCE),
          ("_read_molten", molten.SOURCE), ("_read_panel", cursor_panel.SOURCE), ("_read_search", cursor_search.SOURCE))
FIRST = ("claude", "cursor", "cli", "host", "grok", "cowork", "history", "ide")  # what a waiting page sees soonest
REST = 5.0  # a slow source is looked at again this often; reading it costs little while nothing changed
_groups_lock = threading.Lock()
_groups: dict[str, tuple[float, float, list[dict]]] = {}
_group_locks: dict[str, threading.Lock] = {}


def _public(item: dict) -> dict:
    return {key: item[key] for key in PUBLIC if key in item}


def _group(source: Source, watching: bool, quick: bool) -> list[dict]:
    """One source of chats. While someone is watching, a source is read again only after resting
    for ten times as long as the last read took, so a large store never keeps the disk busy.
    A source that fails keeps what it had, and never takes the others with it."""
    name, live = source.name, source.live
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
            rows = source.listed()
            note(name, None)
        except Exception as exc:
            note(name, exc)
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
    for source in GROUPS:
        for item in found_by.get(source.name) or []:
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
    order = sorted(GROUPS, key=lambda source: FIRST.index(source.name) if source.name in FIRST else len(FIRST))
    for number, source in enumerate(order):
        found_by[source.name] = _group(source, watching, quick)
        if each and number + 1 < len(order):
            later = order[number + 1]
            sofar = _together(found_by)
            if sofar or not later.live:  # nothing yet: the page is told when the quick sources are through
                each(sofar)
    return _together(found_by)


def report() -> list[dict]:
    """How many chats each source gives, and what could not be read there. For the person and for finding faults:
    counts and places only, nothing of what was said."""
    return [
        {"source": source.name, "found": len(_group(source, False, False)),
         "problems": [{"place": key.partition("|")[2], "why": why} for key, why in sorted(trouble.items()) if key.partition("|")[0] == source.name]}
        for source in GROUPS
    ]


def _read_cursor(chat_id: str) -> dict | None:
    """A conversation lies in one or more of several places. The first that has the replies too is taken; a place that has only
    the questions, only a name or cannot be read just now does not stand in the way of the others."""
    best = None
    for name, source in CURSOR:
        try:
            chat = source.read(chat_id)
        except Exception as exc:
            note(name + "|" + chat_id, exc)
            continue
        note(name + "|" + chat_id, None)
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
    found = claude_code.located(chat_id)
    if found:
        return claude_code.chat_of(chat_id, *found)
    web = claude_web.read(chat_id)
    if web and web["turns"]:
        return web
    return claude_cowork.read(chat_id) or claude_history.read(chat_id) or web or claude_online.read(chat_id)


def read_chat(source: str, chat_id: str) -> dict | None:
    if source == "project":
        root = project_folder(chat_id) if ID_RE.match(chat_id) else ""
        return {"id": chat_id, "source": source, "project": leaf(root), "title": leaf(root), "updated": "", "state": "done", "turns": []} if root else None
    if source not in ("cursor", "claude") or not ID_RE.match(chat_id):
        return None
    return numbered(_read_claude(chat_id) if source == "claude" else _read_cursor(chat_id))


def _place(source: str, chat_id: str) -> tuple[list[str], str]:
    """The folders a conversation was started in, newest first, and when it began, as far as they are known."""
    for one in [claude_code.SOURCE] if source == "claude" else [one for _, one in CURSOR if one.place]:
        found = one.place(chat_id)
        if found:
            return found
    return [], ""


def folders_of(source: str, chat_id: str) -> list[str]:
    """The folders a conversation was started in, without reading what was said."""
    return [project_folder(chat_id)] if source == "project" else _place(source, chat_id)[0]


def place_of(source: str, chat_id: str) -> dict | None:
    """Where on this disk a conversation works and when: the folders it was started in, newest first, and its edits by turn."""
    if source == "project":
        root = project_folder(chat_id) if ID_RE.match(chat_id) else ""
        return {"folders": [root], "begun": "", "updated": "", "state": "", "edits": {}} if root else None
    chat = read_chat(source, chat_id)
    if not chat:
        return None
    folders, begun = _place(source, chat_id)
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
            self.claude = claude_code.located(chat_id)
            self.desktop = claude_code.desktop_meta() if self.claude else {}
            self.paths = [self.claude[1]] if self.claude else []
            self.web = not self.claude  # claude.ai, or a session of the Claude app or of the history without a transcript
            if self.web:
                self.paths = [path.with_suffix("") / "audit.jsonl" for path in claude_code.desktop_files()
                              if chat_id in (path.stem, claude_code.desktop_entry(path).get("cliSessionId"))]
        elif source == "cursor" and ID_RE.match(chat_id):
            self.paths = [path for _, one in CURSOR if one.files for path in one.files(chat_id)]  # every place that holds something of it: one can have the name and another one the words

    def read(self) -> dict | None:
        key = (*map(claude_web.web_key, claude_web.web_stores()), kept.stamp(), *stat_key(*self.paths)) if self.web else stat_key(*self.paths)
        if self.key is not None and (key == self.key or time.monotonic() - self.at < self.cost * 6):
            return None
        begun = time.monotonic()
        if self.claude:
            chat = claude_code.chat_of(self.id, *self.claude, desktop=self.desktop)
        elif self.web and self.key is None:  # first what is known, then what is on the disk now
            known = claude_web.read(self.id, fresh=False)
            chat, key = numbered(known if known and known["turns"] else read_chat(self.source, self.id)), ("known",)
        else:
            chat = read_chat(self.source, self.id)
        self.at = time.monotonic()
        self.cost = self.at - begun
        self.key = key
        return chat

    def state(self) -> str:
        """The agent can also finish by falling silent, which changes no file."""
        if self.claude:
            return claude_code.settled(claude_code.summary(self.claude[1])["state"], quiet_for(self.claude[1]))
        if not self.web and len(self.paths) == 1 and self.paths[0].suffix == ".jsonl":
            return "working" if quiet_for(self.paths[0]) < 12 else "done"
        return ""


def _places() -> list[str]:
    """Where this computer was looked at, only what is there."""
    places = [*cursor_dbs(), *molten.molten_indexes(), *claude_code.claude_project_roots(), *claude_code.claude_desktop_roots(), *cursor_files.cursor_roots(), cursor_cli.cursor_cli_root(), *([kept.cloud()] if kept.cloud() else []), *claude_web.web_stores()]
    return [str(path) for path in dict.fromkeys(places) if path.exists()]
