"""The addresses for explaining: the answer of a model, whose plan pays, what was explained, and what the map sends."""
from __future__ import annotations

import contextlib
import json
import threading
import time
from collections.abc import Callable

from archlens.shared import seek
from archlens.shared.hosts import TooLarge
from archlens.shared.models import ModelError, pictures
from archlens.shared.signin import cursor_label, sign_in_state, start_login, submit_login_code
from explain import answers, packs, trees

# What a model may look up for a question in a conversation (source, id). The project behind it is known in projects/, which this
# folder does not import; serve.py puts the function here.
look_into: Callable[[str, str], seek.Look | None] = lambda source, chat_id: None  # noqa: E731


def config(page) -> None:
    page.send_json(200, answers.config())


def usage(page) -> None:
    provider = page.first("provider", "cursor")
    page.send_json(200, answers.usage_view(provider if provider in ("claude", "cursor") else "cursor"))


def login_state(page) -> None:
    page.send_json(200, sign_in_state())


def login(page) -> None:
    try:
        item = page.read_json(4000)
    except TooLarge:
        page.send_json(413, {"error": "request too large"})
        return
    except ValueError:
        page.send_json(400, {"error": "invalid JSON"})
        return
    provider = item.get("provider") if isinstance(item, dict) else ""
    try:
        if isinstance(item, dict) and isinstance(item.get("code"), str) and item.get("code").strip():
            state = submit_login_code(str(provider), item["code"])
        else:
            state = start_login(str(provider))
    except (ValueError, OSError) as exc:
        page.send_json(400, {"error": str(exc)})
        return
    page.send_json(200, {"ok": True, "login": state})


def waiting_packs(page) -> None:
    """archlens asks this to learn whether Lector is open."""
    page.send_json(200, {"ok": True, "lector": True, "pages": packs.pages()})


def live_packs(page) -> None:
    page.send_events(packs.stream)


def _pack(page, move: Callable[[str], object]) -> None:
    try:
        done = move(str(page.read_json(4000).get("id") or ""))
    except (ValueError, AttributeError):
        page.send_json(400, {"error": "which pack?"})
        return
    page.send_json(200 if done else 404, {"ok": bool(done), "pack": done if isinstance(done, dict) else None})


def take_pack(page) -> None:
    _pack(page, packs.take)


def put_pack_back(page) -> None:
    _pack(page, packs.put_back)


def all_trees(page) -> None:
    """Everything that was explained."""
    page.send_json(200, {"ok": True, **trees.listed()})


def one_tree(page) -> None:
    try:
        said = trees.load(page.first("id"))
    except ValueError as exc:
        page.send_json(400, {"error": str(exc)})
        return
    page.send_json(200, {"ok": True, "tree": said})


def keep_tree(page) -> None:
    """What was explained; without a tree it is forgotten."""
    try:
        item = page.read_json(trees.LARGEST)
        if not isinstance(item, dict) or "tree" not in item:
            raise ValueError("which tree?")
        trees.save(item.get("id"), item["tree"])
    except TooLarge:
        page.send_json(413, {"error": "too large"})
        return
    except (ValueError, OSError) as exc:
        page.send_json(400, {"error": str(exc)})
        return
    page.send_json(200, {"ok": True})


def look(page) -> None:
    """A model that answers a question looks something up."""
    try:
        code, said = seek.mcp(page.url.path[6:], page.read_json(200_000))
    except ValueError:
        code, said = 400, {"error": "invalid JSON"}
    page.send_json(code, said) if said is not None else page.send_bytes(code, b"", "application/json")


def generate(page) -> None:
    """An answer, sent as it is written. Lines that begin with @@ are not part of it (docs/api.md)."""
    try:
        item = page.read_json(4_000_000)  # with the photograph of a drawing
    except TooLarge:
        page.send_json(413, {"error": "prompt too large"})
        return
    except ValueError:
        page.send_json(400, {"error": "invalid JSON"})
        return
    item = item if isinstance(item, dict) else {}
    prompt = item.get("prompt")
    if not isinstance(prompt, str) or not prompt.strip():
        page.send_json(400, {"error": "empty prompt"})
        return
    provider = item.get("provider") if item.get("provider") in ("claude", "cursor") else "claude"
    tier = item.get("tier") if item.get("tier") in ("standard", "best", "quick", "clear") else "standard"
    at = item.get("look") if isinstance(item.get("look"), dict) else None  # the conversation whose project may be read for this answer
    eyes = look_into(str(at.get("source") or ""), str(at.get("id") or "")) if at else None
    if at and not eyes:
        prompt = seek.without(prompt)
    cancelled = threading.Event()
    started = False

    def begin() -> None:
        nonlocal started
        if started:
            return
        page.send_response(200)
        page.send_header("Content-Type", "text/plain; charset=utf-8")
        page.send_header("Cache-Control", "no-store")
        page.send_header("Connection", "close")
        page.end_headers()
        started = True

    spoke = False

    def write(piece: str) -> None:
        nonlocal spoke
        begin()
        spoke = spoke or not piece.startswith("@@WAIT ")
        try:
            page.wfile.write(piece.encode("utf-8"))
            page.wfile.flush()
        except OSError:
            cancelled.set()
            raise ModelError("Cancelled.")

    told = ("", 0.0)

    def tell(stage: str, **more: object) -> None:
        """What happens before the first word, about once a second. It also shows whether the page still waits."""
        nonlocal told
        if stage != told[0] or stage in ("search", "look") or time.monotonic() - told[1] > 1:
            told = (stage, time.monotonic())
            write("@@WAIT " + json.dumps({"on": stage, **more}) + "\n")

    try:
        def ask() -> dict:
            return answers.run_cursor(prompt, write, cancelled, tell, eyes) if provider == "cursor" else answers.run_claude(prompt, tier, write, cancelled, tell, item.get("web") is True, eyes, f"http://127.0.0.1:{page.server.server_address[1]}", pictures(item.get("pictures")), item.get("free") is True)

        with eyes or contextlib.nullcontext():
            try:
                usage = ask()
            except ModelError as exc:
                if not exc.passing or spoke or cancelled.wait(answers.RETRY_AFTER):
                    raise
                tell("retry", turn=1, why=str(exc)[:80])  # the program or the way to it stumbled before the first word
                usage = ask()
        if eyes and eyes.seen:
            usage["read"] = eyes.seen[:20]
        usage["provider"] = provider
        if provider == "cursor":
            usage["model"] = cursor_label()
        answers.add_usage(provider, usage)
        begin()
        tail = "\n@@USAGE " + json.dumps(usage) + "\n"
        page.wfile.write(tail.encode("utf-8"))
        page.wfile.flush()
    except ModelError as exc:
        if cancelled.is_set():
            return
        if started:
            try:
                page.wfile.write(("\n@@ERROR " + json.dumps({"error": str(exc)}) + "\n").encode("utf-8"))
                page.wfile.flush()
            except OSError:
                pass
        else:
            page.send_json(502, {"error": str(exc)})
    except OSError:
        cancelled.set()


GET = {
    "/api/config": config,
    "/api/usage": usage,
    "/api/login": login_state,
    "/api/packs": waiting_packs,
    "/api/packs/live": live_packs,
    "/api/trees": all_trees,
    "/api/tree": one_tree,
}
POST = {
    "/api/generate": generate,
    "/look/": look,
    "/api/login": login,
    "/api/packs/take": take_pack,
    "/api/packs/back": put_pack_back,
    "/api/tree": keep_tree,
}
