"""The live view: a stream of what is being said to the agents on this computer.

The page opens one stream. It carries the list of conversations and, when one is open, its turns as
they are written. The stream reads the same files as chats.py and never writes to them.
"""
from __future__ import annotations

import json
import time

from conversations import chats, cloud, exports
from conversations.reading import note, problems
from conversations.turns import bare

TICK = 0.4
LIST_EVERY = 1.5
PING_EVERY = 3.0  # also how soon it is known that the page has gone


def changed_from(old: list[dict], new: list[dict]) -> int:
    """The number of the first turn that is new or different; -1 when nothing changed."""
    if [turn["n"] for turn in old[:1]] != [turn["n"] for turn in new[:1]]:
        return new[0]["n"] if new else 0
    for before, after in zip(old, new):
        if before != after:
            return after["n"]
    if len(old) == len(new):
        return -1
    return new[len(old)]["n"] if len(new) > len(old) else new[-1]["n"] if new else 0


def stream(source: str, chat_id: str, send, sleep=time.sleep, near: bool = True) -> None:
    """Send events until send() fails because the page went away.

    chats: {"chats": [...], "whole": bool, "problems": [...]}, the list, whenever it changes. Not whole while
        sources are still being read for the first time. problems: places that could not be read.
    chat: {"id", "source", "title", "project", "state", "from": n, "total": n, "turns": [...]}; the turns
          from number "from" on replace what the page holds. The first one carries the whole window.
    state: {"state": ...}, when only what the agent is doing has changed.
    gone: {}, when the asked conversation is not on this computer.
    cloud: what cloud.view() says, whenever it changes: what the add-on for the browser is bringing from claude.ai.
    export: what exports.view() says, whenever it changes: the reading of a file with all conversations from Claude.

    near: while this page is open, what lies on Claude's servers is looked at every few seconds and not every minute.
    """
    watch = chats.Watch(source, chat_id) if chat_id else None
    turns: list[dict] | None = None
    state = ""
    listed = ""
    whole = False
    told: bool | None = None
    shown: dict = {}
    list_at = 0.0
    ping_at = time.monotonic()

    def look() -> None:
        nonlocal turns, state
        assert watch is not None
        try:
            chat = watch.read()
        except Exception as exc:  # one conversation that cannot be read does not stop the list
            note(f"open|{source}/{chat_id}", exc)
            chat = None
        if chat is None:
            if turns is None:
                turns = []
                send("gone", {})
                return
            try:
                now = watch.state()
            except Exception:
                now = ""
            if now and now != state:
                state = now
                send("state", {"state": state})
            return
        first = turns is None
        start = 0 if first else changed_from(turns, chat["turns"])
        if start < 0 and chat.get("state", "") == state:
            return
        turns = chat["turns"]
        state = chat.get("state", "")
        send("chat", {
            "id": chat["id"],
            "source": chat["source"],
            "title": chat.get("title") or "",
            "project": chat.get("project") or "",
            "updated": chat.get("updated") or "",
            "state": state,
            "link": chat.get("link") or "",
            "bare": bool(chat.get("bare")),
            "behind": chat.get("behind") or "",
            "there": chat.get("there") or "",
            "first": turns[0]["n"] if turns else 0,
            "total": turns[-1]["n"] + 1 if turns else 0,
            "from": start,
            "turns": bare([turn for turn in turns if start >= 0 and turn["n"] >= start]),
        })

    def tell(rows: list[dict], everything: bool) -> None:
        nonlocal listed, told
        troubles = problems()
        text = json.dumps([rows, troubles], sort_keys=True)
        if text != listed or everything != told:  # the page also has to know that nothing more is coming
            listed, told = text, everything
            send("chats", {"chats": rows, "whole": everything, "problems": troubles})

    while True:
        if near:
            cloud.looks(chat_id)
        if watch:
            look()
        for name, now_is in (("export", exports.view()), ("cloud", cloud.view())):
            if now_is != shown.get(name):
                shown[name] = now_is
                send(name, now_is)
        now = time.monotonic()
        if now - list_at >= LIST_EVERY:
            # The first time the page is sent what is there after each source, so nothing waits for the slowest one.
            tell(chats.list_chats(watching=True, each=None if whole else lambda rows: tell(rows, False)), True)
            list_at = time.monotonic()
            whole = True
        if time.monotonic() - ping_at >= PING_EVERY:
            ping_at = time.monotonic()
            send("ping", {})
        sleep(TICK)
