"""One indexed look at a built model: symbols, relations and the source lines behind them.

Lenses read facts from it, and drawings are checked against it. It is made once per model and never changes it.
"""
from __future__ import annotations

import difflib
import re
from collections import defaultdict, deque

WORD = re.compile(r"[A-Z]+(?![a-z])|[A-Z]?[a-z]+|\d+")
HANDLERS = ("Consume", "ConsumeAsync", "Handle", "HandleAsync", "HandleMessage", "Process")
LITERAL = re.compile(r"""(['"`])((?:https?://[^'"`\s]+|/)[^'"`\s]*)\1""")
VERB = re.compile(r"""method\s*[:=]\s*['"`](\w+)|\.(get|post|put|patch|delete)\s*[(<]""", re.I)
RELATION = {"message": "message", "calls": "call", "inherits": "inherits", "implements": "implements", "uses": "uses"}


def simple(name: str) -> str:
    return (name or "").rsplit(".", 1)[-1]


def words(name: str) -> list[str]:
    """InvoiceSubmitted -> ["invoice", "submitted"]; plurals keep their singular."""
    out = []
    for w in WORD.findall(name or ""):
        w = w.lower()
        out.append(w[:-3] + "y" if w.endswith("ies") and len(w) > 4 else w[:-1] if w.endswith("s") and not w.endswith("ss") and len(w) > 3 else w)
    return out


def code_of(line: str, lang: str = "") -> str:
    """The line without its comment, so words in a comment are not taken for code."""
    s = line.strip()
    if s.startswith(("//", "/*", "* ", "*/")) or s == "*":
        return ""
    if lang == "python":
        return "" if s.startswith("#") else re.sub(r"\s#\s.*$", "", line)
    return re.sub(r"(?<!:)//.*$", "", line)


class Look:
    def __init__(self, model: dict):
        self.model = model
        self.types = {t["id"]: t for t in model.get("types") or []}
        self.members = {m["id"]: m for m in model.get("members") or []}
        self.modules = {m["id"]: m for m in model.get("modules") or []}
        self.of: dict[str, list[dict]] = defaultdict(list)
        self.callers: dict[str, list[str]] = defaultdict(list)
        self.callees: dict[str, list[str]] = defaultdict(list)
        self.pubs: dict[str, list[str]] = defaultdict(list)
        self.cons: dict[str, list[str]] = defaultdict(list)
        self.edges: dict[tuple[str, str], dict] = {}
        self._http: dict[str, list[tuple[str, int, str]]] | None = None
        self._lines: dict[str, list[str]] = {}
        self._added: dict[str, set[int]] = {}
        self._names: dict[str, list[tuple[str, str]]] = defaultdict(list)
        for m in self.members.values():
            self.of[m["t"]].append(m)
            for c in m.get("calls") or []:
                if c[4]:
                    self.callers[c[4]].append(m["id"])
                    self.callees[m["id"]].append(c[4])
            for msg, _ in m.get("pub") or []:
                self.pubs[msg].append(m["id"])
        for t in self.types.values():
            for msg, _ in t.get("consumes") or []:
                self.cons[msg].append(t["id"])
            for label in {t["name"], simple(t["name"])}:
                self._names[label.lower()].append(("t", t["id"]))
        for m in self.members.values():
            t = self.types.get(m["t"])
            if t:
                for owner in {t["name"], simple(t["name"])}:
                    self._names[f"{owner}.{m['name']}".lower()].append(("m", m["id"]))
        for e in model.get("edges") or []:
            hit = self.edges.setdefault((e["s"], e["t"]), {"k": set(), "labels": set()})
            hit["k"].update(e["k"])
            if e.get("label"):
                hit["labels"].add(e["label"])

    # --- a screen and the endpoint it calls ---------------------------------------------------------------
    @staticmethod
    def route_key(route: str) -> str:
        route = re.sub(r"^https?://[^/]+", "", (route or "").split("?")[0])
        route = re.sub(r"\$?\{[^{}]*\}|(?<=/):\w+|(?<=/)<[^<>/]+>", "{}", route)
        return "/" + route.strip("/").lower()

    @property
    def http(self) -> dict[str, list[tuple[str, int, str]]]:
        """member -> [(endpoint member, line, "POST /api/x")], for code that calls a route this repository defines."""
        if self._http is None:
            self._http = {}
            routes = [(self.route_key(r), v.upper(), m["id"], r) for m in self.members.values() if m.get("status") != "removed"
                      for v, r in m.get("ep") or []]
            for m in self.members.values() if routes else []:
                if m.get("ep") or m.get("kind") in ("field", "property", "enum"):
                    continue
                rows = self.body(m)
                verbs = {(a or b).upper() for _, x in rows for a, b in VERB.findall(x)}
                for n, text in rows:
                    for _, literal in LITERAL.findall(text):
                        key = self.route_key(literal)
                        here = {(a or b).upper() for a, b in VERB.findall(text)} or verbs or {"GET"}
                        hits = [r for r in routes if r[0] == key] or ([r for r in routes if r[0].endswith(key)] if key.count("/") >= 1 and len(key) > 3 else [])
                        good = [r for r in hits if r[1] in here or r[1] == "ANY"]
                        for _, verb, mid, route in (good if len({r[2] for r in good}) == 1 else []):
                            self._http.setdefault(m["id"], []).append((mid, n, f"{verb} {route}"))
        return self._http

    # --- text --------------------------------------------------------------------------------------------
    def lines(self, file: str | None) -> list[str]:
        if not file:
            return []
        if file not in self._lines:
            text = (self.model.get("text") or {}).get(file)
            self._lines[file] = text.split("\n") if text else []
        return self._lines[file]

    def body(self, item: dict) -> list[tuple[int, str]]:
        """(line number, code without comments) of a member or a type as it is now."""
        if item.get("status") == "removed":
            return []
        t = item if "module" in item else self.types.get(item.get("t") or "") or {}
        rows = self.lines(item.get("file"))
        a, b = item.get("line") or 1, item.get("end") or 0
        return [(n, code_of(rows[n - 1], t.get("lang") or "")) for n in range(a, min(b, len(rows)) + 1)]

    def line(self, file: str, n: int) -> str:
        rows = self.lines(file)
        return rows[n - 1].strip() if 0 < n <= len(rows) else ""

    def added(self, file: str) -> set[int]:
        """Lines of the file that this change wrote. Empty when the file did not change."""
        if file not in self._added:
            base = (self.model.get("baseText") or {}).get(file)
            rows, out = self.lines(file), set()
            if base is not None and rows:
                a = [x.rstrip() for x in base.split("\n")]
                for tag, _, _, j1, j2 in difflib.SequenceMatcher(None, a, [x.rstrip() for x in rows], autojunk=False).get_opcodes():
                    if tag in ("insert", "replace"):
                        out.update(range(j1 + 1, j2 + 1))
            elif any(t.get("file") == file and t.get("status") == "added" for t in self.types.values()):
                out = set(range(1, len(rows) + 1))
            self._added[file] = out
        return self._added[file]

    # --- finding a place ---------------------------------------------------------------------------------
    def resolve(self, ref: str) -> list[dict]:
        """The places a reference names: an id, Type, Type.member, or path[:line]. Empty when there is none."""
        ref = str(ref or "").strip().strip("`")
        if not ref:
            return []
        if ref in self.members:
            return [self.place(self.members[ref])]
        if ref in self.types:
            return [self.place(self.types[ref])]
        m = re.match(r"^(.+?\.\w+):(\d+)(?:-(\d+))?$", ref)
        path, n = (m.group(1), int(m.group(2))) if m else (ref, 0)
        path = path.replace("\\", "/")
        files = [f for f in self.model.get("text") or {} if f == path or f.endswith("/" + path)]
        if len(files) == 1:
            return self.at_line(files[0], n)
        found = self._names.get(re.sub(r"\(.*\)$", "", ref).replace("::", ".").replace("#", ".").lower()) or []
        if not found and "." in ref:  # Namespace.Type.member and Outer.Inner.member
            parts = re.sub(r"\(.*\)$", "", ref).replace("::", ".").split(".")
            found = self._names.get(".".join(parts[-2:]).lower()) or [
                x for x in self._names.get(parts[-1].lower()) or [] if x[0] == "t" and (self.types[x[1]].get("ns") or "").lower().endswith(".".join(parts[:-1]).lower())]
        return [self.place(self.types[i] if kind == "t" else self.members[i]) for kind, i in found[:4]]

    def place(self, item: dict, line: int | None = None) -> dict:
        is_type = "module" in item
        t = item if is_type else self.types.get(item["t"]) or {}
        return {"t": t.get("id"), "m": None if is_type else item["id"], "file": item.get("file"),
                "line": line or item.get("line"), "end": line or item.get("end"),
                "name": simple(t.get("name") or "") + ("" if is_type else "." + str(item.get("name"))),
                "status": item.get("status")}

    def edited(self, path: str, lines: list[str]) -> list[dict]:
        """The places an edit touched, known by its file and some of the lines it wrote. Empty when the map does not show the file."""
        path = path.replace("\\", "/")
        types = [t for t in self.types.values() if t.get("file") == path and t.get("status") != "removed"]
        if not types:
            return [self.place(t) for t in self.types.values() if t.get("file") == path][:6]
        where: dict[str, list[int]] = {}
        for n, row in enumerate(self.lines(path), 1):
            where.setdefault(row.strip()[:300], []).append(n)
        rows = [where[x.strip()] for x in lines if x.strip() in where]
        # a line that stands in many places says little about where this edit was
        sure = [r for r in rows if len(r) == 1] or [r for r in rows if len(r) < 4]
        found: dict[str, dict] = {}
        for n in sorted({n for r in sure for n in r}):
            for p in self.at_line(path, n):
                key = p["m"] or p["t"]
                if key and key not in found:
                    found[key] = {**p, "line": p["line"], "end": p["end"]}
        if any(p["m"] for p in found.values()):  # the type itself says nothing more once its members are known
            found = {k: p for k, p in found.items() if p["m"]}
        if found:
            return list(found.values())[:12]
        ids = {t["id"] for t in types}
        changed = [m for m in self.members.values() if m["t"] in ids and m.get("status")]
        return [self.place(x) for x in (changed or types)][:12]

    def mentions(self, text: str, limit: int = 14) -> list[dict]:
        """The places a text talks about: names in backticks, dotted names and names written as code is."""
        found: dict[str, dict] = {}
        for m in re.finditer(r"`([^`\n]{2,120})`|\b([A-Za-z_][\w]*(?:\.[A-Za-z_]\w*)+|[A-Z][a-z0-9]+(?:[A-Z][A-Za-z0-9]*)+|[a-z]+(?:[A-Z][a-z0-9]+)+)", text):
            ref = (m.group(1) or m.group(2)).strip()
            if " " in ref:  # a piece of code: the first name in it
                ref = re.split(r"[\s(<]", ref)[0]
            got = self.resolve(ref)
            if not got or len({p["t"] for p in got}) > 2:
                continue
            for p in got[:2]:
                key = p["m"] or p["t"]
                if key:
                    found.setdefault(key, p)
            if len(found) >= limit:
                break
        return list(found.values())

    def asked(self, question: str, limit: int = 4) -> list[dict]:
        """The places a question is about. People type names as they speak: in small letters, or with an ending of their language."""
        found = {p["m"] or p["t"]: p for p in self.mentions(question, limit)}
        for word in re.findall(r"[^\W\d_]\w{3,}", question.lower()):
            for cut in range(4):
                name = word[:len(word) - cut]
                if len(name) < (4 if not cut else 6):
                    break
                got = self.resolve(name)
                if got:
                    for p in got[:2]:
                        found.setdefault(p["m"] or p["t"], p)
                    break
        return list(found.values())[:limit]

    def source(self, places: list[dict], room: int = 14000) -> str:
        """The code at these places, numbered, for a model that has to say what it does."""
        out = []
        for p in places:
            rows = self.lines(p["file"])
            first, last = p["line"] or 1, min(p["end"] or 0, len(rows))
            text = f"### {p['name']} {p['file']}:{first}\n" + "\n".join(f"{n}\t{rows[n - 1]}" for n in range(first, last + 1))
            out.append(text[:max(0, room)])
            room -= len(text)
            if room <= 0:
                break
        return "\n\n".join(out)

    def at_line(self, file: str, n: int) -> list[dict]:
        """The member, or else the type, around a line."""
        best = None
        for item in [*self.members.values(), *self.types.values()]:
            if item.get("file") != file or item.get("status") == "removed":
                continue
            a, b = item.get("line") or 0, item.get("end") or 0
            if n and a <= n <= b and (best is None or b - a <= (best["end"] or 0) - (best["line"] or 0)):
                best = item
        if best is not None:
            return [self.place(best, n)]
        rows = self.lines(file)
        if n > len(rows):
            return []
        hosts = [t for t in self.types.values() if t.get("file") == file]
        host = min(hosts, key=lambda t: (not t.get("synthetic"), t.get("line") or 0), default=None)
        return [{"t": host["id"] if host else None, "m": None, "file": file, "line": n or 1, "end": n or 1,
                 "name": file.rsplit("/", 1)[-1], "status": None}]

    def find_quote(self, quote: str, files: list[str] | None = None) -> dict | None:
        """The first line that holds the quoted code, with whitespace left out of the comparison."""
        want = re.sub(r"\s+", "", str(quote or "").strip().lstrip("+-").strip().strip("`"))
        if len(want) < 6:
            return None
        order = [f for f in files or [] if f]
        order += [f for f in self.model.get("text") or {} if f not in order]
        for f in order:
            rows = self.lines(f)
            squeezed = [re.sub(r"\s+", "", x) for x in rows]
            for i, row in enumerate(squeezed):
                if not row:
                    continue
                if want in row:
                    return self.at_line(f, i + 1)[0]
                if want.startswith(row):  # a quote that runs over several lines
                    joined, j = row, i + 1
                    while j < len(squeezed) and len(joined) < len(want):
                        joined += squeezed[j]
                        j += 1
                    if joined.startswith(want):
                        return self.at_line(f, i + 1)[0]
        return None

    # --- how two places are related ----------------------------------------------------------------------
    def entry(self, type_id: str) -> str | None:
        for n in HANDLERS:
            for m in self.of.get(type_id) or []:
                if m["name"] == n:
                    return m["id"]
        return None

    def _members(self, place: dict) -> list[str]:
        return [place["m"]] if place.get("m") else [m["id"] for m in self.of.get(place.get("t") or "") or []]

    def relation(self, a: dict, b: dict) -> dict | None:
        """The direct relation from place a to place b: {"how", "via"}; None when the code shows none."""
        am, bm = self._members(a), set(self._members(b))
        for mid in am:
            for callee in self.callees.get(mid) or []:
                if callee in bm:
                    return {"how": "call", "via": [mid, callee]}
        for mid in am:
            for target, n, route in self.http.get(mid) or []:
                if target in bm:
                    return {"how": "http", "via": [mid, target], "label": route}
        names = {simple((self.types.get(b.get("t") or "") or {}).get("name") or "")} if b.get("t") else set()
        for mid in am:
            for msg, tid in self.members[mid].get("pub") or []:
                if tid == b.get("t") and tid or simple(msg) in names:
                    return {"how": "publish", "via": [mid]}
                if b.get("t") in (self.cons.get(msg) or []):
                    return {"how": "message", "via": [mid, self.entry(b["t"]) or b["t"]], "label": msg}
        source = simple((self.types.get(a.get("t") or "") or {}).get("name") or "")
        if not a.get("m") or not self.of.get(a.get("t") or ""):
            for msg, _ in (self.types.get(b.get("t") or "") or {}).get("consumes") or []:
                if simple(msg) == source:
                    return {"how": "consume", "via": [b["t"]]}
        if a.get("t") != b.get("t"):
            hit = self.edges.get((a.get("t"), b.get("t")))
            if hit and (not a.get("m") or self._names_type(a["m"], b)):
                for k in ("inherits", "implements", "calls", "uses"):
                    if k in hit["k"]:
                        return {"how": RELATION[k], "via": []}
        elif a.get("t") and (not a.get("m") or not b.get("m")) and a.get("m") != b.get("m"):
            return {"how": "part", "via": []}
        elif a.get("m") and b.get("m") and a["m"] != b["m"] and self._names_member(a["m"], b["m"]):
            return {"how": "uses", "via": [a["m"]]}
        return None

    def _names_type(self, mid: str, b: dict) -> bool:
        name = simple((self.types.get(b.get("t") or "") or {}).get("name") or "")
        return bool(name) and any(re.search(rf"\b{re.escape(name)}\b", text) for _, text in self.body(self.members[mid]))

    def _names_member(self, mid: str, other: str) -> bool:
        name = self.members[other]["name"]
        return any(re.search(rf"\b{re.escape(name)}\b", text) for _, text in self.body(self.members[mid]))

    def steps_from(self, mid: str) -> list[tuple[str, str]]:
        out = [(c, "call") for c in self.callees.get(mid) or []]
        out += [(target, "http") for target, _, _ in self.http.get(mid) or []]
        for msg, _ in (self.members.get(mid) or {}).get("pub") or []:
            for tid in self.cons.get(msg) or []:
                e = self.entry(tid) or next((m["id"] for m in self.of.get(tid) or [] if m["kind"] in ("ctor", "method", "function")), None)
                if e:
                    out.append((e, "message:" + msg))
        # a call on an interface goes on in the types that implement it
        m = self.members.get(mid) or {}
        t = self.types.get(m.get("t") or "") or {}
        if t.get("kind") == "interface":
            for (s, target), e in self.edges.items():
                if target == t["id"] and "implements" in e["k"]:
                    out += [(x["id"], "implements") for x in self.of.get(s) or [] if x["name"] == m["name"]]
        return out

    def path(self, a: dict, b: dict, limit: int = 6) -> dict | None:
        """The shortest way from a to b through calls, messages and implementations."""
        goals = set(self._members(b))
        prev: dict[str, tuple[str, str] | None] = {m: None for m in self._members(a)}
        queue = deque((m, 0) for m in list(prev))
        while queue:
            cur, d = queue.popleft()
            if d >= limit:
                continue
            for nxt, how in self.steps_from(cur):
                if nxt in prev:
                    continue
                prev[nxt] = (cur, how)
                if nxt in goals:
                    chain, x = [], nxt
                    while x:
                        chain.append(x)
                        x = prev[x][0] if prev[x] else None
                    return {"how": "path", "via": chain[::-1]}
                queue.append((nxt, d + 1))
        return None

    def label(self, mid: str) -> str:
        m = self.members.get(mid)
        if m:
            return self.place(m)["name"]
        t = self.types.get(mid)
        return simple(t["name"]) if t else mid
