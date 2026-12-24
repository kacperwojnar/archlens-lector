"""The map beside the conversation: archlens, opened on the repository in which the open conversation works.

Lector asks where a conversation works and gets the address of a map of that repository. The map is the whole archlens
app, served from /map/<key>/, so the page, the agent that draws and Lector's narrator all look at the same drawing.
Only repositories that a conversation on this computer works in can be opened.
"""
from __future__ import annotations

import hashlib
import importlib
import importlib.util
import os
import re
import subprocess
import sys
import threading
from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import parse_qs

import chats

SOURCE = Path(os.environ.get("LECTOR_ARCHLENS") or Path(__file__).resolve().parent.parent / "archlens")
LIBS = Path(os.environ.get("ARCHLENS_LIB") or Path.home() / ".archlens" / "lib")
OPEN = 4
QUIET = timedelta(hours=18)

_lock = threading.RLock()
_apps: dict[str, object] = {}
_roots: dict[str, str] = {}
_setup: dict = {"state": "", "detail": ""}


def missing() -> str:
    """What stops the map from opening here: "" for nothing, "archlens" or "parsers"."""
    for folder in (SOURCE, LIBS):
        if folder.is_dir() and str(folder) not in sys.path:
            sys.path.append(str(folder))
    importlib.invalidate_caches()
    if importlib.util.find_spec("archlens") is None:
        return "archlens"
    needed = [name.replace("-", "_") for name in parsers()] or ["tree_sitter"]
    return "parsers" if any(importlib.util.find_spec(re.split(r"[<>=!~ ]", name)[0]) is None for name in needed) else ""


def parsers() -> list[str]:
    """The packages that read the languages, as archlens itself lists them."""
    try:
        text = (SOURCE / "pyproject.toml").read_text(encoding="utf-8")
    except OSError:
        return []
    block = re.search(r"^dependencies\s*=\s*\[(.*?)\]", text, re.S | re.M)
    return re.findall(r'"([^"]+)"', block.group(1)) if block else []


def install() -> dict:
    """Put the language parsers next to archlens, for this person only. Started by a click in the page."""
    with _lock:
        if _setup["state"] == "running":
            return dict(_setup)
        _setup.update(state="running", detail="")

    def run() -> None:
        try:
            LIBS.mkdir(parents=True, exist_ok=True)
            done = subprocess.run(
                [sys.executable, "-m", "pip", "install", "--disable-pip-version-check", "--no-input", "--upgrade", "--target", str(LIBS), *parsers()],
                capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=600,
            )
            failed = "" if done.returncode == 0 else (done.stderr or done.stdout).strip()[-600:] or "pip failed"
        except (OSError, subprocess.SubprocessError) as exc:
            failed = str(exc)
        still = missing()
        with _lock:
            _setup.update(state="failed" if failed or still else "done", detail=failed or still)

    threading.Thread(target=run, daemon=True).start()
    return dict(_setup)


def _git(folder: str, *args: str) -> str:
    try:
        # it only reads: without these two git would write its index again on the way, and a commit made in that moment would fail
        done = subprocess.run(["git", "-C", folder, "-c", "diff.autoRefreshIndex=false", *args], capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=20,
                              env={**os.environ, "GIT_OPTIONAL_LOCKS": "0"})
    except (OSError, subprocess.SubprocessError):
        return ""
    return done.stdout.strip() if done.returncode == 0 else ""


def _root_of(path: str) -> str:
    """The repository around a file or a folder; empty when there is none on this disk."""
    folder = Path(path).expanduser()
    if not folder.is_absolute():
        return ""
    while not folder.is_dir():
        if folder.parent == folder:
            return ""
        folder = folder.parent
    name = str(folder)
    known = _roots.get(name)
    if known and os.path.isdir(known):
        return known
    root = _git(name, "rev-parse", "--show-toplevel")
    if root:
        _roots[name] = os.path.normpath(root)
    return _roots.get(name, "") if root else ""


def repository(place: dict) -> str:
    """The repository a conversation works in: the one it wrote in most, or else the folder it was started in."""
    wrote = [edit["p"] for edits in place["edits"].values() for edit in edits][::-1]
    counts: Counter = Counter()
    for path in wrote[:400]:
        if os.path.isabs(path):
            counts[_root_of(path)] += 1
    counts.pop("", None)
    if counts:
        return counts.most_common(1)[0][0]
    for folder in place["folders"]:
        root = _root_of(folder)
        if root and all(os.path.isabs(path) or os.path.exists(os.path.join(root, path)) for path in wrote[:3]):
            return root
    return next((root for root in map(_root_of, place["folders"]) if root), "")


def _time(text: str) -> datetime | None:
    try:
        when = datetime.fromisoformat(text.replace("Z", "+00:00"))
    except ValueError:
        return None
    return when if when.tzinfo else when.replace(tzinfo=timezone.utc)


def scope_of_talk(root: str, place: dict) -> dict:
    """The change that belongs to a conversation: from the last commit before it began to the files as they are now.
    A conversation from another day ends with the first commit made after its last word, so later work does not mix in."""
    head = _git(root, "rev-parse", "--verify", "--quiet", "HEAD")
    begun, ended = _time(place["begun"]), _time(place["updated"])
    if not head or not begun:
        return {"scope": "worktree"}
    base = _git(root, "rev-list", "-1", f"--before={begun.isoformat()}", "HEAD")
    if not base:  # the repository is younger than the conversation
        base = _git(root, "rev-list", "--max-parents=0", "HEAD").split("\n")[-1]
    if base == head:
        return {"scope": "worktree"}
    if ended and datetime.now(timezone.utc) - ended > QUIET:
        later = _git(root, "rev-list", "--reverse", "--first-parent", f"--since={ended.isoformat()}", f"{base}..HEAD").split("\n")
        if len(later) > 1 or later[0] and not _git(root, "status", "--porcelain"):
            return {"scope": "range", "base": base[:12], "head": later[0][:12]}
    return {"scope": "range", "base": base[:12]}


# Files whose lines never leave for an explanation, also when a conversation has edited them.
PRIVATE = re.compile(r"(^|/)(\.env[^/]*|\.netrc|\.npmrc|\.pypirc|id_[a-z0-9]+|[^/]*(secret|credential|password)[^/]*|[^/]+\.(pem|key|pfx|p12|keystore))$", re.I)
SHOWN, EACH, FILES = 14_000, 5_000, 12


def _file_in(root: str, path: str) -> str:
    """The path of an edited file as the repository names it; empty for a file outside of it."""
    full = os.path.realpath(path if os.path.isabs(path) else os.path.join(root, path))
    file = os.path.relpath(full, os.path.realpath(root)).replace(os.sep, "/")
    return "" if file == ".." or file.startswith("../") or os.path.isabs(file) else file


def _hunks_with(diff: str, lines: set[str]) -> str:
    """Only the places of a diff in which one of these lines was written; all of them when none is found."""
    pieces = re.split(r"(?m)^(?=@@ )", diff)
    kept = [piece for piece in pieces[1:] if any(line[:1] == "+" and line[1:].strip() in lines for line in piece.splitlines())]
    return "".join(kept or pieces[1:])


def _new_file(root: str, file: str) -> str:
    """A file that git does not know yet, shown like the rest of the diff."""
    if not _git(root, "ls-files", "--others", "--exclude-standard", "--", ":(literal)" + file):
        return ""
    try:
        with open(os.path.join(root, file), encoding="utf-8") as handle:
            text = handle.read(EACH * 2)
    except (OSError, UnicodeDecodeError):
        return ""
    return "" if "\0" in text else "@@ new file @@\n" + "\n".join("+" + line for line in text.splitlines())


def changed(source: str, chat_id: str, turns: list[str]) -> dict:
    """The code that these messages, or the whole conversation, changed: a short diff of each file, the last edited first."""
    place = chats.place_of(source, chat_id)
    root = repository(place) if place else ""
    if not root:
        return {"files": [], "more": 0}
    wrote: dict[str, set[str]] = {}
    for turn, edits in place["edits"].items():
        if turns and turn not in turns:
            continue
        for edit in edits:
            file = _file_in(root, edit["p"])
            if file and not PRIVATE.search(file):
                lines = wrote.pop(file, set()) | {line.strip() for line in edit["l"]}
                wrote[file] = lines
    scope = scope_of_talk(root, place)
    span = [scope[key] for key in ("base", "head") if scope.get(key)] or ["HEAD"]
    out, size, more = [], 0, 0
    for file, lines in reversed(wrote.items()):
        if len(out) >= FILES or size >= SHOWN:
            more += 1
            continue
        diff = _git(root, "diff", "--no-color", "--no-ext-diff", "--no-textconv", "-U3", *span, "--", ":(literal)" + file)
        diff = _hunks_with(diff, lines) if "\n@@ " in diff else _new_file(root, file)
        room = min(EACH, SHOWN - size)
        if len(diff) > room:
            diff = diff[:room].rsplit("\n", 1)[0] + "\n[the rest of this file is left out]"
        if diff:
            out.append({"path": file, "diff": diff})
            size += len(diff)
    return {"files": out, "more": more}


def app_for(root: str, spent=None):
    """The archlens app of one repository; the ones used last stay open."""
    from archlens.server import App  # noqa: PLC0415  (only once it is known to be here)

    class Shared(App):
        def draw(self, item, mcp_url, send):
            def told(event: dict) -> None:
                if event.get("done") and spent:
                    spent("cursor" if item.get("provider") == "cursor" else "claude", event.get("usage") or {})
                send(event)

            super().draw(item, mcp_url, told)

    key = hashlib.sha256(root.encode("utf-8")).hexdigest()[:14]
    with _lock:
        app = _apps.pop(key, None) or Shared(root)
        _apps[key] = app
        while len(_apps) > OPEN:
            _apps.pop(next(iter(_apps)))
    return key, app


def for_talk(source: str, chat_id: str, spent=None) -> dict:
    """The map of a conversation, or why there is none: gone, folder, git, archlens, parsers."""
    place = chats.place_of(source, chat_id)
    if not place:
        return {"ok": False, "why": "gone"}
    root = repository(place)
    if not root:
        there = [folder for folder in place["folders"] if os.path.isdir(folder)]
        return {"ok": False, "why": "git" if there else "folder", "folder": (there or place["folders"] or [""])[0]}
    lacks = missing()
    if lacks:
        return {"ok": False, "why": lacks, "name": os.path.basename(root), "setup": dict(_setup)}
    key, app = app_for(root, spent)
    return {"ok": True, "key": key, "name": app.info.name, "root": root, "scope": scope_of_talk(root, place), "edits": {turn: len(wrote) for turn, wrote in place["edits"].items()}}


def touched(source: str, chat_id: str, turns: list[str], scope: dict | None = None, words: str = "") -> dict:
    """Where on the map the edits of these messages are; without messages, those of the whole conversation.
    A message that wrote nothing, or words picked in it, show the places they talk about."""
    place = chats.place_of(source, chat_id)
    root = repository(place) if place else ""
    if not root or missing():
        return {"kind": "edits", "places": [], "outside": []}
    from archlens.workspace import scope_of  # noqa: PLC0415

    look = app_for(root)[1].ws.look(scope_of(scope))
    if not words and turns and not any(turn in place["edits"] for turn in turns):
        chat = chats.read_chat(source, chat_id) or {"turns": []}
        words = "\n".join(turn["text"] for turn in chat["turns"] if turn["id"] in turns)
    if words:
        return {"kind": "words", "places": look.mentions(words), "outside": []}
    places: dict[str, dict] = {}
    outside: list[str] = []
    for turn, edits in place["edits"].items():
        if turns and turn not in turns:
            continue
        for edit in edits:
            path = os.path.realpath(edit["p"] if os.path.isabs(edit["p"]) else os.path.join(root, edit["p"]))
            file = os.path.relpath(path, os.path.realpath(root)).replace(os.sep, "/")
            found = [] if file.startswith("../") else look.edited(file, edit["l"])
            for spot in found:
                places.pop(spot["m"] or spot["t"], None)
                places[spot["m"] or spot["t"]] = spot
            if not found and file not in outside:
                outside.append(file if not file.startswith("../") else os.path.basename(path))
    return {"kind": "edits", "places": list(places.values())[-40:], "outside": outside[-20:]}


def route(path: str) -> tuple[object, str, str] | None:
    """The app, its address and the rest of the path, for /map/<key>/…"""
    parts = path.split("/", 3)
    app = _apps.get(parts[2]) if len(parts) > 3 else None
    return (app, "/map/" + parts[2], "/" + parts[3]) if app else None


def get(path: str, query: str) -> tuple[int, bytes, str] | None:
    from archlens.server import answer_get  # noqa: PLC0415

    found = route(path)
    return answer_get(found[0], found[2], parse_qs(query)) if found else None


def post(handler, path: str, query: str) -> tuple[int, bytes, str] | None:
    """Answers in the same way as archlens; None when the answer was already written as a stream."""
    from archlens.server import serve_post  # noqa: PLC0415

    found = route(path)
    if not found:
        return 404, b'{"error": "this map is closed"}', "application/json"
    return serve_post(handler, found[0], found[2], parse_qs(query), prefix=found[1])
