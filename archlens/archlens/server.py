"""Local server for the interactive app. It analyzes on request, caches each scope until the files behind it
change, and exposes a cheap stamp the page polls so the map follows local edits while you work."""
from __future__ import annotations

import hashlib
import json
import os
import threading
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

from .analyzer import build_model
from .gitscope import GitError, git, list_branches, list_prs, repo_info, resolve_scope
from .notes import load_notes, notes_path, outbox_add, outbox_pending, scope_key

WEB = os.path.join(os.path.dirname(__file__), "web")
STATIC = {"/app.js": "application/javascript", "/press.js": "application/javascript", "/app.css": "text/css", "/looks.css": "text/css",
          "/vendor/elk.bundled.js": "application/javascript"}
LIVE_SCOPES = {"none", "worktree", "staged", "branch"}


def worktree_stamp(root: str) -> str:
    """Changes whenever HEAD moves, the index changes or a modified or untracked file is saved again."""
    h = hashlib.sha1()
    h.update(git(root, "rev-parse", "--verify", "--quiet", "HEAD", check=False))
    status = git(root, "status", "--porcelain=v1", "-z", "--untracked-files=all")
    h.update(status)
    for token in status.decode("utf-8", "replace").split("\0"):
        if len(token) > 3 and token[2] == " ":
            try:
                st = os.stat(os.path.join(root, token[3:]))
                h.update(f"{st.st_mtime_ns}:{st.st_size}".encode())
            except OSError:
                pass
    return h.hexdigest()[:16]


class App:
    def __init__(self, repo: str):
        self.repo = repo
        self.info = repo_info(repo)
        self.cache: dict[tuple, tuple[str, bytes]] = {}
        self.lock = threading.Lock()

    def params(self, q: dict[str, list[str]]) -> dict:
        p = {k: (v[0] if v else "") for k, v in q.items()}
        return {"scope": p.get("scope") or "worktree", "pr": p.get("pr") or None, "base": p.get("base") or None,
                "head": p.get("head") or None}

    def stamp(self, p: dict) -> str:
        live = p["scope"] in LIVE_SCOPES or (p["scope"] == "range" and not p["head"])
        if not live or not self.info.is_git:
            return "fixed"
        return worktree_stamp(self.info.root)

    def notes_stamp(self, p: dict) -> str:
        if not self.info.is_git:
            return ""
        path = notes_path(self.info.root, scope_key(p["scope"], p["pr"], p["base"], p["head"]))
        try:
            return str(os.stat(path).st_mtime_ns) if path else ""
        except OSError:
            return ""

    def model(self, p: dict) -> bytes:
        key = (p["scope"], p["pr"], p["base"], p["head"])
        stamp = self.stamp(p) + ":" + self.notes_stamp(p)
        with self.lock:
            hit = self.cache.get(key)
            if hit and hit[0] == stamp:
                return hit[1]
            info, scope = resolve_scope(self.repo, p["scope"], pr=int(p["pr"]) if p["pr"] else None,
                                        base=p["base"], head=p["head"])
            data = build_model(info, scope)
            data["meta"]["stamp"] = stamp
            from .enrich import attach

            attach(data, info, scope, key=scope_key(p["scope"], p["pr"], p["base"], p["head"]))
            body = json.dumps(data, ensure_ascii=False).encode("utf-8")
            self.cache[key] = (stamp, body)
            return body

    def index(self) -> bytes:
        with open(os.path.join(WEB, "index.html"), encoding="utf-8") as fh:
            html = fh.read()
        boot = json.dumps({"repo": self.info.name}).replace("<", "\\u003c")
        return html.replace("<!--ARCHLENS:HEAD-->", f"<script>window.ARCHLENS_SERVER = {boot};</script>").encode("utf-8")


def make_handler(app: App):
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, fmt, *args):  # quiet: the terminal shows only errors
            return

        def send(self, code: int, body: bytes, ctype: str) -> None:
            self.send_response(code)
            self.send_header("Content-Type", ctype + ("; charset=utf-8" if ctype.startswith(("text", "application/j")) else ""))
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)

        def json(self, code: int, obj) -> None:
            self.send(code, json.dumps(obj, ensure_ascii=False).encode("utf-8"), "application/json")

        def do_POST(self):  # noqa: N802
            try:
                path = urlparse(self.path).path
                if path == "/api/login":
                    size = int(self.headers.get("Content-Length") or 0)
                    item = json.loads(self.rfile.read(size) or b"{}")
                    from .usage import UsageError, start_login, submit_login_code
                    provider = item.get("provider") if isinstance(item, dict) else ""
                    try:
                        if isinstance(item, dict) and isinstance(item.get("code"), str) and item.get("code").strip():
                            state = submit_login_code(str(provider), item["code"])
                        else:
                            state = start_login(str(provider))
                    except UsageError as exc:
                        return self.json(400, {"error": str(exc)})
                    return self.json(200, {"ok": True, "login": state})
                if path == "/api/chat":
                    size = int(self.headers.get("Content-Length") or 0)
                    item = json.loads(self.rfile.read(size) or b"{}")
                    question = str(item.get("question") or "").strip()
                    from .explain import answer_question

                    scope = str(item.get("scope") or "worktree")
                    model = json.loads(app.model({"scope": scope, "pr": item.get("pr"), "base": item.get("base"),
                                                  "head": item.get("head")}))
                    answered = answer_question(model, question)
                    from .explain import change_answer
                    facts = answered["answer"] if answered else (
                        "This question does not name a place in the model. Here is the current change.\n\n"
                        + change_answer(model))
                    provider = item.get("provider") if item.get("provider") in ("claude", "cursor") else ""
                    if provider:
                        from .usage import UsageError, complete
                        prompt = (
                            "Answer this question about the architecture in a few sentences. "
                            "Use only the facts below. Do not invent names.\n\n"
                            "Question: " + question + "\n\nFacts:\n" + facts
                        )
                        try:
                            text = complete(provider, prompt)
                            return self.json(200, {"answer": text, "kind": "model", "provider": provider})
                        except UsageError as exc:
                            return self.json(200, {"answer": facts, "kind": (answered or {}).get("kind") or "change",
                                                   "provider": provider, "note": str(exc)})
                    return self.json(200, {"answer": facts, "kind": (answered or {}).get("kind") or "change"})
                if path != "/api/outbox":
                    return self.send(404, b"not found", "text/plain")
                size = int(self.headers.get("Content-Length") or 0)
                if size > 2_000_000:
                    return self.json(413, {"error": "pack too large"})
                item = json.loads(self.rfile.read(size) or b"{}")
                if not isinstance(item.get("material"), str) or not item["material"].strip():
                    return self.json(400, {"error": "empty pack"})
                keep = {k: str(item.get(k) or "")[:300] for k in ("title", "focus", "lang")}
                keep["repo"] = app.info.name
                keep.update(material=item["material"][:200_000], createdAt=time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), status="new", source="archlens")
                self.json(200, {"id": outbox_add(app.info.root, keep)})
            except (ValueError, RuntimeError) as exc:
                self.json(400, {"error": str(exc)})

        def do_GET(self):  # noqa: N802 (http.server API)
            url = urlparse(self.path)
            q = parse_qs(url.query)
            try:
                if url.path in ("/", "/index.html"):
                    self.send(200, app.index(), "text/html")
                elif url.path in STATIC:
                    with open(os.path.join(WEB, *url.path.strip("/").split("/")), "rb") as fh:
                        self.send(200, fh.read(), STATIC[url.path])
                elif url.path == "/api/config":
                    from .usage import config
                    self.json(200, config())
                elif url.path == "/api/login":
                    from .usage import clear_status, config, login_view
                    clear_status()
                    self.json(200, {"ok": True, "login": login_view(), "providers": config()["providers"]})
                elif url.path == "/api/usage":
                    from .usage import usage_view
                    provider = (q.get("provider") or ["cursor"])[0]
                    if provider not in ("claude", "cursor"):
                        provider = "cursor"
                    self.json(200, usage_view(provider))
                elif url.path == "/api/info":
                    info = app.info
                    self.json(200, {"name": info.name, "root": info.root, "branch": info.branch, "isGit": info.is_git,
                                    "defaultBranch": info.default_branch,
                                    "branches": list_branches(info.root) if info.is_git else [],
                                    "prs": list_prs(info.root) if info.is_git else []})
                elif url.path == "/api/model":
                    self.send(200, app.model(app.params(q)), "application/json")
                elif url.path == "/api/outbox":
                    self.json(200, {"pending": outbox_pending((q.get("id") or [""])[0])})
                elif url.path == "/api/stamp":
                    p = app.params(q)
                    self.json(200, {"stamp": app.stamp(p) + ":" + app.notes_stamp(p)})
                else:
                    self.send(404, b"not found", "text/plain")
            except GitError as exc:
                self.json(400, {"error": str(exc)})
            except (ValueError, KeyError) as exc:
                self.json(400, {"error": f"bad request: {exc}"})
            except Exception as exc:  # surface analysis bugs in the page instead of a dropped connection
                import traceback

                traceback.print_exc()
                self.json(500, {"error": f"{type(exc).__name__}: {exc}"})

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
