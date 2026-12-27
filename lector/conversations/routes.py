"""The addresses for the conversations: the list, one of them, the stream, the search, and what comes from claude.ai."""
from __future__ import annotations

import tempfile
from pathlib import Path

from archlens.shared.hosts import TooLarge
from conversations import chats, cloud, exports, find, live
from conversations.turns import bare

EXPORT_MAX = 4_000_000_000


def listed(page) -> None:
    page.send_json(200, {"ok": True, "chats": chats.list_chats()})


def one(page) -> None:
    parts = page.url.path.strip("/").split("/")
    chat = chats.read_chat(parts[2], parts[3]) if len(parts) == 4 else None
    if not chat:
        page.send_json(404, {"error": "chat not found"})
        return
    chat["turns"] = bare(chat["turns"])
    page.send_json(200, {"ok": True, "chat": chat})


def stream(page) -> None:
    source, chat_id = page.talk()
    page.send_events(lambda send: live.stream(source, chat_id, send, near="far" not in page.query))


def search(page) -> None:
    """What was said, in all conversations."""
    page.send_json(200, {"ok": True, **find.search(page.first("q")[:200])})


def sources(page) -> None:
    """How many conversations come from where, and what could not be read."""
    page.send_json(200, {"ok": True, "sources": chats.report()})


def cloud_state(page) -> None:
    """What the add-on for the browser has brought and what it is doing."""
    page.send_json(200, {"ok": True, "cloud": cloud.view()})


def cloud_sync(page) -> None:
    try:
        item = page.read_json(cloud.LARGEST)
        if not isinstance(item, dict):
            raise ValueError("not a message")
        page.send_json(200, cloud.take(item))
    except TooLarge:
        page.send_json(413, {"error": "too large"})
    except ValueError as exc:
        page.send_json(400, {"error": str(exc)})


def cloud_addon(page) -> None:
    """Shows the folder with the add-on, to be chosen in the browser."""
    page.send_json(200, {"ok": True, "shown": cloud.show()})


def export(page) -> None:
    """A file with all conversations from Claude, as the page sends it. It can be larger than the memory, so it goes to the disk piece by
    piece. It is not kept, only what is in it."""
    page.close_connection = True
    left = int(page.headers.get("Content-Length") or 0)
    if not 0 < left <= EXPORT_MAX:
        page.send_json(413 if left else 400, {"error": "other"})
        return
    name = page.first("name").replace("\\", "/").rsplit("/", 1)[-1][:200]
    with tempfile.TemporaryDirectory(prefix="lector-export-") as folder:
        path = Path(folder) / ("export" + (Path(name).suffix.lower() if name.lower().endswith((".zip", ".json", ".jsonl")) else ".zip"))
        with path.open("wb") as file:
            while left > 0:
                piece = page.rfile.read(min(left, 1 << 20))
                if not piece:
                    return
                file.write(piece)
                left -= len(piece)
        try:
            page.send_json(200, {"ok": True, **exports.take(path, name)})
        except exports.NotAnExport as exc:
            page.send_json(400, {"error": str(exc)})


GET = {
    "/api/chats": listed,
    "/api/chats/": one,
    "/api/live": stream,
    "/api/find": search,
    "/api/chat-sources": sources,
    "/api/claude/cloud": cloud_state,
}
POST = {"/api/claude/sync": cloud_sync, "/api/claude/addon": cloud_addon, "/api/claude/export": export}
