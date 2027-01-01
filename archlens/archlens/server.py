"""Local server for the interactive app. It analyzes on request, caches each scope until the files behind it
change, and exposes a cheap stamp the page polls so the map follows local edits while you work."""
from __future__ import annotations

import contextlib
import json
import os
import time
import threading
import webbrowser
from http.server import BaseHTTPRequestHandler
from urllib.parse import parse_qs, urlparse

from . import business, drawings, open_lector, projects, shot
from .agent_tools import Tools
from .artist import Cancelled, Run
from .gitscope import GitError, list_branches, list_prs, repo_info
from .notes import outbox_add, outbox_pending
from .shared import marks, seek, settings, version
from .shared.brief import brief
from .shared.hosts import OwnNames, Server
from .usage import UsageError
from .workspace import LIVE_SCOPES, Workspace, scope_of, worktree_stamp  # noqa: F401  (worktree_stamp and LIVE_SCOPES are imported from here)

WEB = os.path.join(os.path.dirname(__file__), "web")
STATIC = {"/app.js": "application/javascript", "/board.js": "application/javascript", "/press.js": "application/javascript", "/prints.js": "application/javascript", "/strip.js": "application/javascript", "/plate.js": "application/javascript", "/free.js": "application/javascript", "/real.js": "application/javascript", "/mind.js": "application/javascript", "/fresh.js": "application/javascript", "/guide.js": "application/javascript", "/words.js": "application/javascript", "/levels.js": "application/javascript", "/business.js": "application/javascript", "/scene.js": "application/javascript",
          "/aim.js": "application/javascript", "/kit.js": "application/javascript", "/shot.js": "application/javascript", "/here.js": "application/javascript", "/program.css": "text/css", "/app.css": "text/css", "/looks.css": "text/css", "/shot.css": "text/css",
          "/vendor/elk.bundled.js": "application/javascript"}
MAX_BODY = 4_000_000  # a question may bring the photograph of a drawing
LOOPBACK = {"127.0.0.1", "::1", "localhost"}
Answer = tuple[int, bytes, str]


def as_json(code: int, obj) -> Answer:
    return code, json.dumps(obj, ensure_ascii=False).encode("utf-8"), "application/json"


def from_here(handler: BaseHTTPRequestHandler) -> bool:
    """Whether a page of this computer asks, under one of the computer's own names. Somebody else on the network, or a
    strange page that points its own name at this computer, sees the project the server was started with and no other."""
    try:
        name = urlparse("//" + (handler.headers.get("Host") or "")).hostname
    except ValueError:
        return False
    return name in LOOPBACK and handler.client_address[0] in LOOPBACK


class App:
    """The map of one repository: what its page, an agent and Lector ask for. It answers paths and knows nothing of sockets,
    so the archlens server and Lector's server can both carry it. With a site, its page can go to the other projects."""

    def __init__(self, repo: str, site: Site | None = None):
        self.repo = repo
        self.site = site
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
            return as_json(200, {"settings": settings.load()})
        if path == "/api/marks":
            return as_json(200, {"marks": marks.load()})
        if path == "/api/version":
            return as_json(200, version.view("archlens"))
        if path == "/api/login":
            from .shared.signin import sign_in_state
            return as_json(200, sign_in_state())
        if path == "/api/usage":
            from .usage import usage_view
            return as_json(200, usage_view(first("provider") if first("provider") in ("claude", "cursor") else "cursor"))
        if path == "/api/info":
            info = self.info
            return as_json(200, {"name": info.name, "root": info.root, "branch": info.branch, "isGit": info.is_git, "defaultBranch": info.default_branch,
                                 "branches": list_branches(info.root) if info.is_git else [], "prs": list_prs(info.root) if info.is_git else []})
        if path == "/api/brief":  # the project as a whole, for a question that is about no place in it
            return as_json(200, {"name": self.info.name, "text": brief(self.info.root, 7_000 if first("short") else 26_000, first("q")[:2000])})
        if path == "/api/outbox":
            return as_json(200, {"pending": outbox_pending(first("id"))})
        if path == "/api/projects" and self.site:
            return as_json(200, self.site.listed(self.info.root))
        p = self.params(q)
        if path == "/api/model":
            return 200, self.model(p), "application/json"
        if path == "/api/stamp":
            return as_json(200, {"stamp": self.ws.full_stamp(p), "drawings": drawings.stamp(self.ws.root), "business": business.stamp(self.ws.root)})
        if path == "/api/business":  # what the product does, as somebody had it written
            return as_json(200, business.view(self.ws, p, first("lang", "en")))
        if path == "/api/lenses":
            return as_json(200, {"lenses": self.ws.lenses(p, first("lang", "en"))})
        if path == "/api/lens":
            got = self.ws.lens(p, first("id"), first("lang", "en"))
            return as_json(200, got) if got else as_json(404, {"error": "This repository has nothing to show through that lens."})
        if path == "/api/scenes":
            return as_json(200, self.ws.scenes(p, first("lang", "en")))
        if path == "/api/scene":
            got = self.ws.scene(p, first("id"), first("lang", "en"))
            return as_json(200, got) if got else as_json(404, {"error": "The code has nothing to show for this."})
        if path == "/api/understand":
            return as_json(200, self.ws.understand(p, first("q"), first("lang", "en"), [x for x in q.get("at", []) if x][:8]))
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
        if path.startswith("/look/"):  # a model that answers a question reads the code
            code, said = seek.mcp(path[6:], item)
            return as_json(code, said) if said is not None else (code, b"", "application/json")
        if not isinstance(item, dict):
            return as_json(400, {"error": "a JSON object is expected"})
        if path == "/api/login":
            from .shared.signin import start_login, submit_login_code
            code = item.get("code")
            try:
                state = submit_login_code(str(item.get("provider") or ""), code) if isinstance(code, str) and code.strip() else start_login(str(item.get("provider") or ""))
            except (ValueError, OSError) as exc:
                return as_json(400, {"error": str(exc)})
            return as_json(200, {"ok": True, "login": state})
        if path == "/api/settings":
            return as_json(200, {"settings": settings.save(item)})
        if path == "/api/marks":
            return as_json(200, {"marks": marks.save(item)})
        if path == "/api/update":
            version.update()
            return as_json(200, {"ok": True})
        if path == "/api/chat":
            return self.chat(item)
        if path == "/api/drawings":
            raw = item.get("drawing")
            return as_json(200, self.ws.draw(scope_of(item.get("scope") if isinstance(item.get("scope"), dict) else None), raw, "person"))
        if path == "/api/drawings/check":  # a drawing somebody keeps elsewhere, checked against the code as it is now
            return as_json(200, drawings.check(self.ws.look(scope_of(item.get("scope") if isinstance(item.get("scope"), dict) else None)), item.get("drawing")))
        if path == "/api/business/stop":
            return as_json(200, {"stopped": business.stop(self.ws.root, str(item.get("lang") or "en"))})
        if path == "/api/business/back":  # the one before; asked once more, the newer one again
            business.back(self.ws.root, str(item.get("lang") or "en"))
            return as_json(200, business.view(self.ws, item.get("scope") if isinstance(item.get("scope"), dict) else None, str(item.get("lang") or "en")))
        if path == "/api/drawings/remove":
            return as_json(200, {"removed": drawings.remove(self.ws.root, str(item.get("id") or ""))})
        if path == "/api/outbox":
            if not isinstance(item.get("material"), str) or not item["material"].strip():
                return as_json(400, {"error": "empty pack"})
            keep = {k: str(item.get(k) or "")[:300] for k in ("title", "focus", "lang", "provider")}
            keep["repo"] = self.info.name
            keep.update(material=item["material"][:200_000], createdAt=time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), status="new", source="archlens")
            return as_json(200, {"id": outbox_add(self.info.root, keep)})
        if path == "/api/projects" and self.site:
            return as_json(200, self.site.change(self.info.root, item))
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

    # --- a model writes the use cases ----------------------------------------------------------------------
    def describe(self, item: dict, send, base: str) -> None:
        try:
            business.run(self.ws, item, send, base)
        except Exception as exc:  # a bug in reading the code: the page would otherwise wait and then say nothing
            import traceback

            traceback.print_exc()
            with contextlib.suppress(OSError):
                send({"error": f"{type(exc).__name__}: {exc}"})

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
        except Exception as exc:  # a bug in reading the code: the page would otherwise wait and then say nothing
            import traceback

            traceback.print_exc()
            try:
                run.send({"error": f"{type(exc).__name__}: {exc}"})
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
    try:
        item = json.loads(raw or b"{}")
        if path not in ("/api/draw", "/api/shot", "/api/business"):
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
    base = f"http://{host}:{port}{prefix}"
    if path == "/api/shot":
        shot.run(item, send, app.info.root, base)
        return None
    if path == "/api/business":
        app.describe(item, send, base)
        return None
    app.draw(item, f"{base}/mcp", send)
    return None


class Site:
    """The maps of this computer's projects on one server. /p/<key>/ is the map of one project, so two of them can be open
    side by side. The bare address leads to the default project, or to the one the server was started with."""

    OPEN = 5

    def __init__(self, app: App):
        app.site = self
        self.start = app
        self.lock = threading.RLock()
        self.apps = {projects.key_of(app.info.root): app}

    def app(self, key: str, here: bool) -> App | None:
        """The map of a project on the list; the ones used last stay open."""
        with self.lock:
            app = self.apps.get(key)
            if not here:
                return app if app is self.start else None
            if not app:
                root = projects.known(key)
                if not root:
                    return None
                app = App(root, self)
            self.apps.pop(key, None)
            self.apps[key] = app
            idle = [k for k, a in self.apps.items() if a is not self.start and a is not app and not a.runs]
            for old in idle[:max(0, len(self.apps) - self.OPEN)]:
                self.apps.pop(old)
            return app

    def route(self, path: str, here: bool) -> tuple[str, App | None, str]:
        """The key of the project that an address means, its map, and the rest of the address."""
        if path.startswith("/p/"):
            key, _, rest = path[3:].partition("/")
            return key, self.app(key, here), "/" + rest
        key = projects.key_of((here and projects.default()) or self.start.info.root)
        return key, self.app(key, here), path

    def listed(self, root: str) -> dict:
        """What the page of one project offers to open."""
        first = projects.default()
        roots: list[str] = []
        for r in [root, self.start.info.root, first, *projects.load()["projects"]]:
            if r and os.path.isdir(r) and not any(projects.same(r, other) for other in roots):
                roots.append(r)
        beside = [r for r in projects.beside(root) if not any(projects.same(r, other) for other in roots)]
        return {"here": root, "isDefault": bool(first) and projects.same(first, root), "projects": projects.named(roots), "beside": projects.named(beside)}

    def change(self, root: str, item: dict) -> dict:
        """{"open": folder} puts a project on the list and tells its key. {"default": true or false} says whether the project
        of this page is the default one."""
        if isinstance(item.get("default"), bool):
            if item["default"]:
                projects.set_default(root)
            elif projects.same(projects.load()["default"], root):
                projects.set_default("")
            return self.listed(root)
        folder = os.path.expanduser(str(item.get("open") or "").strip().strip("\"'").strip())  # Windows copies a path with quotes
        if not os.path.isabs(folder) or not os.path.isdir(folder):
            raise ValueError(f"There is no such folder on this computer: {folder}")
        info = repo_info(folder)
        if not info.is_git and not projects.known(projects.key_of(info.root)):
            raise ValueError(f"There is no git repository in this folder: {folder}")
        projects.opened(info.root)
        return {"key": projects.key_of(info.root), "name": info.name}


def make_handler(app: App, *called: str):
    """called: names this server has besides the loopback ones, such as the one given to --host."""
    site = Site(app)

    class Handler(OwnNames, BaseHTTPRequestHandler):
        names_from = "ARCHLENS_HOSTS"
        names = called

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

        def find(self, path: str) -> tuple[str, App | None, str]:
            here = from_here(self)
            key, app, rest = site.route(path, here)
            return key, app if here or rest != "/api/projects" else None, rest

        def do_GET(self):  # noqa: N802 (http.server API)
            url = urlparse(self.path)
            key, app, rest = self.find(url.path)
            if not app:
                self.send((404, b"archlens does not have this project on its list. Open the address without /p/... and choose the project there.", "text/plain"))
                return
            page = f"/p/{key}/"
            if rest in ("/", "/index.html") and url.path != page:  # each project has its own address, also the default one
                self.send_response(302)
                self.send_header("Location", page + ("?" + url.query if url.query else ""))
                self.send_header("Content-Length", "0")
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                return
            self.send(answer_get(app, rest, parse_qs(url.query)))

        def do_POST(self):  # noqa: N802
            url = urlparse(self.path)
            key, app, rest = self.find(url.path)
            answer = serve_post(self, app, rest, parse_qs(url.query), prefix=f"/p/{key}") if app else as_json(404, {"error": "this project is not on the list"})
            if answer:
                self.send(answer)

    return Handler


def serve(repo: str = "", host: str = "127.0.0.1", port: int = 7317, open_browser: bool = True, default: bool = False) -> None:
    """repo: the project to open; empty for the default one, or for this folder when no default was chosen."""
    app = App(repo or projects.default() or os.getcwd())
    root = app.info.root
    try:
        projects.opened(root)
        if default:
            projects.set_default(root)
    except OSError as exc:  # the map works without the list
        print(f"archlens: the list of projects could not be saved: {exc}", flush=True)
    try:
        server = Server((host, port), make_handler(app, host))
    except OSError as exc:
        raise SystemExit(f"archlens: port {port} is taken, so nothing was started ({exc}).\n"
                         f"Another archlens may be open already: http://{host}:{port}/. To run a second one, add --port {port + 1}.") from None
    url = f"http://{host}:{server.server_address[1]}/"
    first = projects.default()
    if first and not projects.same(first, root):
        print(f"archlens: the default project is {first}, on {url}", flush=True)
        url += f"p/{projects.key_of(root)}/"
    print(f"archlens: {app.info.name} ({root}) on {url}  — Ctrl+C to stop", flush=True)
    if open_browser:
        threading.Timer(0.4, lambda: webbrowser.open(url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
