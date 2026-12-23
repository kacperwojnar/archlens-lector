"""Local server for the interactive app. It analyzes on request, caches each scope until the files behind it
change, and exposes a cheap stamp the page polls so the map follows local edits while you work."""
from __future__ import annotations

import json
import os
import time
import threading
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

from . import drawings, open_lector, shared
from .agent_tools import Tools
from .artist import Cancelled, Run
from .gitscope import GitError, list_branches, list_prs
from .notes import outbox_add, outbox_pending
from .usage import UsageError
from .workspace import LIVE_SCOPES, Workspace, scope_of, worktree_stamp  # noqa: F401  (worktree_stamp and LIVE_SCOPES are imported from here)

WEB = os.path.join(os.path.dirname(__file__), "web")
STATIC = {"/app.js": "application/javascript", "/board.js": "application/javascript", "/press.js": "application/javascript", "/mind.js": "application/javascript", "/words.js": "application/javascript", "/app.css": "text/css",
          "/looks.css": "text/css", "/vendor/elk.bundled.js": "application/javascript"}
MAX_BODY = 2_000_000
Answer = tuple[int, bytes, str]


def as_json(code: int, obj) -> Answer:
    return code, json.dumps(obj, ensure_ascii=False).encode("utf-8"), "application/json"


def same_site(headers) -> bool:
    """False for a request that another web page sent to this computer."""
    origin = headers.get("Origin")
    return not origin or urlparse(origin).netloc == (headers.get("Host") or "")


class App:
    """The map of one repository: what its page, an agent and Lector ask for. It answers paths and knows nothing of sockets,
    so the archlens server and Lector's server can both carry it."""

    def __init__(self, repo: str):
        self.repo = repo
        self.ws = Workspace(repo)
        self.info = self.ws.info
        self.bodies: dict[tuple, tuple[int, bytes]] = {}
        self.runs: dict[str, Run] = {}

    def params(self, q: dict[str, list[str]]) -> dict:
        return scope_of({k: (v[0] if v else "") for k, v in q.items()})

    def model(self, p: dict) -> bytes:
        data = self.ws.model(p)
        key = (p["scope"], p["pr"], p["base"], p["head"])
        hit = self.bodies.get(key)
        if hit and hit[0] is data:
            return hit[1]
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.bodies[key] = (data, body)
        return body

    def index(self) -> bytes:
        with open(os.path.join(WEB, "index.html"), encoding="utf-8") as fh:
            html = fh.read()
        boot = json.dumps({"repo": self.info.name}).replace("<", "\\u003c")
        return html.replace("<!--ARCHLENS:HEAD-->", f"<script>window.ARCHLENS_SERVER = {boot};</script>").encode("utf-8")

    # --- GET ---------------------------------------------------------------------------------------------
    def get(self, path: str, q: dict[str, list[str]]) -> Answer:
        first = lambda key, other="": (q.get(key) or [other])[0]
        if path in ("/", "/index.html"):
            return 200, self.index(), "text/html"
        if path in STATIC:
            with open(os.path.join(WEB, *path.strip("/").split("/")), "rb") as fh:
                return 200, fh.read(), STATIC[path]
        if path == "/api/config":
            from .usage import config
            return as_json(200, config())
        if path == "/api/settings":
            return as_json(200, {"settings": shared.load()})
        if path == "/api/login":
            from .signin import sign_in_state
            return as_json(200, sign_in_state())
        if path == "/api/usage":
            from .usage import usage_view
            return as_json(200, usage_view(first("provider") if first("provider") in ("claude", "cursor") else "cursor"))
        if path == "/api/info":
            info = self.info
            return as_json(200, {"name": info.name, "root": info.root, "branch": info.branch, "isGit": info.is_git, "defaultBranch": info.default_branch,
                                 "branches": list_branches(info.root) if info.is_git else [], "prs": list_prs(info.root) if info.is_git else []})
        if path == "/api/outbox":
            return as_json(200, {"pending": outbox_pending(first("id"))})
        p = self.params(q)
        if path == "/api/model":
            return 200, self.model(p), "application/json"
        if path == "/api/stamp":
            return as_json(200, {"stamp": self.ws.full_stamp(p), "drawings": drawings.stamp(self.ws.root)})
        if path == "/api/lenses":
            return as_json(200, {"lenses": self.ws.lenses(p, first("lang", "en"))})
        if path == "/api/lens":
            got = self.ws.lens(p, first("id"), first("lang", "en"))
            return as_json(200, got) if got else as_json(404, {"error": "This repository has nothing to show through that lens."})
        if path == "/api/drawings":
            return as_json(200, {"drawings": self.ws.drawings(p), "stamp": drawings.stamp(self.ws.root)})
        if path == "/api/drawing":
            got = self.ws.drawing(p, first("id"))
            return as_json(200, got) if got else as_json(404, {"error": "This drawing is not on this computer."})
        return 404, b"not found", "text/plain"

    # --- POST --------------------------------------------------------------------------------------------
    def post(self, path: str, q: dict[str, list[str]], item) -> Answer:
        if path == "/mcp":
            return self.mcp(q, item)
        if not isinstance(item, dict):
            return as_json(400, {"error": "a JSON object is expected"})
        if path == "/api/login":
            from .signin import start_login, submit_login_code
            code = item.get("code")
            try:
                state = submit_login_code(str(item.get("provider") or ""), code) if isinstance(code, str) and code.strip() else start_login(str(item.get("provider") or ""))
            except (ValueError, OSError) as exc:
                return as_json(400, {"error": str(exc)})
            return as_json(200, {"ok": True, "login": state})
        if path == "/api/settings":
            return as_json(200, {"settings": shared.save(item)})
        if path == "/api/chat":
            return self.chat(item)
        if path == "/api/drawings":
            raw = item.get("drawing")
            return as_json(200, self.ws.draw(scope_of(item.get("scope") if isinstance(item.get("scope"), dict) else None), raw, "person"))
        if path == "/api/drawings/check":  # a drawing somebody keeps elsewhere, checked against the code as it is now
            return as_json(200, drawings.check(self.ws.look(scope_of(item.get("scope") if isinstance(item.get("scope"), dict) else None)), item.get("drawing")))
        if path == "/api/drawings/remove":
            return as_json(200, {"removed": drawings.remove(self.ws.root, str(item.get("id") or ""))})
        if path == "/api/outbox":
            if not isinstance(item.get("material"), str) or not item["material"].strip():
                return as_json(400, {"error": "empty pack"})
            keep = {k: str(item.get(k) or "")[:300] for k in ("title", "focus", "lang", "provider")}
            keep["repo"] = self.info.name
            keep.update(material=item["material"][:200_000], createdAt=time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), status="new", source="archlens")
            return as_json(200, {"id": outbox_add(self.info.root, keep)})
        if path == "/api/lector":  # somebody has to read the outbox: see that Lector runs
            return as_json(200, open_lector.ready())
        return 404, b"not found", "text/plain"

    def mcp(self, q: dict[str, list[str]], item) -> Answer:
        """The agent's tools over HTTP. A run that this server started is told apart by its token."""
        token = (q.get("run") or [""])[0]
        run = self.runs.get(token)
        if token and not run:
            return as_json(404, {"error": "this run is over"})
        tools = run.tools if run else Tools(self.ws, self.params(q))
        got = [a for a in map(tools.handle, item) if a] if isinstance(item, list) else tools.handle(item)
        return as_json(200, got) if got else (202, b"", "application/json")

    def chat(self, item: dict) -> Answer:
        from .explain import answer_question, change_answer
        from .usage import complete

        question = str(item.get("question") or "").strip()
        model, look = self.ws.model(scope_of(item)), self.ws.look(scope_of(item))
        places = look.asked(question)
        answered = answer_question(model, question) or (answer_question(model, places[0]["name"]) if places else None)
        facts = answered["answer"] if answered else (
            "This question does not name a place in the model. Here is the current change.\n\n" + change_answer(model))
        kind = (answered or {}).get("kind") or "change"
        provider = item.get("provider") if item.get("provider") in ("claude", "cursor") else ""
        if not provider:
            return as_json(200, {"answer": facts, "kind": kind})
        try:
            text = complete(provider, "Answer this question about the architecture in a few sentences, in the language of the question. Say what the code does and why, "
                            "in plain words. Use only the facts and the code below. Do not invent names.\n\n"
                            "Question: " + question + "\n\nFacts:\n" + facts + ("\n\nCode:\n" + look.source(places) if places else ""))
        except UsageError as exc:
            return as_json(200, {"answer": facts, "kind": kind, "provider": provider, "note": str(exc)})
        return as_json(200, {"answer": text, "kind": "model", "provider": provider})

    # --- an agent draws ----------------------------------------------------------------------------------
    def draw(self, item: dict, mcp_url: str, send) -> None:
        """Runs an agent that explains by drawing. send(dict) carries what it reads, its drafts and the checked drawing."""
        run = Run(self.ws, scope_of(item.get("scope") if isinstance(item.get("scope"), dict) else None), item, send)
        self.runs[run.token] = run
        try:
            run.go("cursor" if item.get("provider") == "cursor" else "claude", "best" if item.get("tier") == "best" else "standard", mcp_url)
        except Cancelled:
            return
        except (UsageError, GitError, ValueError) as exc:
            try:
                run.send({"error": str(exc)})
            except Cancelled:
                return
        finally:
            run.cancelled.set()
            self.runs.pop(run.token, None)


def answer_get(app: App, path: str, q: dict[str, list[str]]) -> Answer:
    """app.get, with an error as an answer the page can show."""
    try:
        return app.get(path, q)
    except GitError as exc:
        return as_json(400, {"error": str(exc)})
    except (ValueError, KeyError) as exc:
        return as_json(400, {"error": f"bad request: {exc}"})
    except Exception as exc:  # surface analysis bugs in the page instead of a dropped connection
        import traceback

        traceback.print_exc()
        return as_json(500, {"error": f"{type(exc).__name__}: {exc}"})


def serve_post(handler: BaseHTTPRequestHandler, app: App, path: str, q: dict[str, list[str]], prefix: str = "") -> Answer | None:
    """Reads the body and answers it; None when the answer was streamed by this call."""
    size = int(handler.headers.get("Content-Length") or 0)
    if size > MAX_BODY:
        handler.close_connection = True
        return as_json(413, {"error": "request too large"})
    raw = handler.rfile.read(size)
    if not same_site(handler.headers):
        return as_json(403, {"error": "this request came from another page"})
    try:
        item = json.loads(raw or b"{}")
        if path != "/api/draw":
            return app.post(path, q, item)
    except (ValueError, RuntimeError, GitError) as exc:
        return as_json(400, {"error": str(exc)})
    if not isinstance(item, dict):
        return as_json(400, {"error": "a JSON object is expected"})
    handler.close_connection = True
    handler.send_response(200)
    handler.send_header("Content-Type", "application/x-ndjson; charset=utf-8")
    handler.send_header("Cache-Control", "no-store")
    handler.send_header("Connection", "close")
    handler.end_headers()

    def send(event: dict) -> None:
        handler.wfile.write(json.dumps(event, ensure_ascii=False).encode("utf-8") + b"\n")
        handler.wfile.flush()

    host, port = handler.server.server_address[:2]
    host = "127.0.0.1" if host in ("0.0.0.0", "", "::") else f"[{host}]" if ":" in host else host
    app.draw(item, f"http://{host}:{port}{prefix}/mcp", send)
    return None


def make_handler(app: App):
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, fmt, *args):  # quiet: the terminal shows only errors
            return

        def send(self, answer: Answer) -> None:
            code, body, ctype = answer
            self.send_response(code)
            self.send_header("Content-Type", ctype + ("; charset=utf-8" if ctype.startswith(("text", "application/j")) else ""))
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):  # noqa: N802 (http.server API)
            url = urlparse(self.path)
            self.send(answer_get(app, url.path, parse_qs(url.query)))

        def do_POST(self):  # noqa: N802
            url = urlparse(self.path)
            answer = serve_post(self, app, url.path, parse_qs(url.query))
            if answer:
                self.send(answer)

    return Handler


def serve(repo: str, host: str = "127.0.0.1", port: int = 7317, open_browser: bool = True) -> None:
    app = App(repo)
    server = ThreadingHTTPServer((host, port), make_handler(app))
    url = f"http://{host}:{server.server_address[1]}/"
    print(f"archlens: {app.info.name} ({app.info.root}) on {url}  — Ctrl+C to stop", flush=True)
    if open_browser:
        threading.Timer(0.4, lambda: webbrowser.open(url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
