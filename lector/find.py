"""Search in what was said, in all conversations at once.

The list knows titles; this knows every word. The text of each conversation is read once, newest first, and kept in one small
database, ~/.lector/search.db, on this computer only; after that only conversations that changed are read again. Deleting the
file costs nothing but a slower next search.
"""
from __future__ import annotations

import os
import sqlite3
import threading
import unicodedata
from pathlib import Path

import chats
import kept

WAIT = 1.2  # a search waits this long for the reading before it answers with what is there so far
MOST = 200  # conversations with a quotation in one answer
AROUND = 60  # letters shown on each side of what was found
LETTERS = 60_000  # of one turn; pasted files can be much longer
VERSION = 1

_lock = threading.Lock()
_reading: threading.Thread | None = None
_left = 0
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
            con.execute("CREATE TABLE turns (key TEXT, n INTEGER, id TEXT, role TEXT, text TEXT, fold TEXT)")
            con.execute("CREATE INDEX turns_key ON turns (key, n)")
            con.execute(f"PRAGMA user_version={VERSION}")
    return con


def _key(item: dict) -> str:
    return item["source"] + "|" + item["id"]


def _stamp(item: dict) -> str:
    return f"{item.get('updated') or ''}|{item.get('turns') or 0}"


def _put(con: sqlite3.Connection, key: str, stamp: str, turns: list[dict]) -> None:
    rows = []
    for turn in turns:
        text = (turn.get("text") or "")[:LETTERS]
        if text.strip():
            rows.append((key, turn["n"], str(turn.get("id") or ""), turn["role"], text, fold(text)))
    with con:
        con.execute("DELETE FROM turns WHERE key = ?", (key,))
        con.executemany("INSERT INTO turns VALUES (?, ?, ?, ?, ?, ?)", rows)
        con.execute("INSERT OR REPLACE INTO talks VALUES (?, ?)", (key, stamp))


def _read(items: list[dict]) -> None:
    global _left, _reading
    con = None
    try:
        con = _open()
        for number, item in enumerate(items):
            try:
                turns = (chats.read_chat(item["source"], item["id"]) or {}).get("turns") or []
            except Exception:  # one conversation that cannot be read hides no other; the list says what is wrong with it
                turns = []
            _put(con, _key(item), _stamp(item), turns)
            with _more:
                _left = len(items) - number - 1
                _more.notify_all()
    except sqlite3.Error as exc:
        chats._note("search|" + str(place() or ""), exc)
    finally:
        if con is not None:
            con.close()
        with _more:
            _left, _reading = 0, None
            _more.notify_all()


def catch_up(items: list[dict]) -> None:
    """Starts reading what is new or has changed since the last search. Gone conversations are forgotten."""
    global _reading, _left
    with _lock:
        with _more:
            if _reading is not None:
                return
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
        if new:
            with _more:
                _left = len(new)
                _reading = threading.Thread(target=_read, args=(new,), daemon=True)
                _reading.start()


def _quote(text: str, folded: str, words: list[str]) -> dict:
    """The words around the place where most of the query stands together."""
    phrase = " ".join(words)
    at, size = folded.find(phrase), len(phrase)
    if at < 0:
        at, size = min((folded.find(word), len(word)) for word in words if word in folded)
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


def search(query: str, items: list[dict] | None = None, wait: float = WAIT) -> dict:
    """{"found": {"source|id": {"n", "id", "role", "count", "before", "match", "after"}}, "left": conversations still to be read}"""
    words = [fold(word) for word in query.split()][:8]
    items = chats.list_chats(watching=True) if items is None else items
    catch_up(items)  # also for an empty query: the page asks so when the person goes to the search field
    if len("".join(words)) < 2:
        return {"found": {}, "left": _left}
    with _more:
        _more.wait_for(lambda: _left == 0, wait)
        left = _left
    con = _open()
    try:
        keys: set[str] | None = None
        for word in sorted(words, key=len, reverse=True):  # every word somewhere in the conversation
            holds = {key for key, in con.execute("SELECT DISTINCT key FROM turns WHERE instr(fold, ?) > 0", (word,))}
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
                holds = sum(word in folded for word in words)
                if not holds:
                    continue
                count += holds == len(words)
                worth = (" ".join(words) in folded, holds, n)  # the words together, then most of them, then the newest
                if best is None or worth > best[0]:
                    best = (worth, n, turn_id, role, text, folded)
            if best:
                found[key] = {"n": best[1], "id": best[2], "role": best[3], "count": max(1, count), **_quote(best[4], best[5], words)}
        return {"found": found, "left": left}
    finally:
        con.close()
