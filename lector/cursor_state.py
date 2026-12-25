"""How the newer versions of Cursor keep a conversation: a tree of small pieces, each kept under the hash of what is in it.

The root names the turns, a turn names the message of the person and the steps of the agent, and every one of them is a
piece of its own, written as a protobuf. The same tree lies in ~/.cursor/chats/*/*/store.db (table blobs), in the sessions
of the agent host and in state.vscdb (keys agentKv:blob:…). The numbers of the fields are those of Cursor's own package
@cursor/sdk 1.7.0. Nothing here knows about files: whoever calls gives a way to get a piece by its hash.
"""
from __future__ import annotations

import base64
import hashlib
import json
import re
from collections.abc import Callable, Iterable

Piece = Callable[[bytes], "bytes | None"]
TOOLS = {1: "Shell", 3: "Delete", 4: "Glob", 5: "Grep", 8: "Read", 9: "TodoWrite", 12: "Edit", 13: "LS", 14: "ReadLints", 15: "MCP", 16: "SemanticSearch", 17: "CreatePlan",
         18: "WebSearch", 19: "Task", 21: "ReadMcpResource", 23: "AskQuestion", 24: "Fetch", 25: "SwitchMode", 28: "GenerateImage", 30: "ComputerUse", 37: "WebFetch",
         42: "Await", 44: "GetMcpTools", 55: "SendMessage", 58: "SendToUser", 69: "SearchConversations", 79: "WriteCanvas", 82: "XSearch", 1000: "Execute"}
# what of the arguments says what was touched: number of the field -> the name that the other readers use for it
ARGS = {1: {1: "command", 15: "description"}, 3: {1: "path"}, 4: {2: "glob_pattern"}, 5: {1: "pattern"}, 8: {1: "path"}, 12: {1: "path", 6: "content"}, 13: {1: "path"},
        15: {5: "title", 1: "query"}, 16: {1: "query"}, 18: {1: "search_term"}, 19: {1: "description"}, 24: {1: "url"}, 37: {1: "url"}, 69: {1: "query"}, 79: {3: "title"}, 82: {1: "query"}}
QUIET = {9, 10, 22, 32, 39, 48}  # its own notes and bookkeeping: neither said to the person nor done to anything
BESIDE = {54, 57, 59, 60}  # stand beside the tool in the same message


def fields(data: bytes) -> list[tuple[int, object]]:
    """Every field of a protobuf in its order: bytes for what has a length, a number for the rest. Raises ValueError when it is none."""
    found, at, size = [], 0, len(data)

    def number() -> int:
        nonlocal at
        value = shift = 0
        while at < size and shift < 70:
            byte = data[at]
            at += 1
            value |= (byte & 0x7F) << shift
            if byte < 0x80:
                return value
            shift += 7
        raise ValueError("no number")

    while at < size:
        key = number()
        kind, name = key & 7, key >> 3
        if not name:
            raise ValueError("no field")
        if kind == 0:
            found.append((name, number()))
            continue
        length = {1: 8, 5: 4}.get(kind) if kind != 2 else number()
        if length is None or at + length > size:
            raise ValueError("no protobuf")
        found.append((name, data[at:at + length]))
        at += length
    return found


def _fields(data: bytes | None) -> list[tuple[int, object]]:
    try:
        return fields(data) if data else []
    except ValueError:
        return []


def _all(rows: list[tuple[int, object]], name: int) -> list[bytes]:
    return [value for number, value in rows if number == name and isinstance(value, bytes)]


def _first(rows: list[tuple[int, object]], name: int) -> bytes:
    return next(iter(_all(rows, name)), b"")


def _text(raw: bytes) -> str:
    return raw.decode("utf-8", "replace")


def _time(rows: list[tuple[int, object]], *names: int) -> int:
    """Milliseconds, 0 when it is not written down."""
    return next((value for name in names for number, value in rows if number == name and isinstance(value, int) and 1_500_000_000_000 < value < 9_000_000_000_000), 0)


def _asked(raw: bytes) -> str:
    """A question of the agent with what can be chosen."""
    rows = _fields(raw)
    options = [_text(_first(_fields(option), 2) or _first(_fields(option), 1)) for option in _all(rows, 3)]
    return "\n".join([_text(_first(rows, 5) or _first(rows, 2)), *(f"- {option}" for option in options if option)]).strip()


def _tool(raw: bytes, piece: Piece, deep: int = 0) -> tuple[str, dict | None]:
    """(what the call says to the person, {name, args} of the call)."""
    number, body = next(((n, v) for n, v in _fields(raw) if n not in BESIDE and isinstance(v, bytes)), (0, b""))
    call = _fields(body)
    if number == 34 and deep < 2:  # one that was too long: the whole of it is a piece of its own
        whole = piece(_first(call, 1))
        return _tool(_first(_fields(whole), 2), piece, deep + 1) if whole else ("", None)
    if not number or number in QUIET:
        return "", None
    args = _fields(_first(call, 1))
    if number == 23:
        return "\n\n".join(filter(None, map(_asked, _all(args, 2)))), {"name": TOOLS[23], "args": {}}
    if number == 17:  # in the mode that plans, the plan is the answer
        return _text(_first(args, 1)), {"name": TOOLS[17], "args": {"title": _text(_first(args, 4))}}
    if number in (55, 58, 49):  # words for the person, sent with a tool
        said = _first(args, 1)
        inner = _first(_fields(said), 1) if number == 55 else said
        return "\n\n".join(filter(None, [_text(inner), *(map(_asked, _all(args, 6)) if number == 55 else ())])), None
    names = ARGS.get(number, {})
    told = {names[n]: _text(value) for n, value in args if n in names and isinstance(value, bytes)}
    if number == 1 and _all(call, 3):
        told["description"] = _text(_first(call, 3))
    if number == 14:
        told["path"] = _text(_first(args, 1))
    return "", {"name": told.get("title") or TOOLS[15] if number == 15 else TOOLS.get(number, "Tool"), "args": told}


def _person(raw: bytes, piece: Piece) -> dict | None:
    rows = _fields(raw)
    said = _text(_first(rows, 1)).strip()
    if not said and _all(rows, 18):
        said = _text(piece(_first(rows, 18)) or b"").strip()
    if any(number == 5 and value == 1 for number, value in rows):
        return None  # written by the program and not by a person
    return {"role": "user", "text": said, "id": _text(_first(rows, 2)), "at": _time(rows, 25)} if said else None


def _step(raw: bytes, piece: Piece) -> dict | None:
    for number, value in _fields(raw):
        if number == 1 and isinstance(value, bytes):
            rows = _fields(value)
            said = _text(_first(rows, 1)).strip()
            return {"role": "assistant", "text": said, "at": _time(rows, 3, 2)} if said else None
        if number == 2 and isinstance(value, bytes):
            said, tool = _tool(value, piece)
            return {"role": "assistant", "text": said.strip(), "tool": tool, "at": _time(_fields(value), 60, 59)} if said.strip() or tool else None
    return None  # thinking is not shown


def _turn(raw: bytes, get: Callable[[bytes], bytes], piece: Piece) -> list[dict]:
    rows = _fields(raw)
    agent, shell = _fields(_first(rows, 1)), _fields(_first(rows, 2))
    if shell:
        command, out = _text(_first(_fields(get(_first(shell, 1))), 1)), _fields(get(_first(shell, 2)))
        said = "\n".join(filter(None, [_text(_first(out, 1)).strip(), _text(_first(out, 2)).strip()]))
        return [{"role": "user", "text": "$ " + command, "at": 0}, *([{"role": "assistant", "text": f"```\n{said}\n```", "at": 0}] if said else [])] if command else []
    asked = _person(get(_first(agent, 1)), piece)
    return [entry for entry in [asked, *(_step(get(step), piece) for step in _all(agent, 2))] if entry]


def conversation(root: bytes, piece: Piece) -> list[dict]:
    """What was said and done, in its order: {role, text, id?, at (milliseconds or 0), tool?: {name, args}}."""

    def get(ref: bytes) -> bytes:
        """A piece by its hash; some versions write a short one in the place of its hash."""
        return (piece(ref) if len(ref) == 32 else ref) or b""

    return [entry for ref in _all(_fields(root), 8) for entry in _turn(get(ref), get, piece)]


def whole(root: bytes, piece: Piece) -> bool:
    """Whether every turn that the root names is really there; Cursor also marks a root whose older turns it has thrown away."""
    rows = _fields(root)
    return not any(number == 55 and value == 1 for number, value in rows) and all(len(ref) != 32 or piece(ref) for ref in _all(rows, 8))


def messages(root: bytes, piece: Piece) -> list[dict]:
    """The other form of the same: messages as they went to the model, each a JSON. After a summary the older ones are gone from it."""
    found = []
    for ref in _all(_fields(root), 1):
        try:
            message = json.loads((piece(ref) if len(ref) == 32 else ref) or b"null")
        except ValueError:
            continue
        if isinstance(message, dict):
            found.append(message)
    return found


def root_among(pieces: Iterable[tuple[bytes, bytes]]) -> bytes:
    """The root when nothing names it: the piece that names the most turns there are."""
    known = dict(pieces)
    best, most = b"", 0
    for data in known.values():
        if len(data) < 34 or data[:1] == b"{":
            continue
        turns = sum(ref in known for ref in _all(_fields(data), 8))
        if turns >= max(most, 1):  # of two that name as many, the later one
            best, most = data, turns
    return best


def loose(pieces: Iterable[bytes]) -> list[dict]:
    """The last way: the turns that are there although no root names them, in the order in which they were written."""
    pieces = list(pieces)
    known = {_hash(data): data for data in pieces}
    found = []
    for data in pieces:
        agent = _fields(_first(_fields(data), 1)) if data[:1] == b"\n" else []
        if len(_first(agent, 1)) == 32 and _first(agent, 1) in known:
            found.append(_turn(data, lambda ref: known.get(ref, b"") if len(ref) == 32 else ref, known.get))
    last: dict[str, list[dict]] = {}
    for turn in found:  # a turn is written again with every step: the last one has them all
        if turn and turn[0]["role"] == "user":
            last[turn[0].get("id") or turn[0]["text"]] = turn
    return [entry for turn in last.values() for entry in turn]


def _hash(data: bytes) -> bytes:
    return hashlib.sha256(data).digest()


def packed(value: object) -> bytes:
    """The root as state.vscdb writes it into a conversation: "~" and base64, or hex."""
    if not isinstance(value, str) or not value.strip():
        return b""
    text = value.strip()
    if re.fullmatch(r"(?:[0-9a-fA-F]{2})+", text):
        return bytes.fromhex(text)
    try:
        text = text.removeprefix("~").replace("-", "+").replace("_", "/")
        return base64.b64decode(text + "=" * (-len(text) % 4))
    except ValueError:
        return b""
