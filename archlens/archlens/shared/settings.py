"""The few settings that hold in both apps: the language, the look, whether the program is light or dark, whose plan answers and how
carefully, and how somebody likes things explained: what they always want, the picture they remember by, the tools they do not like.

Whatever a model can work out is not a switch here. It is a text in somebody's own words, one for each matter (`guides`), and it
goes with the questions of that matter. An empty one means: decide yourself. All of these texts together can be kept under a name
(`saved`) and taken back at once.

Each app is its own page, so neither sees what the other keeps in the browser. This small file on the computer is where
they meet.
"""
from __future__ import annotations

import json
import os
import re
import threading
from pathlib import Path

VALUES = {"lang": ("pl", "en"), "look": ("kolaz", "grafit", "current", "porcelana", "tusze"), "theme": ("auto", "light", "dark"), "plan": ("talk", "claude", "cursor"), "quality": ("fast", "auto", "best"),
          "memo": ("auto", "scene", "places", "word", "story", "groups"), "answer": ("auto", "text", "tools"), "draw": (True, False), "freehand": (True, False), "web": (True, False)}
WISH = 600  # letters of what somebody always wants; it goes with every question
TOPICS = {"pictures": "which pictures and drawings to choose, and how they should look", "slides": "how presentations are planned, laid out and told",
          "map": "how the map of the code is explained and drawn on", "cases": "how the use cases of a product are described"}  # what a guide can be about
GUIDE, SAVED = 2_000, 12  # letters of one guide; how many sets of texts can be kept
_lock = threading.Lock()


def path() -> Path:
    return Path(os.environ.get("ARCHLENS_SETTINGS") or Path.home() / ".archlens" / "settings.json")


def _prose(text: object, most: int) -> str:
    """Somebody's own words: their lines stay, because a list is easier to write and to read."""
    rows = [" ".join(row.split()) for row in text.replace("\r", "").split("\n")] if isinstance(text, str) else []
    return re.sub(r"\n{3,}", "\n\n", "\n".join(rows)).strip()[:most]


def _guides(item: object) -> dict[str, str]:
    return {topic: _prose(item[topic], GUIDE) for topic in TOPICS if isinstance(item.get(topic), str)} if isinstance(item, dict) else {}


def _sets(items: list) -> list[dict[str, object]]:
    """The kept sets, each name once; the one written last under a name wins."""
    named = {}
    for one in items:
        name = " ".join(str(one.get("n") or "").split())[:60] if isinstance(one, dict) else ""
        if name:
            named.pop(name, None)
            named[name] = {"n": name, "wish": _prose(one.get("wish"), WISH), "guides": {k: v for k, v in _guides(one.get("guides")).items() if v}}
    return list(named.values())[-SAVED:]


def _known(item: object) -> dict[str, object]:
    if not isinstance(item, dict):
        return {}
    known: dict[str, object] = {key: item[key] for key, values in VALUES.items() if item.get(key) in values and type(item[key]) is type(values[0])}
    if isinstance(item.get("wish"), str):
        known["wish"] = " ".join(item["wish"].split())[:WISH]
    if isinstance(item.get("toolsOff"), list):
        known["toolsOff"] = [name for name in item["toolsOff"] if isinstance(name, str) and re.fullmatch("[a-z]{2,12}", name)][:60]
    if isinstance(item.get("guides"), dict) and (guides := _guides(item["guides"])):
        known["guides"] = guides
    if isinstance(item.get("saved"), list):
        known["saved"] = _sets(item["saved"])
    return known


def load() -> dict[str, object]:
    """What somebody has chosen. A setting nobody touched is not in it, so each app keeps its own default."""
    try:
        return _known(json.loads(path().read_text(encoding="utf-8")))
    except (OSError, ValueError):
        return {}


def guide(topic: str) -> str:
    """What somebody has written about this matter and about everything, as lines for a question to a model; empty when they left it to the model."""
    now = load()
    own, always = now.get("guides", {}).get(topic, ""), now.get("wish", "")
    return "\n".join(x for x in (f"What this person wants here, in their own words. It goes before your own choice, never before the truth:\n{own}" if own else "",
                                 f"What they always want: {always}" if always else "") if x)


def save(item: object) -> dict[str, object]:
    """Adds the known settings of item to the file and returns all of them. Raises ValueError when there is none."""
    new = _known(item)
    if not new:
        raise ValueError("no such setting: " + ", ".join(sorted(map(str, item))[:5]) if isinstance(item, dict) and item else "which setting?")
    with _lock:
        was, to = load(), path()
        now = {**was, **new}
        if "guides" in new:  # one text changes, the others stay
            now["guides"] = {k: v for k, v in {**was.get("guides", {}), **new["guides"]}.items() if v}
        to.parent.mkdir(parents=True, exist_ok=True)
        part = to.with_suffix(".part")
        part.write_text(json.dumps(now, indent=1) + "\n", encoding="utf-8")
        os.replace(part, to)
    return now
