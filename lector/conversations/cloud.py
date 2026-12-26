"""What Claude keeps on its servers and not on this computer: conversations of claude.ai and the Claude Code sessions that run
in the cloud (claude.ai/code).

The add-on for the browser (lector/addon) brings them. It runs in the browser in which the person is signed in to Claude, reads
their own conversations there, and hands them to this server and to nobody else. No password, cookie or token comes here.

A conversation of claude.ai is kept like one from Claude's export (kept.py). A session in the cloud is written down as Claude Code
writes its sessions on this computer, one file each in ~/.lector/cloud/<project>, so that everything that reads those (the list,
the live view, the search) reads these too.
"""
from __future__ import annotations

import base64
import hashlib
import json
import os
import re
import subprocess
import sys
import threading
import time
from pathlib import Path

from conversations import chats, kept
from conversations.reading import read_lines
from conversations.sources import claude_web
from conversations.turns import ID_RE

ADDON = Path(__file__).resolve().parents[1] / "addon"
AWAY = 200.0  # the add-on speaks every minute; after this long without a word the browser is closed
LARGEST = 64_000_000
HOLD = 20.0  # so long the add-on waits here for a word; the browser gives up a request after 30 seconds
OPEN, LIST = float(os.environ.get("LECTOR_NEAR") or 8), 25.0  # how often the conversation on the screen and the lists are looked at while somebody looks at Lector
STATE = ("on", "done", "total", "error")
state: dict = {"on": "", "done": 0, "total": 0, "error": ""}
_heard = 0.0
_looks: dict[str, float] = {}  # what is on a screen now: the id of a conversation, or "", and when it was last seen there
_asked = {"open": 0.0, "list": 0.0}  # when the add-on was last sent to look
_lock = threading.Lock()
_counted: tuple = ()
_known: dict[str, tuple[tuple, set[str], str]] = {}  # of each file: how it looked, the ids in it, its last time


def manifest() -> dict:
    return json.loads((ADDON / "manifest.json").read_text(encoding="utf-8"))


def origin() -> str:
    """The address under which the add-on speaks. The browser makes it from the key in the manifest and no web page can take it."""
    digest = hashlib.sha256(base64.b64decode(manifest()["key"])).hexdigest()[:32]
    return "chrome-extension://" + "".join(chr(ord("a") + int(digit, 16)) for digit in digest)


def view() -> dict:
    """What the page shows about the add-on: whether it is there, what it is doing, and how much has come."""
    global _counted
    now = kept.stamp()
    if not _counted or _counted[0] != now:
        whole, have, code = kept.heads(), kept.listed("chat"), kept.listed("code")
        _counted = (now, bool(kept.file_key("addon")), [sum(1 for chat_id in have if chat_id in whole), len(have)], [sum(1 for head in code.values() if "at" in head), len(code)])
    return {**state, "can": kept.place() is not None, "here": bool(_heard) and time.monotonic() - _heard < AWAY, "ever": _counted[1],
            "folder": str(ADDON), "chats": _counted[2], "code": _counted[3]}


def show() -> bool:
    """Open the folder with the add-on in the file manager. False when there is none to open it with."""
    try:
        if os.name == "nt":
            os.startfile(str(ADDON))  # type: ignore[attr-defined]
        else:
            subprocess.Popen(["open" if sys.platform == "darwin" else "xdg-open", str(ADDON)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    except OSError:
        return False
    return True


def looks(chat_id: str) -> None:
    """Somebody has Lector on the screen, with this conversation open. The live view says so as long as it runs."""
    if len(_looks) > 50:
        _looks.clear()
    _looks[chat_id] = time.monotonic()


def _errand() -> dict | None:
    """What the add-on should look at now: the conversation on the screen, more seldom the lists, and nothing while nobody looks."""
    now = time.monotonic()
    seen = [chat_id for chat_id, at in list(_looks.items()) if now - at < 3]
    if not seen:
        return None
    if now - _asked["list"] >= (LIST if state["on"] != "signin" else 2 * LIST):
        _asked.update(open=now, list=now)
        return {"go": "lists"}
    if state["on"] == "ready" and now - _asked["open"] >= OPEN:
        for kind in ("code", "chat"):
            known = kept.listed(kind)
            for chat_id in seen:
                if chat_id in known and not known[chat_id].get("archived"):
                    _asked["open"] = now
                    return {"go": kind, "id": chat_id, "at": known[chat_id].get("at") or ""}
    return None


def wait(sleep=time.sleep) -> dict:
    """The add-on asks what to do and is held until there is something, so it need not ask again and again."""
    end = time.monotonic() + HOLD
    while time.monotonic() < end:
        errand = _errand()
        if errand:
            return errand
        sleep(.25)
    return {"go": ""}


def take(item: dict) -> dict:
    """One message of the add-on."""
    global _heard
    do = item.get("do")
    if not _heard:
        kept.file_done("addon", str(item.get("v") or "1"))
    _heard = time.monotonic()
    if do == "state":
        state.update({key: item[key] for key in STATE if isinstance(item.get(key), (str, int))})
        state["error"] = str(state["error"])[:200]
    elif do == "list":
        return {"ok": True, "need": _list(str(item.get("kind")), item.get("rows"))}
    elif do == "text":
        return {"ok": True, "new": _text(item)}
    elif do == "wait":
        return {"ok": True, **wait()}
    elif do == "hello":
        _asked["list"] = time.monotonic()  # it is about to read the lists
    else:
        raise ValueError("what should be done?")
    return {"ok": True, "v": manifest()["version"]}


def _said(row: dict, *names: str) -> str:
    return next((row[name].strip() for name in names if isinstance(row.get(name), str) and row[name].strip()), "")


def _repo(row: dict) -> str:
    """The repository a session works in: the name at the end of the first address that looks like one."""
    def walk(value: object, deep: int = 0) -> str:
        if isinstance(value, dict):
            for key in ("url", "repo", "repository", "full_name"):
                found = re.search(r"([\w.-]+?)(?:\.git)?/?$", value[key]) if isinstance(value.get(key), str) else None
                if found and "/" in value[key]:
                    return found.group(1)
        inner = value.values() if isinstance(value, dict) else value if isinstance(value, list) else ()
        return next((name for item in inner if deep < 6 for name in [walk(item, deep + 1)] if name), "")

    return re.sub(r"[^\w.-]", "", walk({key: row[key] for key in ("session_context", "sources", "config", "outcomes") if key in row})).strip(".")[:80]


def _list(kind: str, rows: object) -> dict[str, str]:
    """Remember what there is, and say what of it is not here yet: {id: the last event that is known, or ""}."""
    if kind not in ("chat", "code") or not isinstance(rows, list):
        raise ValueError("which list?")
    known, whole, news, need = kept.listed(kind), kept.heads(), {}, {}
    for row in rows:
        chat_id = str(row.get("uuid") or row.get("id") or "") if isinstance(row, dict) else ""
        if not ID_RE.match(chat_id) or row.get("is_temporary") is True:
            continue
        old = known.get(chat_id) or {}
        now = {**old, "title": _said(row, "name", "title"), "updated": _said(row, "updated_at", "last_event_at", "created_at")}
        if kind == "code":
            now["repo"] = _repo(row) or old.get("repo") or ""
            now["archived"] = "archived" in str(row.get("session_status") or row.get("status") or "").lower()
        else:
            now["archived"] = bool(row.get("is_archived") or row.get("archived"))
        if now != old:
            news[chat_id] = now
        fresh = whole.get(chat_id) if kind == "chat" else None
        if old.get("tried") != now["updated"] and not (fresh and kept.when(fresh["updated"]) >= kept.when(now["updated"]) > 0):
            need[chat_id] = old.get("at") or ""
        if kind == "code" and old.get("at") and now["title"] != old.get("title"):
            _write(chat_id, now, [])
    kept.list_in(kind, news)
    return need


def _text(item: dict) -> int:
    """The text of one conversation. "last" says that no more of it follows now; whatever came of it, it is not asked for again
    until claude.ai says that it has changed."""
    kind, chat_id = str(item.get("kind")), str(item.get("id") or "")
    if kind not in ("chat", "code") or not ID_RE.match(chat_id):
        raise ValueError("which conversation?")
    head = {**(kept.listed(kind).get(chat_id) or {})}
    new = 0
    if kind == "chat" and isinstance(item.get("talk"), dict):
        talk = claude_web.claude_talk({**item["talk"], "uuid": chat_id})
        if talk:
            new = kept.keep([(talk[0], talk[1], talk[2] or head.get("updated") or "", talk[3])])
    elif kind == "code" and isinstance(item.get("events"), list):
        new = _write(chat_id, head, [row for row in map(row_of, item["events"]) if row])
    if item.get("last", True):
        head["tried"] = str(item.get("updated") or head.get("updated") or "")
        if kind == "code":
            head["at"] = str(item.get("at") or head.get("at") or "")
        kept.list_in(kind, {chat_id: head})
    if new:
        chats.look_again("web" if kind == "chat" else "claude")
    return new


def row_of(event: object) -> dict | None:
    """One event of a session as a line of a Claude Code transcript; None for what is not said by the person or the agent.
    Results of tools are left out, nothing here shows them and they are most of the weight."""
    if not isinstance(event, dict):
        return None
    kind = event.get("type") if event.get("type") in ("user", "assistant") else next((name for name in ("user", "assistant") if isinstance(event.get(name), dict)), "")
    layers = [event]
    for name in (kind, "internal_anthropic_catchall", "payload", "data"):
        layers.extend(layer[name] for layer in list(layers) if isinstance(layer.get(name), dict))

    def look(*names: str) -> object:
        return next((layer[name] for name in names for layer in layers if layer.get(name) not in (None, "")), None)

    message = look("message")
    if not kind or not isinstance(message, dict) or look("parent_tool_use_id") or any(look(name) is True for name in ("isMeta", "isSynthetic", "is_synthetic", "isReplay", "isSidechain")):
        return None
    content = message.get("content")
    if isinstance(content, list):
        blocks = []
        for block in content:
            name = block.get("type") if isinstance(block, dict) else ""
            if name == "text" and isinstance(block.get("text"), str) and block["text"].strip():
                blocks.append({"type": "text", "text": block["text"]})
            elif name == "tool_use":
                blocks.append({key: block[key] for key in ("type", "id", "name", "input") if key in block})
            elif name == "tool_result":
                blocks.append({"type": "tool_result"})
        content = blocks
    if not content or not isinstance(content, (str, list)):
        return None
    return {
        "type": kind, "uuid": str(look("uuid") or look("id") or ""), "timestamp": str(look("timestamp", "created_at") or ""),
        "message": {"role": kind, "content": content, **{key: message[key] for key in ("id", "stop_reason") if isinstance(message.get(key), str)}},
    }


def _file(chat_id: str, head: dict) -> Path | None:
    root = kept.cloud()
    if root is None:
        return None
    try:  # a session stays where it was begun, also when its repository is learned later
        there = next(root.glob("*/" + chat_id + ".jsonl"), None) if root.is_dir() else None
    except OSError:
        there = None
    return there or root / (head.get("repo") or "Claude Code") / (chat_id + ".jsonl")


def _title_row(head: dict) -> dict:
    return {"type": "custom-title", "customTitle": head.get("title") or ""}


def _write(chat_id: str, head: dict, rows: list[dict]) -> int:
    """Add the rows that are not in the file yet, and its new title. A row older than the last one is put in its place."""
    path = _file(chat_id, head)
    if path is None:
        return 0
    with _lock:
        lines = lambda some: "".join(json.dumps(row, ensure_ascii=False) + "\n" for row in some)
        key = kept.stat_of(path)
        if key and (_known.get(str(path)) or ((), 0, 0))[0] != key:
            there = [row for row in read_lines(path) if row.get("uuid")]
            _known[str(path)] = (key, {row["uuid"] for row in there}, max((row.get("timestamp") or "" for row in there), default=""))
        _, ids, last = _known.get(str(path)) or ((), set(), "")
        new = []
        for row in rows:
            if row["uuid"] and row["uuid"] not in ids:
                ids.add(row["uuid"])
                new.append(row)
        if not new and not key:
            return 0
        new.sort(key=lambda row: row["timestamp"])
        path.parent.mkdir(parents=True, exist_ok=True)
        if key and new and new[0]["timestamp"] < last:
            every = sorted([row for row in read_lines(path) if row.get("uuid")] + new, key=lambda row: row.get("timestamp") or "")
            draft = path.with_suffix(".new")
            draft.write_text(lines([_title_row(head), *every]), encoding="utf-8", newline="\n")
            os.replace(draft, path)
        else:
            with open(path, "a", encoding="utf-8", newline="\n", opener=lambda name, flags: os.open(name, flags, 0o600)) as file:
                file.write(lines([_title_row(head), *new]))
        last = max([last, *(row["timestamp"] for row in new)])
        when = kept.when(last)
        if when:  # how long an agent has been silent is read from the time of its file
            os.utime(path, (when, when))
        _known[str(path)] = (kept.stat_of(path), ids, last)
        return len(new)

