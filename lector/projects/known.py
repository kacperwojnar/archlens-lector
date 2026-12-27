"""The projects this person works in, and a question about one of them as a whole.

Somebody who asks "how does this project work" has no message to point at, and sometimes no conversation that could be read.
What they do have is the project on this disk. It is known from the folders their conversations worked in and from the maps
they opened. A project is spoken of by a short key, never by a path that the page could make up.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import threading
import time
from pathlib import Path

from conversations import chats, find
from projects import maps
from archlens.shared import brief
from archlens.shared.seek import Look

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
        seen, found, talks = {}, {}, {}
        for chat in chats.list_chats(watching=True, quick=True):
            name = (chat["source"], chat.get("project") or "")
            if name in seen or len(seen) > 80:  # one look at each project, not one at each of hundreds of conversations
                if name in seen and name[1]:
                    talks[seen[name]].append((chat["source"] + "|" + chat["id"], chat.get("title") or ""))
                continue
            root = _folder(chats.folders_of(chat["source"], chat["id"]))
            if root:
                seen[name] = os.path.normcase(root)
                talks.setdefault(seen[name], []).append((chat["source"] + "|" + chat["id"], chat.get("title") or ""))
                found.setdefault(seen[name], {"root": root, "updated": chat.get("updated") or ""})
        for root in _opened():
            found.setdefault(os.path.normcase(root), {"root": root, "updated": ""})
        out = list(found.values())[:MOST]
        names = [os.path.basename(one["root"]) or one["root"] for one in out]
        for one, name in zip(out, names):
            one["key"], one["talks"] = key_of(one["root"]), talks.get(os.path.normcase(one["root"]), [])[:60]
            one["name"] = f"{name} ({os.path.basename(os.path.dirname(one['root']))})" if names.count(name) > 1 else name
        _list.update(at=time.monotonic(), projects=out)
        return out


def root_of(key: str) -> str:
    hit = next((one for one in projects() if one["key"] == key), None) or next((one for one in projects(True) if one["key"] == key), None)
    return hit["root"] if hit else ""


# words that any question may hold; what is left names the matter
COMMON = frozenset("""jest jako jaki jaka jakie jakich nikt ktorej ktorego ktorym ktorzy dzieje stanie zdarzy bierze kiedy gdzie dlaczego czemu ktory ktora ktore ktorych ktos cos moze mozna trzeba powinno powinien bedzie bylo byly dziala
dzialaja dzialanie robi robia zrobic uzyc uzywa uzywac wyglada wytlumacz opisz pokaz powiedz roznica roznia rozni prosto prostym przyklad przykladzie krotko dokladnie krok kroku calosc
caly cala cale tego temu przez miedzy potem przed tylko albo oraz jesli zeby zepsuc problem blad bledy kod kodu program aplikacja aplikacji system strona plik pliki dane nowy nowa duzo malo
what when where which while about does work works should could would have with from this that there their into make made show tell explain describe simple example between after before
code file files data application program system page error problem mean means need using used different difference""".split())
MEANING = re.compile(r"^\s*(?:co to(?: jest| sa| znaczy)?|czym (?:jest|sa)|co oznacza|what (?:is|are) (?:an? )?|what does .* mean)\b")
VERSUS = re.compile(r"\brozni(?:a|ca|ce)?\b|\bdiffer|\bversus\b|\bvs\b|\blepsz|\bbetter\b")  # two things side by side are more often two products than two parts
_words: dict[str, tuple[float, str]] = {}


def _told(one: dict) -> str:
    """The words that a project is told in: its own description, the names in it, and what was said while it was worked on."""
    kept_at, text = _words.get(one["root"], (-1e9, ""))
    if time.monotonic() - kept_at > 600:
        text = one["name"] + " " + brief.brief(one["root"], 26_000)
        _words[one["root"]] = (time.monotonic(), text := find.fold(text))
    return text + " " + find.fold(" ".join(title for _, title in one["talks"]))


def guess(question: str, wait: float = 1.5) -> str:
    """The key of the project whose words a question is made of, "" when it could be about anything. "How does a parcel get to
    the resident" is about the one project where parcels and residents are spoken of, and nobody should have to say so first."""
    folded = find.fold(question[:600])
    if MEANING.match(folded):
        return ""
    words = list(dict.fromkeys(word for word in re.findall(r"[a-z][a-z0-9_]{3,}", folded) if word not in COMMON))[:12]
    listed, until = projects()[:12], time.monotonic() + wait
    if len(words) < 2 or not listed:
        return ""
    find.wait_for(chats.list_chats(watching=True), wait)  # the first time their words are still being read
    said = find.said({key for one in listed for key, _ in one["talks"]}, words)
    holds: dict[str, set[str]] = {}
    for one in listed:
        told = _told(one) if one["root"] in _words or time.monotonic() < until else find.fold(one["name"])
        holds[one["key"]] = {word for word in words if find.spot(word, told) or re.search(rf"\b{word[:max(5, len(word) - 3)]}", told) or any(word in said.get(key, ()) for key, _ in one["talks"])}
    most = max(1, len(listed) // 3)
    own = {key: sum(sum(word in other for other in holds.values()) <= most for word in got) for key, got in holds.items()}
    best, *rest = sorted(own.items(), key=lambda pair: -pair[1])
    return best[0] if best[1] >= (3 if VERSUS.search(folded) else 2) and best[1] * 5 >= len(words) * 2 and (not rest or rest[0][1] < best[1]) else ""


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


chats.project_folder = root_of  # a project can stand in the place of a conversation; chats must not import this module
