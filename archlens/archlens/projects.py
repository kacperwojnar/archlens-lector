"""The projects that somebody opens on the map, and the one that opens first.

The list is one small file on the computer, beside the settings of both apps. It holds only the folders of the projects:
the map of each is read from its folder when it is opened.
"""
from __future__ import annotations

import hashlib
import json
import os
import threading
from pathlib import Path

KEEP = 20
_lock = threading.Lock()


def path() -> Path:
    return Path(os.environ.get("ARCHLENS_PROJECTS") or Path.home() / ".archlens" / "projects.json")


def same(one: str, other: str) -> bool:
    return os.path.normcase(one) == os.path.normcase(other)


def key_of(root: str) -> str:
    """The name of a project in an address."""
    return hashlib.sha256(os.path.normcase(root).encode("utf-8")).hexdigest()[:14]


def load() -> dict:
    """{"default": folder or "", "projects": [folders, the one opened last is first]}"""
    try:
        got = json.loads(path().read_text(encoding="utf-8"))
    except (OSError, ValueError):
        got = {}
    got = got if isinstance(got, dict) else {}
    first, roots = got.get("default"), got.get("projects")
    return {"default": first if isinstance(first, str) else "", "projects": [r for r in roots if isinstance(r, str) and r] if isinstance(roots, list) else []}


def _save(now: dict) -> None:
    to = path()
    to.parent.mkdir(parents=True, exist_ok=True)
    part = to.with_suffix(".part")
    part.write_text(json.dumps(now, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    os.replace(part, to)


def opened(root: str) -> None:
    """Remembers a project. The default one stays on the list however long ago it was opened."""
    with _lock:
        now = load()
        roots = [root] + [r for r in now["projects"] if not same(r, root)]
        now["projects"] = [r for n, r in enumerate(roots) if n < KEEP or same(r, now["default"])]
        _save(now)


def set_default(root: str) -> None:
    """The project that opens first; an empty root means that none was chosen."""
    with _lock:
        _save({**load(), "default": root})


def default() -> str:
    """The folder of the default project; empty when none was chosen or its folder is not there now."""
    root = load()["default"]
    return root if root and os.path.isdir(root) else ""


def known(key: str) -> str:
    """The folder of a project on the list, by its name in an address."""
    now = load()
    return next((r for r in [now["default"], *now["projects"]] if r and key_of(r) == key and os.path.isdir(r)), "")


def beside(root: str) -> list[str]:
    """The other repositories in the folder that this one lies in."""
    try:
        with os.scandir(os.path.dirname(root)) as found:
            roots = [e.path for e in found if not e.name.startswith(".") and not same(e.path, root) and os.path.exists(os.path.join(e.path, ".git"))]
    except OSError:
        return []
    return sorted(roots, key=str.lower)[:KEEP]


def named(roots: list[str]) -> list[dict]:
    """The folders with a name for each, in the order of the names. Two of the same name also say where they lie."""
    names = [os.path.basename(r) or r for r in roots]
    alike = {n for n in names if names.count(n) > 1}
    out = [{"root": r, "name": f"{n} ({os.path.basename(os.path.dirname(r))})" if n in alike else n} for r, n in zip(roots, names)]
    return sorted(out, key=lambda p: (p["name"].lower(), p["root"]))
