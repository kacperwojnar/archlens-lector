"""Stand-in for claude.ai: an invented account with conversations and sessions in the cloud. It answers only to who is signed in."""
import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

ORG = "0a0a0a0a-1111-4111-8111-000000000001"
at = lambda n: f"2026-12-{1 + n // 1440:02d}T{n // 60 % 24:02d}:{n % 60:02d}:00Z"


def talk(n: int) -> dict:
    return {"uuid": f"{n:08d}-2222-4222-8222-222222222222", "name": f"Rozmowa numer {n}", "created_at": at(n), "updated_at": at(n), "is_temporary": False}


def said(kind: str, n: int, text: str, **more) -> dict:
    """An event as the server gives it; the inner shape has changed before, so half of them come wrapped."""
    message = {"role": kind, "content": text if kind == "user" else [{"type": "thinking", "thinking": "nie pokazuj"}, {"type": "text", "text": text}], "stop_reason": "end_turn"}
    plain = {"type": kind, "uuid": f"e{n:04d}", "message": message, "parent_tool_use_id": None, **more}
    return {**plain, "created_at": at(n)} if n % 2 else {"created_at": at(n), kind: {"uuid": plain["uuid"], "internal_anthropic_catchall": {k: plain[k] for k in plain if k not in ("type", "uuid")}}}


class Site:
    """forward: whether a session is read from its beginning or from its end when nobody says from where."""

    def __init__(self, forward: bool = True):
        self.forward, self.asked = forward, []
        self.talks = [talk(n) for n in range(1, 231)][::-1]
        self.sessions = {}
        self.session("session_01AAAA", "Popraw zwroty", [said("user", 1, "Dlaczego zwrot idzie dwa razy?"), said("assistant", 2, "Bramka nie pamięta numeru.")])
        site = self

        class Handler(BaseHTTPRequestHandler):
            protocol_version = "HTTP/1.1"

            def log_message(self, *args):
                pass

            def do_GET(self):
                url = urlparse(self.path)
                site.asked.append(self.path)
                code, got = site.answer(url.path, {k: v[0] for k, v in parse_qs(url.query).items()}, self.headers)
                body = json.dumps(got).encode()
                self.send_response(code)
                if url.path == "/login":
                    self.send_header("Set-Cookie", "sessionKey=invented; Path=/; HttpOnly; SameSite=Lax")
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.url = "http://127.0.0.1:%d" % self.server.server_port
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def session(self, name: str, title: str, events: list) -> None:
        self.sessions[name] = {"id": name, "title": title, "events": events, "session_status": "idle", "session_context": {"sources": [{"type": "git_repository", "url": "https://github.com/someone/webshop"}]}}

    def answer(self, path: str, ask: dict, headers) -> tuple[int, object]:
        if path == "/login":
            return 200, {}
        if "sessionKey=invented" not in (headers.get("Cookie") or ""):
            return 403, {"error": "sign in"}
        if path == "/api/organizations":
            return 200, [{"uuid": ORG, "capabilities": ["chat", "claude_max"]}, {"uuid": "ffffffff-1111-4111-8111-000000000001", "capabilities": ["api"]}]
        base = f"/api/organizations/{ORG}/chat_conversations"
        if path == base:
            skip = int(ask.get("offset", 0))
            return 200, self.talks[skip:skip + int(ask["limit"])]
        if path.startswith(base + "/"):
            found = next((t for t in self.talks if t["uuid"] == path.rsplit("/", 1)[1]), None)
            n = found and int(found["uuid"][:8])
            return (200, {**found, "chat_messages": [] if n == 3 else [{"uuid": "m1", "sender": "human", "text": f"Pytanie {n}", "created_at": at(n)}, {"uuid": "m2", "parent_message_uuid": "m1", "sender": "assistant", "content": [{"type": "text", "text": f"Odpowiedź {n}"}], "created_at": at(n)}]}) if found and n != 5 else (404, {})
        if path.startswith("/v1/code/"):
            return 404, {"error": "an address that is not there"}
        if path.startswith("/v1/sessions"):
            if headers.get("x-organization-uuid") != ORG:
                return 400, {}
            if path == "/v1/sessions":
                rows = [{k: v for k, v in s.items() if k != "events"} | {"updated_at": max((e["created_at"] for e in s["events"]), default=at(0))} for s in self.sessions.values()]
                return 200, {"data": rows, "has_more": False, "last_id": rows[-1]["id"] if rows else None}
            rows, limit = self.sessions[path.split("/")[3]]["events"], min(int(ask["limit"]), 3)
            name = lambda e: e.get("uuid") or next(e[k]["uuid"] for k in ("user", "assistant") if k in e)
            ids = [name(e) for e in rows]
            if "after_id" in ask:
                begin = ids.index(ask["after_id"]) + 1
                page, more = rows[begin:begin + limit], begin + limit < len(rows)
            elif "before_id" in ask or not self.forward:
                end = ids.index(ask["before_id"]) if "before_id" in ask else len(rows)
                page, more = rows[max(0, end - limit):end], end > limit
            else:
                page, more = rows[:limit], len(rows) > limit
            return 200, {"data": page, "has_more": more, "first_id": name(page[0]) if page else None, "last_id": name(page[-1]) if page else None}
        return 404, {}
