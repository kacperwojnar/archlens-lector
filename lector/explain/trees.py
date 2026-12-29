"""Everything that was explained, kept on this computer: one file for each tree in ~/.lector/trees.

The browser alone is a bad place for it. Another browser, a cleared history or a full storage and the trees are empty. So the page
sends each tree here as well, and reads what is newer. Nothing but Lector reads the folder; deleting it forgets the explanations that
no browser holds any more.
"""
from __future__ import annotations

import json
import os
import re
import threading
from datetime import datetime, timezone
from pathlib import Path

from conversations import kept

LARGEST = 24_000_000
HEAVY = ("nodes", "shots", "source", "plan", "cast", "usage", "talk")  # not needed to list a tree

_lock = threading.Lock()
_memory: dict[str, dict] = {}  # while Lector is pointed at other people's files nothing is written down
_gone: dict[str, str] = {}
_heads: dict[str, tuple[tuple, dict | None]] = {}


def place() -> Path | None:
    override = os.environ.get("LECTOR_TREES")
    if override:
        return Path(override)
    if any(os.environ.get(name) for name in kept.ELSEWHERE):
        return None
    return Path.home() / ".lector" / "trees"


def named(tree_id: object) -> str:
    """The name of a tree. ValueError for anything that could lead out of the folder."""
    text = str(tree_id or "")
    if not re.fullmatch(r"[A-Za-z0-9_][\w-]{0,139}", text, re.ASCII):
        raise ValueError("which tree?")
    return text


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def _read(path: Path) -> dict | None:
    try:
        tree = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    return tree if isinstance(tree, dict) and isinstance(tree.get("nodes"), dict) else None


def _head(tree: dict) -> dict:
    """What a list needs to know of a tree, without its contents."""
    plan = tree.get("plan") if isinstance(tree.get("plan"), dict) else {}
    return {**{key: value for key, value in tree.items() if key not in HEAVY}, "source": bool(tree.get("source")), "plan": {"patterns": plan.get("patterns") or []}}


def load(tree_id: object) -> dict | None:
    name, folder = named(tree_id), place()
    return _memory.get(name) if folder is None else _read(folder / (name + ".json"))


def save(tree_id: object, tree: dict | None) -> None:
    """Keeps a tree; None forgets it, and remembers that it was deleted, so that another browser does not bring it back."""
    name, folder = named(tree_id), place()
    if tree is not None:
        if not isinstance(tree, dict) or not isinstance(tree.get("nodes"), dict):
            raise ValueError("not a tree")
        text = json.dumps({**tree, "id": name}, ensure_ascii=False)
        if len(text) > LARGEST:
            raise ValueError("too large")
    with _lock:
        if folder is None:
            _memory.pop(name, None)
            _gone.pop(name, None)
            if tree is None:
                _gone[name] = _now()
            else:
                _memory[name] = json.loads(text)
            return
        folder.mkdir(parents=True, exist_ok=True)
        path, mark = folder / (name + ".json"), folder / (name + ".gone")
        if tree is None:
            mark.write_text(_now(), encoding="utf-8")
            path.unlink(missing_ok=True)
            return
        new = path.with_suffix(".new")
        new.touch(mode=0o600)
        new.write_text(text, encoding="utf-8")
        new.replace(path)
        mark.unlink(missing_ok=True)


def listed() -> dict:
    """All trees without their contents, the newest first, and which ones were deleted and when. A file that cannot be read hides no other."""
    folder = place()
    if folder is None:
        heads, gone = [_head(tree) for tree in _memory.values()], dict(_gone)
    else:
        heads, gone = [], {}
        for path in folder.glob("*.json") if folder.is_dir() else []:
            stamp = kept.stat_of(path)
            if _heads.get(path.stem, ((), None))[0] != stamp:
                tree = _read(path)
                _heads[path.stem] = (stamp, _head({**tree, "id": path.stem}) if tree else None)
            if _heads[path.stem][1]:
                heads.append(_heads[path.stem][1])
        for mark in folder.glob("*.gone") if folder.is_dir() else []:
            try:
                gone[mark.stem] = mark.read_text(encoding="utf-8").strip()
            except (OSError, ValueError):
                continue
    return {"trees": sorted(heads, key=lambda head: str(head.get("updatedAt") or ""), reverse=True), "gone": gone}
