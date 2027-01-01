"""What has been learned about drawing: a table of the pictures that a model has invented (web/free.js), with the marks that it got for each of them,
and the few rules that the table has become. They go with the question for the next picture.

Nobody has to press anything for it. A model that did not draw the picture looks at it and marks it, and after every few pictures the rules are written
anew. All of it lies on this computer, beside the settings, and both apps use the same table. What the marks and the rules mean is settled in the page;
here they are only kept, in a form that nothing else fits into.
"""
from __future__ import annotations

import json
import os
import threading
from pathlib import Path

from . import settings

ROWS, RULES, DROPPED = 60, 5, 20  # how many are kept; the newest stay
MARKS = ("shows", "quick", "true", "looks")
_lock = threading.Lock()


def path() -> Path:
    return settings.path().with_name("marks.json")


def _line(text: object, most: int) -> str:
    return " ".join(text.split())[:most] if isinstance(text, str) else ""


def _number(value: object) -> int:
    return int(value) if isinstance(value, (int, float)) and not isinstance(value, bool) and 0 <= value < 1e15 else 0


def _row(item: object) -> dict[str, object] | None:
    """One picture. by: the rules that it was drawn with, named by the moment they were made, or 0."""
    if not isinstance(item, dict) or not _line(item.get("id"), 24) or not all(1 <= _number(item.get(k)) <= 5 for k in MARKS):
        return None
    faults = item.get("faults") if isinstance(item.get("faults"), list) else []
    return {"id": _line(item["id"], 24), "at": _number(item.get("at")), "by": _number(item.get("by")), **{k: _number(item[k]) for k in MARKS},
            **{k: _line(item.get(k), 260) for k in ("idea", "good", "bad")}, "faults": [x for x in (_line(f, 140) for f in faults) if x][:6]}


def _rules(items: object) -> list[dict[str, object]]:
    rules = [{"rule": _line(r.get("rule"), 220), "say": _line(r.get("say"), 260), "rows": [x for x in (_line(i, 24) for i in r.get("rows") or []) if x][:20]} for r in items
             if isinstance(r, dict) and isinstance(r.get("rows") or [], list)] if isinstance(items, list) else []
    return [r for r in rules if r["rule"]][:RULES]


def _known(item: object) -> dict[str, object]:
    item = item if isinstance(item, dict) else {}
    rows = [r for r in map(_row, item["rows"] if isinstance(item.get("rows"), list) else []) if r]
    dropped = [x for x in (_line(r, 220) for r in (item["dropped"] if isinstance(item.get("dropped"), list) else [])) if x]
    return {"rows": rows[-ROWS:], "rules": _rules(item.get("rules")), "at": _number(item.get("at")), "dropped": dropped[-DROPPED:]}


def load() -> dict[str, object]:
    try:
        return _known(json.loads(path().read_text(encoding="utf-8")))
    except (OSError, ValueError):
        return _known({})


def save(item: object) -> dict[str, object]:
    """{"row"} adds a picture, {"rules", "at", "dropped"} sets the rules, {"forget": true} empties the table. Returns the whole table; raises ValueError for anything else."""
    if not isinstance(item, dict):
        raise ValueError("which mark?")
    with _lock:
        now = load()
        if item.get("forget") is True:
            now = _known({})
        elif "row" in item:
            row = _row(item["row"])
            if not row:
                raise ValueError("a picture needs an id and its four marks, from 1 to 5")
            now["rows"] = [*(r for r in now["rows"] if r["id"] != row["id"]), row]
        elif isinstance(item.get("rules"), list):
            now.update(rules=item["rules"], at=item.get("at"), dropped=item.get("dropped", now["dropped"]))
        else:
            raise ValueError("which mark?")
        now, to = _known(now), path()
        to.parent.mkdir(parents=True, exist_ok=True)
        part = to.with_suffix(".part")
        part.write_text(json.dumps(now, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        os.replace(part, to)
    return now
