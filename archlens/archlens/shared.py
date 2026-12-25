"""The few settings that hold in both apps: the language, the look, whose plan answers and how carefully, and how somebody
likes things explained: what they always want, the picture they remember by, the tools they do not like.

Each app is its own page, so neither sees what the other keeps in the browser. This small file on the computer is where
they meet. lector/shared.py is a plain copy of this one (lector/sync_press.py makes it), because Lector also runs alone.
"""
from __future__ import annotations

import json
import os
import re
import threading
from pathlib import Path

VALUES = {"lang": ("pl", "en"), "look": ("kolaz", "grafit", "current", "porcelana", "tusze"), "plan": ("talk", "claude", "cursor"), "quality": ("fast", "auto", "best"),
          "memo": ("auto", "scene", "places", "word", "story", "groups"), "answer": ("auto", "text", "tools"), "draw": (True, False), "web": (True, False)}
WISH = 600  # letters of what somebody always wants; it goes with every question
_lock = threading.Lock()


def path() -> Path:
    return Path(os.environ.get("ARCHLENS_SETTINGS") or Path.home() / ".archlens" / "settings.json")


def _known(item: object) -> dict[str, object]:
    if not isinstance(item, dict):
        return {}
    known: dict[str, object] = {key: item[key] for key, values in VALUES.items() if item.get(key) in values and type(item[key]) is type(values[0])}
    if isinstance(item.get("wish"), str):
        known["wish"] = " ".join(item["wish"].split())[:WISH]
    if isinstance(item.get("toolsOff"), list):
        known["toolsOff"] = [name for name in item["toolsOff"] if isinstance(name, str) and re.fullmatch("[a-z]{2,12}", name)][:60]
    return known


def load() -> dict[str, object]:
    """What somebody has chosen. A setting nobody touched is not in it, so each app keeps its own default."""
    try:
        return _known(json.loads(path().read_text(encoding="utf-8")))
    except (OSError, ValueError):
        return {}


def save(item: object) -> dict[str, object]:
    """Adds the known settings of item to the file and returns all of them. Raises ValueError when there is none."""
    new = _known(item)
    if not new:
        raise ValueError("no such setting: " + ", ".join(sorted(map(str, item))[:5]) if isinstance(item, dict) and item else "which setting?")
    with _lock:
        now, to = {**load(), **new}, path()
        to.parent.mkdir(parents=True, exist_ok=True)
        part = to.with_suffix(".part")
        part.write_text(json.dumps(now, indent=1) + "\n", encoding="utf-8")
        os.replace(part, to)
    return now
