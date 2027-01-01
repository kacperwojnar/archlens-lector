"""Local Lector server: it starts, gathers the addresses of all features, and serves the page.

Open the address this prints. In the page, Usage chooses whether answers use the Claude plan or the Cursor plan (explain/answers.py), and
sign-in starts there too. Each folder says in its routes.py which address calls which function.
"""
from __future__ import annotations

import http.client
import json
import os
import socket
import threading
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import beside  # noqa: F401  (first: it finds archlens, which the others need)

import conversations.routes
import days.routes
import explain.routes
import projects.routes
from archlens.shared import marks, settings, version
from archlens.shared.hosts import OwnNames, Server, read_json
from archlens.shared.signin import NAMES, cursor_label, providers
from conversations import cloud, exports
from explain import answers
from projects import known

INDEX = Path(__file__).resolve().parent / "web" / "dist" / "index.html"  # built from lector/web/src, and kept in the repository: nobody needs Node to run it
HOST = "127.0.0.1"
PORT = int(os.environ.get("LECTOR_PORT") or "7331")

# Two features need something of another one, and do not import each other: it is handed over here.
explain.routes.look_into = known.look
projects.routes.spent = answers.add_usage


# ---------- the addresses of the app itself ----------
def the_page(page) -> None:
    page.send_bytes(200, INDEX.read_bytes(), "text/html; charset=utf-8")


def moved(page) -> None:
    """The page was shown under /next while it was being written, and somebody may have kept that address. The browser carries what follows # along."""
    page.send_response(302)
    page.send_header("Location", "/")
    page.send_header("Content-Length", "0")
    page.end_headers()


def show_settings(page) -> None:
    """The ones archlens keeps to as well."""
    page.send_json(200, {"ok": True, "settings": settings.load()})


def save_settings(page) -> None:
    try:
        now = settings.save(page.read_json(400_000))  # with the kept texts for the model
    except (ValueError, OSError) as exc:
        page.send_json(400, {"error": str(exc)})
        return
    page.send_json(200, {"ok": True, "settings": now})


def show_marks(page) -> None:
    """What has been learned about drawing, by both apps."""
    page.send_json(200, {"ok": True, "marks": marks.load()})


def save_marks(page) -> None:
    try:
        now = marks.save(page.read_json(100_000))
    except (ValueError, OSError) as exc:
        page.send_json(400, {"error": str(exc)})
        return
    page.send_json(200, {"ok": True, "marks": now})


def show_version(page) -> None:
    page.send_json(200, version.view("lector"))


def update(page) -> None:
    try:
        version.update()
    except (ValueError, OSError) as exc:
        page.send_json(400, {"error": str(exc)})
        return
    page.send_json(200, {"ok": True})


OWN = ({"/": the_page, "/index.html": the_page, "/next": moved, "/api/settings": show_settings, "/api/marks": show_marks, "/api/version": show_version}, {"/api/settings": save_settings, "/api/marks": save_marks, "/api/update": update})
PARTS = (conversations.routes, days.routes, projects.routes, explain.routes)


def gathered(*tables: dict) -> dict:
    """All addresses in one table. Two features cannot answer at the same one."""
    out: dict = {}
    for table in tables:
        twice = out.keys() & table.keys()
        if twice:
            raise ValueError(f"two features answer at {sorted(twice)}")
        out.update(table)
    return out


ROUTES = {"GET": gathered(OWN[0], *(part.GET for part in PARTS)), "POST": gathered(OWN[1], *(part.POST for part in PARTS))}


class Handler(OwnNames, BaseHTTPRequestHandler):
    """One request. The functions in routes.py get it as page: url, query and the ways to read and to answer."""
    protocol_version = "HTTP/1.1"
    names_from = "LECTOR_HOSTS"

    def friend(self) -> bool:  # the add-on for the browser brings conversations, and may do nothing else
        return self.command == "POST" and self.path == "/api/claude/sync" and self.headers.get("Origin") == cloud.origin()

    def first(self, name: str, other: str = "") -> str:
        """One value of the address."""
        return (self.query.get(name) or [other])[0]

    def talk(self) -> tuple[str, str]:
        """The conversation that the address names."""
        return self.first("source"), self.first("id")

    def read_json(self, most: int) -> object:
        return read_json(self, most)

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

    def not_found(self) -> None:
        self.send_bytes(404, b"not found", "text/plain")

    def answer(self) -> None:
        self.url = urlparse(self.path)
        self.query = parse_qs(self.url.query)
        table, path = ROUTES[self.command], self.url.path
        # an address that ends with / stands for everything under it
        found = table.get(path) or next((route for start, route in table.items() if len(start) > 1 and start.endswith("/") and path.startswith(start)), Handler.not_found)
        found(self)

    do_GET = do_POST = answer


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
