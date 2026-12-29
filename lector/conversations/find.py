"""Search in what was said, in all conversations at once.

The list knows titles; this knows every word, and when it was said (days.py). The text of each conversation is read once, newest
first, and kept in one small database, ~/.lector/search.db, on this computer only; after that only conversations that changed are
read again. Deleting the file costs nothing but a slower next search.
"""
from __future__ import annotations

import functools
import os
import re
import sqlite3
import threading
import time
import unicodedata
from pathlib import Path

from conversations import chats, kept
from conversations.reading import note
from conversations.turns import leaf

WAIT = 1.2  # a search waits this long for the reading before it answers with what is there so far
MOST = 200  # conversations with a quotation in one answer
AROUND = 60  # letters shown on each side of what was found
LETTERS = 60_000  # of one turn; pasted files can be much longer
AGAIN = 60.0  # seconds after which a store that failed is tried again
VERSION = 2
FILES = 40  # names of changed files kept with one turn

_lock = threading.Lock()
_reading: threading.Thread | None = None
_left = 0
_failed = -1e9
_more = threading.Condition()


def place() -> Path | None:
    """Where the text is kept. None while Lector is pointed at other people's files: then it stays in memory only."""
    override = os.environ.get("LECTOR_SEARCH")
    if override:
        return Path(override)
    if any(os.environ.get(name) for name in kept.ELSEWHERE):
        return None
    return Path.home() / ".lector" / "search.db"


class _Folds(dict):
    """Each letter as one plain small letter, so a place in the folded text is the same place in the real one."""

    def __missing__(self, code: int) -> str:
        letter = chr(code)
        plain = "".join(c for c in unicodedata.normalize("NFD", letter.lower()) if not unicodedata.combining(c)).replace("ł", "l")
        self[code] = plain = plain if len(plain) == 1 else letter
        return plain


_folds = _Folds()


def fold(text: str) -> str:
    return text.lower() if text.isascii() else text.translate(_folds)


# the endings that Polish and English words change; the page has the same rules (formOf in web/src/features/conversations/forms.ts)
ENDS = ("owie", "iami", "ami", "ach", "iem", "ego", "emu", "ymi", "imi", "ych", "ich", "ies", "ing", "ow", "om", "em", "ie", "ej", "ym", "im", "ia", "iu", "io", "es", "ed", "y", "i", "a", "e", "u", "o", "s")

SOFT = (("nci", "n(?:t|c)"), ("dzie", "d"), ("cie", "(?:t|c)"), ("rze", "r"), ("ce", "(?:k|c|ek)"))  # zwrocie is zwrot, fakturze is faktura, kolejce is kolejka


@functools.lru_cache(512)
def form(word: str) -> tuple[str, re.Pattern] | None:
    """The other forms of a folded word: "zwroty" finds "zwrot" and "zwrocie", "kolejka" finds "kolejek". First the letters
    that all of them begin with. None for what is no ordinary word."""
    if not re.fullmatch("[a-z]{4,30}", word):
        return None
    stem = next((word[:-len(end)] for end in ENDS if word.endswith(end) and len(word) - len(end) >= 3), word)
    soft = next(((end, last) for end, last in SOFT if len(word) > 5 and word.endswith(end)), None)
    if soft:
        stem = word[:-len(soft[0])] + soft[1]
    elif re.search("[^aeiouy]k$", stem) or (stem.endswith("ek") and len(stem) > 4):
        stem = re.sub("e?k$", "(?:k|c|ek)", stem)
    elif stem.endswith("t") and len(stem) > 3:
        stem = stem[:-1] + "(?:t|ci)"
    stem = re.sub("^(bl|rz|kr)[ae](d|g)|^(gal)[ae](z)", lambda m: (m[1] or m[3]) + "[ae]" + (m[2] or m[4]), stem)  # błąd, błędy
    return re.split(r"[\[(]", stem)[0], re.compile(rf"\b{stem}[a-z]{{0,4}}\b")


def spot(word: str, folded: str) -> tuple[int, int] | None:
    """Where a word stands in a folded text, and how long it is there: as it was typed, else in another form."""
    at = folded.find(word)
    if at >= 0:
        return at, len(word)
    other = form(word)
    got = other[1].search(folded) if other and other[0] in folded else None
    return (got.start(), got.end() - got.start()) if got else None


_memory: sqlite3.Connection | None = None  # keeps the shared database in memory alive


def _open() -> sqlite3.Connection:
    global _memory
    path = place()
    if path is None:
        name = "file:lector-search?mode=memory&cache=shared"
        if _memory is None:
            _memory = sqlite3.connect(name, uri=True, check_same_thread=False)
        con = sqlite3.connect(name, uri=True, timeout=10)
        con.execute("PRAGMA read_uncommitted=1")  # or a search would wait for the reader's lock
    else:
        if not path.is_file():
            path.parent.mkdir(parents=True, exist_ok=True)
            path.touch(mode=0o600)
        con = sqlite3.connect(path, timeout=10)
        con.execute("PRAGMA journal_mode=WAL")
    if con.execute("PRAGMA user_version").fetchone()[0] != VERSION:
        with con:
            con.execute("DROP TABLE IF EXISTS talks")
            con.execute("DROP TABLE IF EXISTS turns")
            con.execute("CREATE TABLE talks (key TEXT PRIMARY KEY, stamp TEXT)")
            con.execute("CREATE TABLE turns (key TEXT, n INTEGER, id TEXT, role TEXT, text TEXT, fold TEXT, at REAL, asked REAL, sure INTEGER, files TEXT)")
            con.execute("CREATE INDEX turns_key ON turns (key, n)")
            con.execute("CREATE INDEX turns_day ON turns (asked, key, role, at, sure)")
            con.execute(f"PRAGMA user_version={VERSION}")
    return con


def _key(item: dict) -> str:
    return item["source"] + "|" + item["id"]


def _stamp(item: dict) -> str:
    return f"{item.get('updated') or ''}|{item.get('turns') or 0}"


def _times(turns: list[dict], before: dict[int, float], updated: float) -> list[tuple[float, float, int]]:
    """For each turn: when it was said, when the question was asked that it belongs to, and whether its source knows the time.
    An answer belongs to its question, also when it ends after midnight. Some programs write no times down. Then a turn has
    the time at which the conversation was last seen to grow, so whoever looks every day still gets the right days."""
    own = [kept.when(turn["at"]) if turn.get("at") else 0.0 for turn in turns]
    known, out, last, asked = any(own), [], next((at for at in own if at), 0.0), 0.0
    for turn, at in zip(turns, own):
        sure = bool(at)
        at = last = at or (last if known else before.get(turn["n"]) or updated)
        if turn.get("kind") == "summary":  # written by the program, about what was said before
            out.append((at, 0.0, int(sure)))
            continue
        asked = at if turn["role"] == "user" or not asked else asked
        out.append((at, asked, int(sure)))
    return out


def _files(turn: dict) -> str:
    """The names of the files that this turn changed."""
    return "\n".join(list(dict.fromkeys(leaf(edit["p"]) for part in turn.get("parts") or [] for edit in part.get("e") or []))[:FILES])


def _put(con: sqlite3.Connection, key: str, stamp: str, turns: list[dict], updated: object = "") -> None:
    rows, before = [], dict(con.execute("SELECT n, at FROM turns WHERE key = ? AND sure = 0", (key,)))
    for turn, (at, asked, sure) in zip(turns, _times(turns, before, kept.when(updated))):
        text, files = (turn.get("text") or "")[:LETTERS], _files(turn)
        if text.strip() or files:
            rows.append((key, turn["n"], str(turn.get("id") or ""), turn["role"], text, fold(text), at, asked, sure, files))
    with con:
        con.execute("DELETE FROM turns WHERE key = ?", (key,))
        con.executemany("INSERT INTO turns VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", rows)
        con.execute("INSERT OR REPLACE INTO talks VALUES (?, ?)", (key, stamp))


def _read(items: list[dict]) -> None:
    global _left, _reading, _failed
    con = None
    try:
        con = _open()
        for number, item in enumerate(items):
            try:
                turns = (chats.read_chat(item["source"], item["id"]) or {}).get("turns") or []
            except Exception:  # one conversation that cannot be read hides no other; the list says what is wrong with it
                turns = []
            _put(con, _key(item), _stamp(item), turns, item.get("updated"))
            with _more:
                _left = len(items) - number - 1
    except sqlite3.Error as exc:  # a full disk, a broken file: answer with what there is, and try again in a while
        _failed = time.monotonic()
        note("search|" + str(place() or ""), exc)
    finally:
        if con is not None:
            con.close()
        with _more:
            _left, _reading = 0, None
            _more.notify_all()


def catch_up(items: list[dict]) -> bool:
    """Starts reading what is new or has changed since the last search. True when there is nothing to wait for.
    Gone conversations are forgotten."""
    global _reading, _left
    with _lock:
        with _more:
            if _reading is not None:
                return False
        con = _open()
        try:
            known = dict(con.execute("SELECT key, stamp FROM talks"))
            here = {_key(item) for item in items}
            gone = [(key,) for key in known if key not in here]
            if gone and here:
                with con:
                    con.executemany("DELETE FROM turns WHERE key = ?", gone)
                    con.executemany("DELETE FROM talks WHERE key = ?", gone)
        finally:
            con.close()
        new = [item for item in items if not item.get("bare") and known.get(_key(item)) != _stamp(item)]
        if not new or time.monotonic() - _failed < AGAIN:
            return True
        with _more:
            _left = len(new)
            _reading = threading.Thread(target=_read, args=(new,), daemon=True)
            _reading.start()
        return False


def wait_for(items: list[dict], wait: float) -> int:
    """How many conversations are still to be read when the waiting is over."""
    until = time.monotonic() + wait
    while not catch_up(items):
        with _more:
            if not _more.wait_for(lambda: _reading is None, max(0.0, until - time.monotonic())):
                return max(1, _left)
    return 0


def _quote(text: str, folded: str, words: list[str]) -> dict:
    """The words around the place where most of the query stands together."""
    phrase = " ".join(words)
    at, size = folded.find(phrase), len(phrase)
    if at < 0:
        at, size = min(place for place in (spot(word, folded) for word in words) if place)
    begin, end = max(0, at - AROUND), min(len(text), at + size + AROUND * 2)
    if begin:
        space = text.find(" ", begin, at)
        begin = space + 1 if space >= 0 else begin
    if end < len(text):
        space = text.rfind(" ", at + size, end)
        end = space if space > 0 else end
    one = lambda s: " ".join(s.split())  # noqa: E731
    before, match, after = text[begin:at], text[at:at + size], text[at + size:end]
    return {"before": ("…" if begin else "") + one(before) + (" " if before[-1:].isspace() else ""), "match": one(match),
            "after": (" " if after[:1].isspace() else "") + one(after) + ("…" if end < len(text) else "")}


def said(keys: set[str], words: list[str]) -> dict[str, set[str]]:
    """Which of these folded words stand in which of the conversations, as far as they have been read."""
    con, out = _open(), {}
    con.create_function("spotted", 2, lambda word, folded: spot(word, folded) is not None, deterministic=True)
    try:
        for word in words:
            other = form(word)
            for key, in con.execute("SELECT DISTINCT key FROM turns WHERE instr(fold, ?) > 0 OR (instr(fold, ?) > 0 AND spotted(?, fold))", (word, other[0] if other else word, word)):
                if key in keys:
                    out.setdefault(key, set()).add(word)
        return out
    finally:
        con.close()


def search(query: str, items: list[dict] | None = None, wait: float = WAIT) -> dict:
    """{"found": {"source|id": {"n", "id", "role", "count", "before", "match", "after"}}, "left": conversations still to be read}"""
    words = [fold(word) for word in query.split()][:8]
    items = chats.list_chats(watching=True) if items is None else items
    if len("".join(words)) < 2:  # the page asks so when the person goes to the search field: the reading starts before the first letter
        catch_up(items)
        return {"found": {}, "left": _left}
    left = wait_for(items, wait)
    con = _open()
    con.create_function("spotted", 2, lambda word, folded: spot(word, folded) is not None, deterministic=True)
    try:
        keys: set[str] | None = None
        for word in sorted(words, key=len, reverse=True):  # every word somewhere in the conversation
            other = form(word)
            holds = {key for key, in con.execute("SELECT DISTINCT key FROM turns WHERE instr(fold, ?) > 0 OR (instr(fold, ?) > 0 AND spotted(?, fold))", (word, other[0] if other else word, word))}
            keys = holds if keys is None else keys & holds
            if not keys:
                return {"found": {}, "left": left}
        found = {}
        for item in items:
            key = _key(item)
            if key not in keys:
                continue
            if len(found) >= MOST:  # still in the list, only without the quotation
                found[key] = {"n": -1, "id": "", "role": "", "count": 1, "before": "", "match": "", "after": ""}
                continue
            best, count = None, 0
            for n, turn_id, role, text, folded in con.execute("SELECT n, id, role, text, fold FROM turns WHERE key = ? ORDER BY n", (key,)):
                holds = sum(spot(word, folded) is not None for word in words)
                if not holds:
                    continue
                count += holds == len(words)
                worth = (" ".join(words) in folded, holds, sum(word in folded for word in words), n)  # the words together, then most of them, then as they were typed, then the newest
                if best is None or worth > best[0]:
                    best = (worth, n, turn_id, role, text, folded)
            if best:
                found[key] = {"n": best[1], "id": best[2], "role": best[3], "count": max(1, count), **_quote(best[4], best[5], words)}
        return {"found": found, "left": left}
    finally:
        con.close()
