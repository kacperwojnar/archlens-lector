"""What an agent can do with the map: read it exactly, look through lenses, and draw on it.

One list of tools for every way in: Claude Code and Cursor over stdio (archlens mcp), and the map's own server over
HTTP, where the agent that archlens or Lector starts by itself connects. It speaks the Model Context Protocol
directly, so nothing has to be installed beside archlens.
"""
from __future__ import annotations

import json
import re
import sys

from . import business
from .drawings import FORMAT, report
from .query import (callees, callers, changes, consumers, entry_points, find, impact, member_info, message_flow, overview,
                    path, publishers, type_info)
from .workspace import Workspace, scope_of

PROTOCOL = "2025-06-18"
LIMIT = 24_000
INSTRUCTIONS = """archlens is a fixed architecture map of this repository, built from the code: modules, types, members, calls and messages,
with the current change laid over it. Use its tools to answer from the exact model instead of guessing.
When you explain code or a change you made, you can also draw on the map with draw_on_map: choose any level of abstraction that makes the
matter clear (the states of a saga, events, what each kind of user may do, the life of one domain object, money, time, trust, or your own idea),
point every node at its place in the code, and the person sees it over the map at once, with your narration. archlens checks each node and
arrow against the code and tells you which ones it does not confirm.
Above the map lies what the product does for the people who use it: get_use_cases reads it, and when your change adds or alters something they do, describe_use_cases keeps it true."""

S = {"type": "string"}
N = {"type": "integer"}


WRITES = ("draw_on_map", "describe_use_cases")


def _schema(props: dict, *required: str) -> dict:
    return {"type": "object", "properties": props, "required": list(required)}


class Tools:
    """The tools over one workspace and scope. on_use(name, arguments) and on_draw(drawing) tell a page what the agent does."""

    def __init__(self, workspace: Workspace, scope: dict | None = None, on_use=None, on_draw=None, fixed: dict | None = None):
        self.ws = workspace
        self.scope = scope_of(scope)
        self.on_use = on_use
        self.on_draw = on_draw
        self.fixed = fixed or {}  # fields every drawing of this run carries: its id, language, conversation
        text = {"text": {**S, "description": "name, route or message"}}
        ref = {"id": {**S, "description": "id, Type or Type.member"}}
        deep = {**ref, "depth": N}
        self.list = [
            ("get_overview", "Modules, their dependencies, entry points and messages.", _schema({}), lambda a: overview(self.model())),
            ("get_changes", "Changed symbols, clusters and stored groups for the current scope.", _schema({}), lambda a: changes(self.model())),
            ("explain_change", "Short explanation of the current change: goal, steps in order, work that does not fit, and what to watch.", _schema({}), self._explain),
            ("find_symbol", "Find types and members by name, route or message.", _schema(text, "text"), lambda a: find(self.model(), a["text"])),
            ("search_code", "Lines of the repository's source that contain a text or match a regular expression, as path:line.",
             _schema({"text": S, "path": {**S, "description": "only files whose path contains this"}, "regex": {"type": "boolean"}}, "text"), self._search),
            ("read_code", "Source lines of a file, numbered. Whole file when start and end are left out.",
             _schema({"path": S, "start": N, "end": N}, "path"), self._read),
            ("get_type", "Doc, bases, members and roles of one type.", _schema(ref, "id"), lambda a: type_info(self.model(), a["id"])),
            ("get_member", "A member's signature, body or diff, calls and callers.", _schema({**ref, "code": {"type": "boolean"}}, "id"),
             lambda a: member_info(self.model(), a["id"], code=a.get("code", True))),
            ("get_callers", "Who calls this member or type, up to depth.", _schema(deep, "id"), lambda a: callers(self.model(), a["id"], depth=int(a.get("depth") or 2))),
            ("get_callees", "What this member or type calls, up to depth.", _schema(deep, "id"), lambda a: callees(self.model(), a["id"], depth=int(a.get("depth") or 2))),
            ("get_publishers", "Members that publish this message.", _schema({"message": S}, "message"), lambda a: publishers(self.model(), a["message"])),
            ("get_consumers", "Types that consume this message.", _schema({"message": S}, "message"), lambda a: consumers(self.model(), a["message"])),
            ("get_message_flow", "Walk calls from a member and cross message hops to consumers.", _schema(deep, "id"),
             lambda a: message_flow(self.model(), a["id"], depth=int(a.get("depth") or 4))),
            ("get_path", "Shortest call or message path between two members or types.", _schema({"source": S, "target": S}, "source", "target"),
             lambda a: path(self.model(), a["source"], a["target"])),
            ("get_impact", "What breaks if this member or type changes: reverse reachability up to entry points.", _schema(ref, "id"), lambda a: impact(self.model(), a["id"])),
            ("get_entry_points", "HTTP, message and program entry points; optionally only those that reach an id.", _schema({"reaching": S}),
             lambda a: entry_points(self.model(), reaching=a.get("reaching") or None)),
            ("list_lenses", "Ready views computed from the code: state machines, messages, roles, domain objects, the current change. Starting points for your own drawing.",
             _schema({}), lambda a: self.ws.lenses(self.scope, self.fixed.get("lang") or "en")),
            ("get_lens", "One of those views as a drawing with places and proof, for example states:InvoiceSaga, events, roles, object:Invoice, change.",
             _schema({"id": S}, "id"), self._lens),
            ("list_drawings", "Drawings already on this map.", _schema({}), self._drawings),
            ("get_drawing", "One drawing of the map, to continue it or draw a new version.", _schema({"id": S}, "id"),
             lambda a: slim(self.ws.drawing(self.scope, a["id"]) or {"error": "no such drawing"})),
            ("draw_on_map", "Draw your own view over the architecture map and narrate it. The person sees it at once. Every node and arrow is checked against the code; "
             "the answer lists what the code does not confirm, so you can correct it and draw again with the same id.\nFormat:\n" + FORMAT, DRAW_SCHEMA, self._draw),
            ("get_use_cases", "What the product does, told by the people who use it: areas, use cases with their steps, rules and failures, and the place in the code of each.",
             _schema({"id": {**S, "description": "only this case, or the cases of this area"}, "lang": S}), self._cases),
            ("describe_use_cases", "Write or renew use cases on the level above the map. A case with a known id is replaced, the others stay; \"gone\" takes ids away. "
             "The answer lists what the code does not show. Send one object {\"lang\", \"title\", \"kick\", \"for\", \"who\": [], \"areas\": [], \"cases\": [], \"parts\": {module: {\"say\", \"f\"}}, \"gone\": []}, "
             "whose things have the forms after \"app\", \"who\", \"area\", \"case\" and \"part\" here:\n" + business.FORMAT, CASES_SCHEMA, self._describe),
        ]
        if on_draw:  # an agent that was asked for one drawing changes nothing else
            self.list = [x for x in self.list if x[0] != "describe_use_cases"]
        self.by_name = {name: run for name, _, _, run in self.list}

    def model(self) -> dict:
        return self.ws.model(self.scope)

    # --- the tools that are not plain queries --------------------------------------------------------------
    def _explain(self, a: dict) -> str:
        from .explain import brief_markdown, change_brief

        return brief_markdown(change_brief(self.model()))

    def _search(self, a: dict):
        text = str(a.get("text") or "")
        if len(text) < 2:
            return {"error": "give at least two characters"}
        try:
            pattern = re.compile(text if a.get("regex") else re.escape(text), re.I)
        except re.error as exc:
            return {"error": f"bad regular expression: {exc}"}
        out, total = [], 0
        for path_, body in (self.model().get("text") or {}).items():
            if a.get("path") and str(a["path"]).lower() not in path_.lower():
                continue
            for n, line in enumerate(body.split("\n"), 1):
                if pattern.search(line[:2000]):
                    total += 1
                    if len(out) < 60:
                        out.append(f"{path_}:{n}: {line.strip()[:200]}")
        return "\n".join(out) + (f"\n… {total - len(out)} more" if total > len(out) else "") if out else "nothing found"

    def _read(self, a: dict):
        want = str(a.get("path") or "").replace("\\", "/")
        texts = self.model().get("text") or {}
        names = [f for f in texts if f == want or f.endswith("/" + want.lstrip("/"))]
        if len(names) != 1:
            return {"error": "no such source file" if not names else "several files end like this: " + ", ".join(names[:8])}
        rows = texts[names[0]].split("\n")
        start = max(1, int(a.get("start") or 1))
        end = min(len(rows), int(a.get("end") or len(rows)), start + 399)
        return names[0] + "\n" + "\n".join(f"{n}\t{rows[n - 1]}" for n in range(start, end + 1)) + (f"\n… {len(rows) - end} more lines" if end < len(rows) else "")

    def _lens(self, a: dict):
        got = self.ws.lens(self.scope, str(a.get("id") or ""), self.fixed.get("lang") or "en")
        return slim(got) if got else {"error": "this repository has nothing to show through that lens", "lenses": [x["id"] for x in self.ws.lenses(self.scope)]}

    def _drawings(self, a: dict):
        return [{"id": d["id"], "title": d["title"], "level": d["level"], "by": d.get("by"), "count": d["count"]} for d in self.ws.drawings(self.scope)]

    def _draw(self, a: dict):
        raw = a.get("drawing") if isinstance(a.get("drawing"), dict) else a
        got = self.ws.draw(self.scope, {**raw, **self.fixed})
        if self.on_draw:
            self.on_draw(got)
        return report(got)

    def _cases(self, a: dict):
        got = business.slim(business.view(self.ws, self.scope, str(a.get("lang") or self.fixed.get("lang") or "en"))["business"])
        if a.get("id"):
            return [c for c in got["cases"] if a["id"] in (c["id"], c.get("area"))] or {"error": "no such case", "ids": [c["id"] for c in got["cases"]]}
        if len(json.dumps(got, ensure_ascii=False)) > LIMIT:
            got["cases"] = [{k: c[k] for k in ("id", "area", "n", "gain") if k in c} for c in got["cases"]]
            got["note"] = "Ask with the id of a case or of an area for its steps, rules and failures."
        return got

    def _describe(self, a: dict):
        book = business.save(self.ws.root, business.merge(self.ws.root, a), "agent")
        return business.report(business.check(self.ws.look(self.scope), book))

    # --- the protocol --------------------------------------------------------------------------------------
    def call(self, name: str, arguments: dict) -> tuple[str, bool]:
        run = self.by_name.get(name)
        if not run:
            return f"unknown tool {name}", True
        if self.on_use:
            self.on_use(name, arguments)
        try:
            got = run(arguments)
        except KeyError as exc:
            return f"missing argument {exc}", True
        except (ValueError, TypeError, RuntimeError) as exc:
            return str(exc), True
        text = got if isinstance(got, str) else json.dumps(got, ensure_ascii=False, separators=(",", ":"))
        return (text if len(text) <= LIMIT else text[:LIMIT] + f"\n… cut, {len(text) - LIMIT} characters more; ask for something narrower"), False

    def handle(self, message) -> dict | None:
        """The answer to one JSON-RPC message; None for a notification."""
        if not isinstance(message, dict) or "method" not in message:
            return {"jsonrpc": "2.0", "id": None, "error": {"code": -32600, "message": "invalid request"}} if not isinstance(message, dict) else None
        method, params, mid = message["method"], message.get("params") or {}, message.get("id")
        if mid is None:
            return None
        if method == "initialize":
            result = {"protocolVersion": params.get("protocolVersion") or PROTOCOL, "capabilities": {"tools": {}},
                      "serverInfo": {"name": "archlens", "version": "0.2.0"}, "instructions": INSTRUCTIONS}
        elif method == "ping":
            result = {}
        elif method == "tools/list":
            result = {"tools": [{"name": n, "description": d, "inputSchema": s, "annotations": {"readOnlyHint": n not in WRITES}} for n, d, s, _ in self.list]}
        elif method == "tools/call":
            text, failed = self.call(str(params.get("name")), params.get("arguments") if isinstance(params.get("arguments"), dict) else {})
            result = {"content": [{"type": "text", "text": text}], "isError": failed}
        elif method in ("resources/list", "prompts/list", "resources/templates/list"):
            result = {method.split("/")[0] if "templates" not in method else "resourceTemplates": []}
        else:
            return {"jsonrpc": "2.0", "id": mid, "error": {"code": -32601, "message": f"unknown method {method}"}}
        return {"jsonrpc": "2.0", "id": mid, "result": result}


def slim(d: dict) -> dict:
    """A checked drawing without what an agent does not need."""
    if "nodes" not in d:
        return d
    nodes = [{k: v for k, v in {"id": n["id"], "label": n["label"], "kind": n["kind"], "lane": n.get("lane"), "note": n.get("note"), "at": n.get("at") or None,
                                "code": [f"{p['file']}:{p['line']}" for p in n["places"][:2]], "proof": n["proof"], "change": n.get("change")}.items() if v} for n in d["nodes"]]
    edges = [{k: v for k, v in {"from": e["from"], "to": e["to"], "label": e.get("label"), "quote": e.get("quote"), "proof": e["proof"], "change": e.get("change")}.items() if v} for e in d["edges"]]
    return {"id": d.get("id"), "title": d["title"], "summary": d["summary"], "lanes": d["lanes"], "nodes": nodes, "edges": edges}


_ITEM = {"type": "object", "additionalProperties": True}
CASES_SCHEMA = {
    "type": "object", "properties": {"lang": S, "title": S, "kick": S, "for": S, "parts": {"type": "object", "additionalProperties": True}, "gone": {"type": "array", "items": S},
                                     **{key: {"type": "array", "items": {"type": "object", "additionalProperties": True}} for key in ("who", "areas", "cases")}}, "required": ["cases"]}

DRAW_SCHEMA = {
    "type": "object",
    "properties": {
        "id": {**S, "description": "only to replace an earlier drawing"}, "title": S, "kick": S, "pull": S, "level": S, "question": S, "summary": S, "lang": S,
        "form": {"type": "string", "enum": ["flow", "lanes"]},
        "lanes": {"type": "array", "items": _ITEM},
        "nodes": {"type": "array", "items": {"type": "object", "additionalProperties": True, "required": ["id", "label"], "properties": {
            "id": S, "label": S, "kind": S, "lane": S, "note": S, "at": {"type": "array", "items": S}, "quote": S, "cover": {"type": "boolean"}}}},
        "edges": {"type": "array", "items": {"type": "object", "additionalProperties": True, "required": ["from", "to"], "properties": {
            "from": S, "to": S, "label": S, "at": {"type": "array", "items": S}, "quote": S, "missing": {"type": "boolean"}}}},
        "steps": {"type": "array", "items": {"type": "object", "additionalProperties": True, "properties": {
            "by": S, "aha": {"type": "boolean"}, "h": S, "say": S, "r": S, "show": {"type": "array", "items": S}, "quote": S,
            "v": {"type": "object", "additionalProperties": True, "description": "only when you were asked for moving pictures: the picture of this step"}}}},
        "next": {"type": "array", "items": S},
    },
    "required": ["title", "level", "summary", "nodes", "edges", "steps", "next"],
}


def serve_stdio(tools: Tools) -> None:
    """One JSON message per line on stdin and stdout, until stdin closes."""
    for stream in (sys.stdin, sys.stdout):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8", errors="replace", **({"newline": "\n"} if stream is sys.stdout else {}))
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            message = json.loads(line)
        except json.JSONDecodeError:
            answer = {"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "not JSON"}}
        else:
            answer = [a for a in map(tools.handle, message) if a] if isinstance(message, list) else tools.handle(message)
        if answer:
            sys.stdout.write(json.dumps(answer, ensure_ascii=False) + "\n")
            sys.stdout.flush()
