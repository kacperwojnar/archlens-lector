"""The projects this person works in, and a question about one of them as a whole.

Somebody who asks "how does this project work" has no message to point at, and sometimes no conversation that could be read.
What they do have is the project on this disk. It is known from the folders their conversations worked in and from the maps
they opened. A project is spoken of by a short key, never by a path that the page could make up.
"""
from __future__ import annotations

import hashlib
import json
import os
import threading
import time
from pathlib import Path

import brief
import chats
import maps
from seek import Look

MOST, KEEP = 24, 45  # projects on the list, and the seconds it is good for
_lock = threading.Lock()
_list: dict = {"at": 0.0, "projects": []}


def key_of(root: str) -> str:
    return hashlib.sha256(os.path.normcase(root).encode("utf-8")).hexdigest()[:14]


def _folder(folders: list[str]) -> str:
    """The project behind these folders: the repository around one of them, or the folder itself when it has no git.
    A home folder and a disk hold everything, so they are no project."""
    root = next((root for root in map(maps._root_of, folders) if root), "")
    if root:
        return root
    home = os.path.realpath(Path.home())
    for folder in folders:
        real = os.path.realpath(folder) if os.path.isabs(folder) else ""
        if real and os.path.isdir(real) and os.path.dirname(real) != real and not (home + os.sep).startswith(real.rstrip(os.sep) + os.sep):
            return real
    return ""


def _opened() -> list[str]:
    """The projects that were opened in archlens, the last one first."""
    path = Path(os.environ.get("ARCHLENS_PROJECTS") or Path.home() / ".archlens" / "projects.json")
    try:
        got = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []
    roots = [got.get("default"), *(got.get("projects") or [])] if isinstance(got, dict) else []
    return [root for root in roots if isinstance(root, str) and root and os.path.isdir(root)]


def projects(fresh: bool = False) -> list[dict]:
    """[{key, name, root, updated}], the one worked in last first."""
    with _lock:
        if not fresh and _list["projects"] and time.monotonic() - _list["at"] < KEEP:
            return _list["projects"]
        seen, found = set(), {}
        for chat in chats.list_chats(watching=True, quick=True):
            name = (chat["source"], chat.get("project") or "")
            if name in seen or len(seen) > 80:  # one look at each project, not one at each of hundreds of conversations
                continue
            root = _folder(chats.folders_of(chat["source"], chat["id"]))
            if root:
                seen.add(name)
                found.setdefault(os.path.normcase(root), {"root": root, "updated": chat.get("updated") or ""})
        for root in _opened():
            found.setdefault(os.path.normcase(root), {"root": root, "updated": ""})
        out = list(found.values())[:MOST]
        names = [os.path.basename(one["root"]) or one["root"] for one in out]
        for one, name in zip(out, names):
            one["key"] = key_of(one["root"])
            one["name"] = f"{name} ({os.path.basename(os.path.dirname(one['root']))})" if names.count(name) > 1 else name
        _list.update(at=time.monotonic(), projects=out)
        return out


def root_of(key: str) -> str:
    hit = next((one for one in projects() if one["key"] == key), None) or next((one for one in projects(True) if one["key"] == key), None)
    return hit["root"] if hit else ""


def look(source: str, chat_id: str) -> Look | None:
    """What a model may look up for a question in this conversation; None when neither its project nor its words are here."""
    place = chats.place_of(source, chat_id)
    root = (maps.repository(place) or _folder(place["folders"])) if place else ""
    chat = chats.read_chat(source, chat_id) if place and source != "project" else None
    talk = [{"n": turn["n"] + 1, "who": "the person" if turn["role"] == "user" else "the agent", "text": turn["text"]} for turn in chat["turns"] if turn.get("text")] if chat else []
    return Look(root, talk) if root or talk else None


def about(source: str, chat_id: str, words: str = "", most: int = 26_000) -> dict:
    """What the project of a conversation is and how it hangs together; source "project" names the project itself."""
    place = chats.place_of(source, chat_id)
    root = (maps.repository(place) or _folder(place["folders"])) if place else ""
    return {"name": os.path.basename(root), "key": key_of(root), "text": brief.brief(root, most, words)} if root else {"name": "", "key": "", "text": ""}
