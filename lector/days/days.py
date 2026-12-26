"""What was worked on, day by day, in all conversations at once, and the map of thoughts that was made of a day.

The days are counted from the words that the search keeps (find.py), so nothing is read twice. A map is made only when somebody
asks for it: the page gets the words of the day from here, a model finds what was done, thought and concluded in them, and the
result comes back to be kept, one file for each day in ~/.lector/days. Each thought in it carries its conversation, its message
and the words it rests on, so a file can be read alone, also after Claude Code has deleted the conversation, and days can be put
together later.
"""
from __future__ import annotations

import json
import os
import threading
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from conversations import chats, find, kept
from conversations.turns import short

WAIT = 1.2  # how long an answer waits for the reading of new conversations
LETTERS = 90_000  # of one day, for the model
LARGEST = 1_000_000  # of one kept map
QUOTE = 220
SHOWN = ("id", "source", "project", "title", "link", "there", "prompts", "archived")
# how much of one message is given to the model, the person's and the agent's; a long conversation goes down the list until it fits
STEPS = ((2400, 1800), (1600, 1100), (1000, 650), (700, 380), (420, 220), (260, 120))

_lock = threading.Lock()
_memory: dict[str, dict] = {}  # while Lector is pointed at other people's files nothing is written down
_read: dict[str, tuple[tuple, dict]] = {}


def place() -> Path | None:
    override = os.environ.get("LECTOR_DAYS")
    if override:
        return Path(override)
    if any(os.environ.get(name) for name in kept.ELSEWHERE):
        return None
    return Path.home() / ".lector" / "days"


def named(day: object) -> date:
    """The day of "2026-12-24". ValueError for anything else, so a name can never lead out of the folder."""
    text = str(day or "")
    found = date.fromisoformat(text)
    if found.isoformat() != text:
        raise ValueError("which day?")
    return found


def _bounds(day: date) -> tuple[float, float]:
    """From midnight to midnight on this computer's clock, also when the clock is changed that day."""
    begin = lambda d: datetime(d.year, d.month, d.day).timestamp()  # noqa: E731
    return begin(day), begin(day + timedelta(days=1))


def _iso(at: float) -> str:
    return datetime.fromtimestamp(at, timezone.utc).isoformat(timespec="seconds") if at else ""


# ---- the maps that were made ----
def load(day: str) -> dict | None:
    named(day)
    folder = place()
    if folder is None:
        return _memory.get(day)
    path = folder / (day + ".json")
    stamp = kept.stat_of(path)
    if not stamp:
        return None
    if _read.get(day, ((), {}))[0] != stamp:
        try:
            made = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            made = None
        _read[day] = (stamp, made if isinstance(made, dict) else {})
    return _read[day][1] or None


def save(day: str, made: dict | None) -> None:
    """Keeps the map of a day; None forgets it."""
    named(day)
    folder = place()
    if made is not None:
        if not isinstance(made, dict):
            raise ValueError("not a map")
        text = json.dumps({**made, "v": 1, "day": day}, ensure_ascii=False, indent=1)
        if len(text) > LARGEST:
            raise ValueError("too large")
    with _lock:
        if folder is None:
            _memory.pop(day, None)
            if made is not None:
                _memory[day] = json.loads(text)
            return
        path = folder / (day + ".json")
        if made is None:
            path.unlink(missing_ok=True)
            return
        folder.mkdir(parents=True, exist_ok=True)
        new = path.with_suffix(".new")
        new.touch(mode=0o600)
        new.write_text(text, encoding="utf-8")
        new.replace(path)


def _made() -> dict[str, dict]:
    folder = place()
    if folder is None:
        return dict(_memory)
    out = {}
    for path in folder.glob("????-??-??.json") if folder.is_dir() else []:
        try:
            made = load(path.stem)
        except ValueError:
            continue
        if made:
            out[path.stem] = made
    return out


def _kept_talks(made: dict | None) -> list[dict]:
    return [talk for talk in (made or {}).get("talks") or [] if isinstance(talk, dict)]


# ---- the days ----
def _items(items: list[dict] | None, skip: tuple[str, ...]) -> list[dict]:
    items = chats.list_chats(watching=True) if items is None else items
    return [item for item in items if item["source"] not in skip]


def _bare(items: list[dict]) -> dict[str, list[dict]]:
    """Conversations of which only the title is here, by the day on which they were last used."""
    out: dict[str, list[dict]] = {}
    for item in items:
        at = kept.when(item.get("updated")) if item.get("bare") and item.get("updated") else 0.0
        if at:
            out.setdefault(datetime.fromtimestamp(at).date().isoformat(), []).append(item)
    return out


def history(skip: tuple[str, ...] = (), items: list[dict] | None = None, wait: float = WAIT) -> dict:
    """Every day on which something was said, newest first."""
    every = chats.list_chats(watching=True) if items is None else items
    left = find.wait_for(every, wait)
    here = {find._key(item): item for item in _items(every, skip)}
    days: dict[str, dict] = {}

    def of(day: str) -> dict:
        return days.setdefault(day, {"day": day, "talks": 0, "asked": 0, "from": 0.0, "to": 0.0, "projects": {}})

    con = find._open()
    try:
        rows = con.execute("SELECT date(asked, 'unixepoch', 'localtime') AS day, key, SUM(role = 'user'), COUNT(*), MIN(asked), MAX(at)"
                           " FROM turns WHERE asked > 0 GROUP BY day, key").fetchall()
    finally:
        con.close()
    for day, key, asked, turns, begun, ended in rows:
        item = here.get(key)
        if not item or not day:
            continue
        one = of(day)
        one["talks"] += 1
        one["asked"] += asked
        one["from"] = min(one["from"] or begun, begun)
        one["to"] = max(one["to"], ended)
        project = item.get("project") or ""
        one["projects"][project] = one["projects"].get(project, 0) + turns
    for day, talks in _bare(list(here.values())).items():
        one = of(day)
        one["talks"] += len(talks)
        for item in talks:
            one["projects"].setdefault(item.get("project") or "", 0)
    for day, made in _made().items():
        talks = _kept_talks(made)
        if day not in days:  # the conversations are gone, what was learned from them is not
            one = of(day)
            one.update({"talks": len(talks), "asked": sum(int(talk.get("asked") or 0) for talk in talks)})
            one["projects"] = {str(talk.get("project") or ""): int(talk.get("turns") or 0) for talk in talks}
        days[day].update({"title": str(made.get("title") or ""), "gist": str(made.get("gist") or ""), "made": True})
    out = sorted(days.values(), key=lambda one: one["day"], reverse=True)
    for one in out:
        one["from"], one["to"] = _iso(one["from"]), _iso(one["to"])
        one["projects"] = [name for name, _ in sorted(one["projects"].items(), key=lambda pair: -pair[1]) if name]
    return {"days": out, "left": left}


def _rows(day: str, here: dict[str, dict]) -> dict[str, list[tuple]]:
    """The turns of a day by conversation: (n, id, role, text, at, sure, files), the conversation that began first comes first."""
    con = find._open()
    try:
        rows = con.execute("SELECT key, n, id, role, text, at, sure, files, asked FROM turns WHERE asked >= ? AND asked < ? ORDER BY key, n", _bounds(named(day))).fetchall()
    finally:
        con.close()
    out: dict[str, list[tuple]] = {}
    for key, *turn, _ in rows:
        if key in here:
            out.setdefault(key, []).append(tuple(turn))
    begun = {}
    for key, *_, asked in rows:
        begun[key] = min(begun.get(key, asked), asked)
    return dict(sorted(out.items(), key=lambda pair: (begun[pair[0]], pair[0])))


def _talk(item: dict, turns: list[tuple]) -> dict:
    asked = [turn for turn in turns if turn[2] == "user"]
    return {
        **{name: item[name] for name in SHOWN if item.get(name)},
        "asked": len(asked), "turns": len(turns), "from": _iso(min(turn[4] for turn in turns)), "to": _iso(max(turn[4] for turn in turns)),
        "first": short(asked[0][3], QUOTE) if asked else "", "at": asked[0][1] if asked else turns[0][1],
        "files": list(dict.fromkeys(name for turn in turns for name in (turn[6] or "").split("\n") if name))[: find.FILES],
        **({} if any(turn[5] for turn in turns) else {"rough": True}),
    }


def one(day: str, skip: tuple[str, ...] = (), items: list[dict] | None = None, wait: float = WAIT) -> dict:
    """The conversations of a day, and the map when there is one. news: conversations that began or went on after it was made."""
    named(day)
    every = chats.list_chats(watching=True) if items is None else items
    left = find.wait_for(every, wait)
    here = {find._key(item): item for item in _items(every, skip)}
    talks = [_talk(here[key], turns) for key, turns in _rows(day, here).items()]
    talks += [{**{name: item[name] for name in SHOWN if item.get(name)}, "asked": 0, "turns": 0, "bare": True, "to": item["updated"]} for item in _bare(list(here.values())).get(day, [])]
    made = load(day)
    read = {find._key(talk): int(talk.get("turns") or 0) for talk in _kept_talks(made) if talk.get("source") and talk.get("id")}
    news = sum(talk["turns"] > read.get(find._key(talk), 0) for talk in talks) if made else 0
    have = {find._key(talk) for talk in talks}
    if not left:  # deleted since, but the map still speaks of them
        talks += [{**talk, "gone": True} for talk in _kept_talks(made) if talk.get("source") not in skip and talk.get("id") and find._key(talk) not in have]
    return {"day": day, "talks": talks, "left": left, "news": news, "map": made}


# ---- the words of a day, for the model ----
def _cut(text: str, most: int, head: float) -> str:
    """The beginning and the end. People say what they want first, agents say what came out of it last."""
    text = text.strip()
    if len(text) <= most:
        return text
    first = int(most * head)
    return text[:first].rstrip() + " […] " + text[-(most - first):].lstrip()


def _lines(number: int, turns: list[tuple], caps: tuple[int, int]) -> list[str]:
    out = []
    for k, (_, _, role, text, at, sure, files) in enumerate(turns, 1):
        clock = datetime.fromtimestamp(at).strftime(" %H:%M") if sure else ""
        said = _cut(text, caps[0], .7) if role == "user" else _cut(text, caps[1], .35)
        wrote = " (changed " + ", ".join(files.split("\n")[:8]) + ")" if files else ""
        out.append(f"[{number}.{k}]{clock} {'PERSON' if role == 'user' else 'AGENT'}{wrote}: {said}")
    return out


def _fitted(number: int, turns: list[tuple], room: int) -> tuple[list[str], int]:
    """A conversation in at most so many letters, and how many of its messages had to be left out for that."""
    for caps in STEPS:
        lines = _lines(number, turns, caps)
        if sum(map(len, lines)) <= room:
            return lines, 0
    size = lambda chosen: sum(len(lines[i]) for i in chosen)  # noqa: E731
    # what the person wrote comes before what the agent wrote, and the ends of a conversation before its middle
    order = sorted(range(len(turns)), key=lambda i: (turns[i][2] != "user", min(i, (len(turns) - 1 - i) * .5)))
    chosen: set[int] = set()
    for i in order:
        if size(chosen) + len(lines[i]) <= room or not chosen:
            chosen.add(i)
    out, gap = [], 0
    for i, line in enumerate(lines):
        if i in chosen:
            out += [f"(… {gap} messages are left out here …)"] if gap else []
            out.append(line)
            gap = 0
        else:
            gap += 1
    return out + ([f"(… {gap} messages are left out here …)"] if gap else []), len(turns) - len(chosen)


def material(day: str, skip: tuple[str, ...] = (), items: list[dict] | None = None, wait: float = 20.0) -> dict:
    """The day as text: {"text", "refs": {"1.2": the message with that number}, "talks", "out": messages that did not fit}.
    Every conversation gets an equal share of the room; what a short one does not need goes to the long ones."""
    every = chats.list_chats(watching=True) if items is None else items
    find.wait_for(every, wait)
    here = {find._key(item): item for item in _items(every, skip)}
    rows = _rows(day, here)
    need = {key: sum(map(len, _lines(1, turns, STEPS[0]))) for key, turns in rows.items()}
    room, left = {}, LETTERS
    for number, key in enumerate(sorted(need, key=need.__getitem__)):
        room[key] = min(need[key], left // (len(need) - number))
        left -= room[key]
    parts, refs, talks, dropped = [], {}, [], 0
    for number, (key, turns) in enumerate(rows.items(), 1):
        talk = _talk(here[key], turns)
        lines, cut = _fitted(number, turns, room[key] + 400)
        dropped += cut
        talks.append(talk)
        parts.append(f"### {number}. {talk.get('title') or 'untitled'} | project: {talk.get('project') or 'none'}\n" + "\n".join(lines))
        for k, (n, turn_id, role, text, at, *_) in enumerate(turns, 1):
            refs[f"{number}.{k}"] = {"source": talk["source"], "chat": talk["id"], "id": turn_id, "n": n, "role": role, "at": _iso(at), "q": short(text, QUOTE)}
    return {"day": day, "text": "\n\n".join(parts), "refs": refs, "talks": talks, "out": dropped}
