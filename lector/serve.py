"""Local Lector server: choose whether lessons use the Claude plan or the Cursor plan.

Open the address this prints. In the page, Usage chooses the source.
Cursor runs Grok 4.7, effort low, context 256k, or the nearest model that it offers, through the signed-in
Cursor CLI. Claude uses the signed-in Claude Code CLI, or ANTHROPIC_API_KEY
when that key is set and Claude Code is not signed in. Sign-in starts from the page.
"""
from __future__ import annotations

import contextlib
import http.client
import json
import os
import socket
import tempfile
import threading
import time
import urllib.error
import urllib.request
from datetime import date
from http.server import BaseHTTPRequestHandler
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import beside  # noqa: F401  (first: it finds archlens, which the others need)

from projects import around, every, known, maps
from conversations import chats, cloud, exports, find, live
from conversations.turns import bare
from days import days
from explain import packs, trees
from archlens.shared import models, seek, settings, version
from archlens.shared.hosts import OwnNames, Server
from archlens.shared.models import ModelError as GenerateError
from archlens.shared.signin import NAMES, claude_status, cursor_label, login_view, providers, sign_in_state, start_login, submit_login_code

ROOT = Path(__file__).resolve().parent
INDEX = ROOT / "index.html"
HOST = "127.0.0.1"
PORT = int(os.environ.get("LECTOR_PORT") or "7331")

CLAUDE_STANDARD = os.environ.get("LECTOR_CLAUDE_STANDARD") or "claude-sonnet-5-6"
CLAUDE_BEST = os.environ.get("LECTOR_CLAUDE_BEST") or "claude-opus-5-6"
CLAUDE_QUICK = os.environ.get("LECTOR_CLAUDE_QUICK") or "claude-haiku-5-5"
# Dollars per million tokens, used only to estimate Claude API spend on this machine.
CLAUDE_RATES = {
    CLAUDE_QUICK: (0.10, 0.50),
    CLAUDE_STANDARD: (2.0, 10.0),
    CLAUDE_BEST: (4.0, 20.0),
}

EXPORT_MAX = 4_000_000_000
USAGE_PATH = Path(os.environ.get("LECTOR_USAGE") or (Path.home() / ".lector" / "usage.json"))
_usage_lock = threading.Lock()


def load_usage() -> dict:
    try:
        data = json.loads(USAGE_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        data = {}
    if not isinstance(data, dict):
        data = {}
    data.setdefault("claude", {})
    data.setdefault("cursor", {})
    return data


def add_usage(provider: str, usage: dict) -> None:
    day = date.today().isoformat()
    month = day[:7]
    with _usage_lock:
        data = load_usage()
        bucket = data.setdefault(provider, {})
        for key in (day, month):
            row = bucket.setdefault(key, {"inputTokens": 0, "outputTokens": 0, "cost": 0.0, "calls": 0})
            row["inputTokens"] = int(row.get("inputTokens") or 0) + int(usage.get("inputTokens") or 0)
            row["outputTokens"] = int(row.get("outputTokens") or 0) + int(usage.get("outputTokens") or 0)
            row["cost"] = float(row.get("cost") or 0) + float(usage.get("cost") or 0)
            row["calls"] = int(row.get("calls") or 0) + 1
        USAGE_PATH.parent.mkdir(parents=True, exist_ok=True)
        USAGE_PATH.write_text(json.dumps(data, indent=2), encoding="utf-8")


def usage_view(provider: str) -> dict:
    data = load_usage().get(provider) or {}
    day = date.today().isoformat()
    month = day[:7]
    empty = {"inputTokens": 0, "outputTokens": 0, "cost": 0.0, "calls": 0}
    return {
        "provider": provider,
        "today": data.get(day) or empty,
        "month": data.get(month) or empty,
        "model": cursor_label() if provider == "cursor" else "Claude API",
    }


def config() -> dict:
    try:
        ready = providers()
    except Exception as exc:  # the page must still learn that the server is here, or it shows no conversations
        ready = {name: {"available": False, "signedIn": False, "installed": False, "reason": str(exc)[:200]} for name in ("claude", "cursor")}
    return {
        "ok": True,
        "hasKey": ready["claude"]["available"],
        "models": {"standard": CLAUDE_STANDARD, "best": CLAUDE_BEST, "quick": CLAUDE_QUICK},
        "providers": ready,
        "login": login_view(),
    }


RETRY_AFTER = float(os.environ.get("LECTOR_RETRY_AFTER") or 1.5)  # seconds before the one more try after a passing failure
SILENCE = float(os.environ.get("LECTOR_SILENCE") or 120)  # so long a program may say nothing at all
AT_ONCE = ("\n\nA person is waiting in front of the screen and sees nothing until your first characters arrive. Begin with the first line "
           "of the output right away. A quick good answer beats a perfect late one.")


def no_tell(stage: str, **more: object) -> None:
    """Nobody waits for the stages."""


def run_cursor(prompt: str, write, cancelled: threading.Event, tell=no_tell, eyes: seek.Look | None = None) -> dict:
    if eyes:  # our tools cannot be handed to Cursor, so it asks for a look in its answer
        return seek.rounds(eyes, prompt, lambda asked, to: run_cursor(asked, to, cancelled, tell), write, tell)
    wrapped = ("Answer the Lector request below. Do not use tools. Do not read or change files. Do not run commands. Reply with only the answer the request asks for, with no preamble.\n\n"
               "<<<LECTOR\n" + prompt + "\nLECTOR>>>")
    return {**models.cursor(wrapped, "lector", write, tell, limits=models.Limits(silence=SILENCE), cancelled=cancelled)[1], "cost": 0.0}


def claude_model(tier: str) -> str:
    """"clear" is the best model without long thinking first: somebody waits for the first picture."""
    if tier in ("best", "clear"):
        return CLAUDE_BEST
    if tier == "quick":
        return CLAUDE_QUICK
    return CLAUDE_STANDARD


def run_claude(prompt: str, tier: str, write, cancelled: threading.Event, tell=no_tell, web: bool = False, eyes: seek.Look | None = None) -> dict:
    model = claude_model(tier)
    if not claude_status().get("signedIn"):
        if eyes:
            return seek.rounds(eyes, prompt, lambda asked, to: run_claude(asked, tier, to, cancelled, tell), write, tell)
        spent = models.api(prompt, model, 16000, 300, write, cancelled)[1]
        inp, out = CLAUDE_RATES.get(model, (0.0, 0.0))
        return {**spent, "cost": (spent["inputTokens"] * inp + spent["outputTokens"] * out) / 1_000_000}
    may = ("Look things up with the tools that you have, as the request says. " if eyes else "You may search the web, and use no other tool. Do not read or change files. " if web
           else "Do not use tools. Do not read or change files. ")
    wrapped = ("Answer the Lector request below. " + may + "Do not run commands. Reply with only the answer the request asks for, with no preamble.\n\n"
               "<<<LECTOR\n" + prompt + "\nLECTOR>>>" + (seek.ONLY if eyes else "" if web else AT_ONCE))

    def looked(stage: str, query: str, spoken: bool) -> None:
        if spoken:  # what it says before it looks something up is no part of the answer; from the first word on the page reads only this line
            write("\n@@ANEW " + json.dumps({"on": stage, "q": query}) + "\n")
        else:
            tell(stage, q=query)

    spent = models.claude(wrapped, model, "lector", write, tell, looked, effort="medium" if tier == "best" else "low", web=web,
                          tools=(lambda work: seek.options(f"http://127.0.0.1:{PORT}/look/{eyes.token}", work, web)) if eyes else None, limits=models.Limits(silence=SILENCE), cancelled=cancelled)[1]
    return {**spent, "cost": 0.0}


class Handler(OwnNames, BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    names_from = "LECTOR_HOSTS"

    def friend(self) -> bool:  # the add-on for the browser brings conversations, and may do nothing else
        return self.command == "POST" and self.path == "/api/claude/sync" and self.headers.get("Origin") == cloud.origin()

    def log_message(self, fmt: str, *args) -> None:
        return

    def send_bytes(self, code: int, body: bytes, ctype: str) -> None:
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def send_json(self, code: int, obj: dict) -> None:
        self.send_bytes(code, json.dumps(obj).encode("utf-8"), "application/json; charset=utf-8")

    def send_events(self, stream) -> None:
        """Server-sent events until the page closes the stream."""
        self.close_connection = True
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Connection", "close")
        self.end_headers()

        def send(event: str, data: dict) -> None:
            self.wfile.write(f"event: {event}\ndata: {json.dumps(data)}\n\n".encode("utf-8"))
            self.wfile.flush()

        try:
            stream(send)
        except OSError:
            return

    def take_export(self, name: str) -> None:
        """A file with all conversations from Claude, as the page sends it. It is not kept, only what is in it."""
        self.close_connection = True
        left = int(self.headers.get("Content-Length") or 0)
        if not 0 < left <= EXPORT_MAX:
            self.send_json(413 if left else 400, {"error": "other"})
            return
        name = name.replace("\\", "/").rsplit("/", 1)[-1][:200]
        with tempfile.TemporaryDirectory(prefix="lector-export-") as folder:
            path = Path(folder) / ("export" + (Path(name).suffix.lower() if name.lower().endswith((".zip", ".json", ".jsonl")) else ".zip"))
            with path.open("wb") as file:
                while left > 0:
                    piece = self.rfile.read(min(left, 1 << 20))
                    if not piece:
                        return
                    file.write(piece)
                    left -= len(piece)
            try:
                self.send_json(200, {"ok": True, **exports.take(path, name)})
            except exports.NotAnExport as exc:
                self.send_json(400, {"error": str(exc)})

    def do_GET(self) -> None:  # noqa: N802
        url = urlparse(self.path)
        if url.path in ("/", "/index.html"):
            self.send_bytes(200, INDEX.read_bytes(), "text/html; charset=utf-8")
            return
        if url.path == "/api/config":
            self.send_json(200, config())
            return
        if url.path == "/api/usage":
            provider = (parse_qs(url.query).get("provider") or ["cursor"])[0]
            if provider not in ("claude", "cursor"):
                provider = "cursor"
            self.send_json(200, usage_view(provider))
            return
        if url.path == "/api/login":
            self.send_json(200, sign_in_state())
            return
        if url.path == "/api/settings":  # the ones archlens keeps to as well
            self.send_json(200, {"ok": True, "settings": settings.load()})
            return
        if url.path == "/api/version":
            self.send_json(200, version.view("lector"))
            return
        if url.path == "/api/live":
            query = parse_qs(url.query)
            source, chat_id = (query.get("source") or [""])[0], (query.get("id") or [""])[0]
            self.send_events(lambda send: live.stream(source, chat_id, send, near="far" not in query))
            return
        if url.path == "/api/packs":  # archlens asks this to learn whether Lector is open
            self.send_json(200, {"ok": True, "lector": True, "pages": packs.pages()})
            return
        if url.path == "/api/packs/live":
            self.send_events(packs.stream)
            return
        if url.path == "/api/chats":
            self.send_json(200, {"ok": True, "chats": chats.list_chats()})
            return
        if url.path == "/api/find":  # what was said, in all conversations
            self.send_json(200, {"ok": True, **find.search((parse_qs(url.query).get("q") or [""])[0][:200])})
            return
        if url.path in ("/api/days", "/api/day", "/api/day/text"):  # what was worked on each day, in all conversations
            query = parse_qs(url.query)
            skip = tuple(name for name in (query.get("skip") or [""])[0].split(",") if name)
            try:
                if url.path == "/api/days":
                    said = days.history(skip)
                else:
                    said = (days.one if url.path == "/api/day" else days.material)((query.get("on") or [""])[0], skip)
            except ValueError as exc:
                self.send_json(400, {"error": str(exc)})
                return
            self.send_json(200, {"ok": True, **said})
            return
        if url.path in ("/api/trees", "/api/tree"):  # everything that was explained
            try:
                said = trees.listed() if url.path == "/api/trees" else {"tree": trees.load((parse_qs(url.query).get("id") or [""])[0])}
            except ValueError as exc:
                self.send_json(400, {"error": str(exc)})
                return
            self.send_json(200, {"ok": True, **said})
            return
        if url.path == "/api/chat-sources":  # how many conversations come from where, and what could not be read
            self.send_json(200, {"ok": True, "sources": chats.report()})
            return
        if url.path == "/api/claude/cloud":  # what the add-on for the browser has brought and what it is doing
            self.send_json(200, {"ok": True, "cloud": cloud.view()})
            return
        if url.path.startswith("/api/chats/"):
            parts = url.path.strip("/").split("/")
            if len(parts) == 4:
                chat = chats.read_chat(parts[2], parts[3])
                if chat:
                    chat["turns"] = bare(chat["turns"])
                    self.send_json(200, {"ok": True, "chat": chat})
                    return
            self.send_json(404, {"error": "chat not found"})
            return
        if url.path == "/api/projects":  # what can be asked about without a conversation
            self.send_json(200, {"projects": [{key: one[key] for key in ("key", "name", "updated")} for one in known.projects()]})
            return
        if url.path == "/api/guess":  # which of them a question speaks of, when it does not say so
            self.send_json(200, {"key": known.guess((parse_qs(url.query).get("q") or [""])[0])})
            return
        if url.path in ("/api/map", "/api/map/touched", "/api/changed", "/api/around", "/api/every", "/api/brief"):
            query = parse_qs(url.query)
            source, chat_id = (query.get("source") or [""])[0], (query.get("id") or [""])[0]
            if url.path == "/api/map":
                self.send_json(200, maps.for_talk(source, chat_id, add_usage))
                return
            if url.path == "/api/brief":
                self.send_json(200, known.about(source, chat_id, (query.get("words") or [""])[0][:4000], 7_000 if query.get("short") else 26_000))
                return
            if url.path == "/api/changed":
                self.send_json(200, maps.changed(source, chat_id, query.get("turn") or []))
                return
            if url.path == "/api/around":
                self.send_json(200, around.around(source, chat_id, query.get("turn") or [], (query.get("words") or [""])[0][:4000]))
                return
            if url.path == "/api/every":
                self.send_json(200, every.every(source, chat_id, query.get("turn") or [], (query.get("words") or [""])[0][:4000]))
                return
            scope = {key: query[key][0] for key in ("scope", "base", "head", "pr") if query.get(key)}
            try:
                self.send_json(200, maps.touched(source, chat_id, query.get("turn") or [], scope, (query.get("words") or [""])[0][:4000]))
            except (ValueError, OSError, RuntimeError) as exc:
                self.send_json(400, {"error": str(exc)})
            return
        if url.path.startswith("/map/"):
            answer = maps.get(url.path, url.query)
            if answer:
                code, body, ctype = answer
                self.send_bytes(code, body, ctype + ("; charset=utf-8" if ctype.startswith(("text", "application/j")) else ""))
                return
        self.send_bytes(404, b"not found", "text/plain")

    def do_POST(self) -> None:  # noqa: N802
        url = urlparse(self.path)
        if url.path.startswith("/look/"):  # a model that answers a question looks something up
            try:
                code, said = seek.mcp(url.path[6:], json.loads(self.rfile.read(min(int(self.headers.get("Content-Length") or 0), 200_000)) or b"{}"))
            except ValueError:
                code, said = 400, {"error": "invalid JSON"}
            self.send_json(code, said) if said is not None else self.send_bytes(code, b"", "application/json")
            return
        if url.path == "/api/login":
            size = int(self.headers.get("Content-Length") or 0)
            if size > 4000:
                self.send_json(413, {"error": "request too large"})
                return
            try:
                item = json.loads(self.rfile.read(size) or b"{}")
            except json.JSONDecodeError:
                self.send_json(400, {"error": "invalid JSON"})
                return
            provider = item.get("provider") if isinstance(item, dict) else ""
            try:
                if isinstance(item, dict) and isinstance(item.get("code"), str) and item.get("code").strip():
                    state = submit_login_code(str(provider), item["code"])
                else:
                    state = start_login(str(provider))
            except (ValueError, OSError) as exc:
                self.send_json(400, {"error": str(exc)})
                return
            self.send_json(200, {"ok": True, "login": state})
            return
        if url.path in ("/api/packs/take", "/api/packs/back"):
            try:
                name = str(json.loads(self.rfile.read(min(int(self.headers.get("Content-Length") or 0), 4000)) or b"{}").get("id") or "")
                done = packs.take(name) if url.path.endswith("take") else packs.put_back(name)
            except (ValueError, AttributeError):
                self.send_json(400, {"error": "which pack?"})
                return
            self.send_json(200 if done else 404, {"ok": bool(done), "pack": done if isinstance(done, dict) else None})
            return
        if url.path == "/api/settings":
            try:
                now = settings.save(json.loads(self.rfile.read(min(int(self.headers.get("Content-Length") or 0), 4000)) or b"{}"))
            except (ValueError, OSError) as exc:
                self.send_json(400, {"error": str(exc)})
                return
            self.send_json(200, {"ok": True, "settings": now})
            return
        if url.path == "/api/day":  # the map that was made of a day; without one the day is forgotten
            size = int(self.headers.get("Content-Length") or 0)
            if size > days.LARGEST:
                self.close_connection = True
                self.send_json(413, {"error": "too large"})
                return
            try:
                item = json.loads(self.rfile.read(size) or b"{}")
                if not isinstance(item, dict) or "map" not in item:
                    raise ValueError("which map?")
                days.save(str(item.get("day") or ""), item["map"])
            except (ValueError, OSError) as exc:
                self.send_json(400, {"error": str(exc)})
                return
            self.send_json(200, {"ok": True})
            return
        if url.path == "/api/tree":  # what was explained; without a tree it is forgotten
            size = int(self.headers.get("Content-Length") or 0)
            if size > trees.LARGEST:
                self.close_connection = True
                self.send_json(413, {"error": "too large"})
                return
            try:
                item = json.loads(self.rfile.read(size) or b"{}")
                if not isinstance(item, dict) or "tree" not in item:
                    raise ValueError("which tree?")
                trees.save(item.get("id"), item["tree"])
            except (ValueError, OSError) as exc:
                self.send_json(400, {"error": str(exc)})
                return
            self.send_json(200, {"ok": True})
            return
        if url.path == "/api/map/setup":
            self.send_json(200, {"ok": True, "setup": maps.install()})
            return
        if url.path == "/api/update":
            try:
                version.update()
            except (ValueError, OSError) as exc:
                self.send_json(400, {"error": str(exc)})
                return
            self.send_json(200, {"ok": True})
            return
        if url.path == "/api/claude/sync":
            size = int(self.headers.get("Content-Length") or 0)
            if size > cloud.LARGEST:
                self.close_connection = True
                self.send_json(413, {"error": "too large"})
                return
            try:
                item = json.loads(self.rfile.read(size) or b"{}")
                if not isinstance(item, dict):
                    raise ValueError("not a message")
                self.send_json(200, cloud.take(item))
            except ValueError as exc:
                self.send_json(400, {"error": str(exc)})
            return
        if url.path == "/api/claude/addon":  # shows the folder with the add-on, to be chosen in the browser
            self.send_json(200, {"ok": True, "shown": cloud.show()})
            return
        if url.path == "/api/claude/export":
            self.take_export((parse_qs(url.query).get("name") or [""])[0])
            return
        if url.path.startswith("/map/"):
            answer = maps.post(self, url.path, url.query)
            if answer:
                self.send_bytes(*answer)
            return
        if url.path != "/api/generate":
            self.send_bytes(404, b"not found", "text/plain")
            return
        size = int(self.headers.get("Content-Length") or 0)
        if size > 2_000_000:
            self.send_json(413, {"error": "prompt too large"})
            return
        try:
            item = json.loads(self.rfile.read(size) or b"{}")
        except json.JSONDecodeError:
            self.send_json(400, {"error": "invalid JSON"})
            return
        prompt = item.get("prompt")
        if not isinstance(prompt, str) or not prompt.strip():
            self.send_json(400, {"error": "empty prompt"})
            return
        provider = item.get("provider") if item.get("provider") in ("claude", "cursor") else "claude"
        tier = item.get("tier") if item.get("tier") in ("standard", "best", "quick", "clear") else "standard"
        at = item.get("look") if isinstance(item.get("look"), dict) else None  # the conversation whose project may be read for this answer
        eyes = known.look(str(at.get("source") or ""), str(at.get("id") or "")) if at else None
        if at and not eyes:
            prompt = seek.without(prompt)
        cancelled = threading.Event()
        started = False

        def begin() -> None:
            nonlocal started
            if started:
                return
            self.send_response(200)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Connection", "close")
            self.end_headers()
            started = True

        spoke = False

        def write(piece: str) -> None:
            nonlocal spoke
            begin()
            spoke = spoke or not piece.startswith("@@WAIT ")
            try:
                self.wfile.write(piece.encode("utf-8"))
                self.wfile.flush()
            except OSError:
                cancelled.set()
                raise GenerateError("Cancelled.")

        told = ("", 0.0)

        def tell(stage: str, **more: object) -> None:
            """What happens before the first word, about once a second. It also shows whether the page still waits."""
            nonlocal told
            if stage != told[0] or stage in ("search", "look") or time.monotonic() - told[1] > 1:
                told = (stage, time.monotonic())
                write("@@WAIT " + json.dumps({"on": stage, **more}) + "\n")

        try:
            def ask() -> dict:
                return run_cursor(prompt, write, cancelled, tell, eyes) if provider == "cursor" else run_claude(prompt, tier, write, cancelled, tell, item.get("web") is True, eyes)

            with eyes or contextlib.nullcontext():
                try:
                    usage = ask()
                except GenerateError as exc:
                    if not exc.passing or spoke or cancelled.wait(RETRY_AFTER):
                        raise
                    tell("retry", turn=1, why=str(exc)[:80])  # the program or the way to it stumbled before the first word
                    usage = ask()
            if eyes and eyes.seen:
                usage["read"] = eyes.seen[:20]
            usage["provider"] = provider
            if provider == "cursor":
                usage["model"] = cursor_label()
            add_usage(provider, usage)
            begin()
            tail = "\n@@USAGE " + json.dumps(usage) + "\n"
            self.wfile.write(tail.encode("utf-8"))
            self.wfile.flush()
        except GenerateError as exc:
            if cancelled.is_set():
                return
            if started:
                try:
                    self.wfile.write(("\n@@ERROR " + json.dumps({"error": str(exc)}) + "\n").encode("utf-8"))
                    self.wfile.flush()
                except OSError:
                    pass
            else:
                self.send_json(502, {"error": str(exc)})
        except OSError:
            cancelled.set()


def on_port(port: int) -> str | None:
    """Which app answers on the port: its name, "" when it does not say, None when nobody listens."""
    try:
        with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(f"http://{HOST}:{port}/api/version", timeout=3) as r:
            return str(json.loads(r.read(100_000)).get("app") or "")
    except urllib.error.HTTPError:
        return ""
    except (OSError, ValueError, AttributeError, http.client.HTTPException):
        pass
    try:
        with socket.create_connection((HOST, port), timeout=1):
            return ""
    except OSError:
        return None


def main() -> None:
    who = on_port(PORT)  # archlens may have started Lector already
    if who == "lector":
        print(f"Lector is already running: http://{HOST}:{PORT}", flush=True)
        return
    try:
        if who is not None:
            raise OSError("something else answers there")
        server = Server((HOST, PORT), Handler)
    except OSError as exc:
        raise SystemExit(f"Lector: port {PORT} is taken, so nothing was started ({exc}).\n"
                         f"An older Lector may still run there: close it, or run start.py, which replaces it. To use another port, set LECTOR_PORT to {PORT + 1}.") from None
    print(f"Lector: http://{HOST}:{PORT}", flush=True)
    print("Usage source is chosen in the page: Claude or Cursor.", flush=True)
    print("Cursor model: " + cursor_label(), flush=True)

    def tell() -> None:  # the page is served meanwhile: these programs can take seconds to start
        for name, ready in providers().items():
            print(f"{NAMES[name]}: " + (ready["reason"] or ("API key is set." if ready.get("via") == "api" else "signed in.")), flush=True)

    threading.Thread(target=tell, daemon=True).start()
    exports.watch()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.", flush=True)


if __name__ == "__main__":
    main()
