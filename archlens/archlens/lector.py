"""A project document for Lector, the narrated lesson app, built from the archlens model.

Lector maps a project by asking an AI to guess its structure from an outline of the files. archlens knows the
structure exactly, so this writes Lector's atlas from the model instead: areas from modules and namespaces, entry
points with their real file and line, flows between areas from calls and messages, and for every entry point the
ordered list of files a request passes through (Lector's "Trace" follows it instead of guessing). Prose an AI wrote
earlier (summary, area roles, glossary, patterns) is kept when an existing document is given. The change, with
the reviewer's notes and a unified diff Lector turns into a narrated lesson, rides along as "changes".
"""
from __future__ import annotations

import re
import time
from collections import defaultdict

from .gitscope import RefSnapshot, Scope, git

MAX_AREAS = 9
MAX_ENTRIES = 24
MAX_FLOWS = 16
MAX_MATERIAL = 60_000


def _simple(name: str) -> str:
    return name.rsplit(".", 1)[-1]


def _norm_route(name: str) -> str:
    """'POST /admin/forms/{id:guid}/runs' and 'POST /admin/forms/{id}/runs' are the same entry."""
    return re.sub(r"\{(\w+)(:[^}]*)?\}", r"{\1}", name.strip().lower())


def _short_module(name: str, all_names: list[str]) -> str:
    prefix = ""
    dotted = [n for n in all_names if "." in n]
    if len(dotted) >= 2:
        first = dotted[0].split(".")[0]
        if all(n.split(".")[0] == first for n in dotted):
            prefix = first + "."
    return name[len(prefix):] if prefix and name.startswith(prefix) else name


class _Index:
    def __init__(self, model: dict):
        self.model = model
        self.types = {t["id"]: t for t in model["types"] if t.get("status") != "removed"}
        self.members = {m["id"]: m for m in model["members"] if m.get("status") != "removed"}
        self.modules = {m["id"]: m for m in model["modules"]}
        self.type_members: dict[str, list[dict]] = defaultdict(list)
        for m in self.members.values():
            self.type_members[m["t"]].append(m)
        self.consumers: dict[str, list[str]] = defaultdict(list)
        for t in self.types.values():
            for msg, _ in t.get("consumes") or []:
                self.consumers[msg].append(t["id"])

    def entry_member(self, type_id: str) -> dict | None:
        ms = self.type_members.get(type_id, [])
        for m in ms:
            if re.fullmatch(r"(Consume|ConsumeAsync|Handle|HandleAsync|Process|ExecuteAsync|Run|RunAsync)", m["name"]):
                return m
        return next((m for m in ms if m["kind"] == "ctor" and m.get("calls")), None)

    def trace(self, start: dict, limit: int = 8) -> list[str]:
        """Files in the order a request reaches them: callees first, then the consumers of what it publishes."""
        files: list[str] = []
        seen: set[str] = set()
        queue = [(start["id"], 0)]
        while queue and len(files) < limit:
            mid, depth = queue.pop(0)
            if mid in seen:
                continue
            seen.add(mid)
            m = self.members.get(mid)
            if m is None:
                continue
            if m["file"] not in files:
                files.append(m["file"])
            if depth >= 4:
                continue
            for c in m.get("calls") or []:
                if c[4] and c[4] in self.members:
                    queue.append((c[4], depth + 1))
            for msg, _ in m.get("pub") or []:
                for tid in self.consumers.get(msg, []):
                    em = self.entry_member(tid)
                    if em is not None:
                        queue.append((em["id"], depth + 1))
        return files[:limit]


def _group_key(t: dict, module: dict) -> str:
    if t["lang"] in ("csharp", "java"):
        return t.get("ns") or "(global)"
    d = t["file"].rsplit("/", 1)[0] if "/" in t["file"] else ""
    p = module.get("path") or ""
    rel = d[len(p):].lstrip("/") if p and (d == p or d.startswith(p + "/")) else d
    return rel.split("/")[0] if rel else "."


LOGIC = {"method", "function", "endpoint", "component", "main"}


def _logic(ix: _Index, types: list[dict]) -> int:
    """How much behaviour a set of types holds; data shapes (records, DTOs, type aliases) do not count."""
    return sum(1 for t in types if any(m["kind"] in LOGIC for m in ix.type_members[t["id"]]))


def _area_name(mod: dict, names: list[str], repo: str) -> str:
    if mod["kind"] == "dotnet":
        return _short_module(mod["name"], names)
    folder = (mod.get("path") or "").rsplit("/", 1)[-1]
    return folder or mod["name"] or repo


def _label(key: str, base: str) -> str:
    last = key.rsplit("/", 1)[-1] if "/" in key else key.rsplit(".", 1)[-1]
    return "core" if not last or last.lower() in (base.lower(), "(global)", ".") else last


def _areas(ix: _Index) -> tuple[list[dict], dict[str, str]]:
    """Up to nine areas: modules, the ones with the most logic split by namespace, the smallest folded together."""
    names = [m["name"] for m in ix.modules.values()]
    repo = ix.model["meta"].get("repo", "")
    units = []
    for mod in ix.model["modules"]:
        ts = [t for t in ix.types.values() if t["module"] == mod["id"]]
        if ts:
            units.append({"name": _area_name(mod, names, repo), "types": ts, "test": mod.get("test"), "mod": mod})
    small = [u for u in units if len(u["types"]) < 4 or u["test"]]
    if len(units) > MAX_AREAS - 1 and len(small) > 1:
        units = [u for u in units if u not in small]
        units.append({"name": "Tools and tests", "types": [t for u in small for t in u["types"]], "test": True, "mod": None})
    while len(units) < MAX_AREAS:
        big = max((u for u in units if u["mod"] is not None and not u.get("split")), key=lambda u: _logic(ix, u["types"]), default=None)
        if big is None or _logic(ix, big["types"]) < 8:
            break
        groups: dict[str, list[dict]] = defaultdict(list)
        for t in big["types"]:
            groups[_group_key(t, big["mod"])].append(t)
        ranked = sorted(groups.items(), key=lambda kv: -len(kv[1]))
        if len(ranked) < 2:
            big["split"] = True
            continue
        ranked.sort(key=lambda kv: -_logic(ix, kv[1]))
        head = ranked[0]
        rest = [t for k, ts in ranked[1:] for t in ts]
        rest_labels = [_label(k, big["name"]) for k, _ in ranked[1:3]]
        units.remove(big)
        units.append({"name": f"{big['name']} · {_label(head[0], big['name'])}", "types": head[1], "test": big["test"], "mod": big["mod"], "split": True})
        units.append({"name": f"{big['name']} · " + " + ".join(rest_labels) + (" …" if len(ranked) > 3 else ""), "types": rest,
                      "test": big["test"], "mod": big["mod"], "split": True})
    areas, area_of = [], {}
    for i, u in enumerate(units[:MAX_AREAS]):
        aid = f"a{i + 1}"
        for t in u["types"]:
            area_of[t["id"]] = aid
        weight = lambda t: (-sum(1 for m in ix.type_members[t["id"]] if m.get("ep")), -len(ix.type_members[t["id"]]))
        files = list(dict.fromkeys(t["file"] for t in sorted(u["types"], key=weight)))[:40]
        areas.append({"id": aid, "name": u["name"][:40], "role": _role(ix, u["types"]), "files": files})
    return areas, area_of


def _role(ix: _Index, types: list[dict]) -> str:
    eps = sum(1 for t in types for m in ix.type_members[t["id"]] if m.get("ep"))
    cons = sum(1 for t in types if t.get("consumes"))
    parts = []
    if eps:
        parts.append(f"{eps} endpoints")
    if cons:
        parts.append(f"{cons} message consumers")
    key = sorted((t for t in types if not t.get("synthetic") or ix.type_members[t["id"]]),
                 key=lambda t: -len(ix.type_members[t["id"]]))[:3]
    names = ", ".join(_simple(t["name"]) if not t.get("synthetic") else t["name"] for t in key)
    return (", ".join(parts) + "; " if parts else "") + f"{len(types)} types, mainly {names}."


def _flows(ix: _Index, area_of: dict[str, str]) -> list[dict]:
    weight: dict[tuple[str, str], int] = defaultdict(int)
    messages: dict[tuple[str, str], list[str]] = defaultdict(list)
    for e in ix.model["edges"]:
        a, b = area_of.get(e["s"]), area_of.get(e["t"])
        if not a or not b or a == b:
            continue
        if "message" in e["k"]:
            messages[(a, b)].append(e.get("label") or "message")
            weight[(a, b)] += 5
        else:
            weight[(a, b)] += e.get("w", 1) * (2 if "calls" in e["k"] else 1)
    out = []
    for (a, b), w in sorted(weight.items(), key=lambda kv: -kv[1])[:MAX_FLOWS]:
        msgs = list(dict.fromkeys(messages.get((a, b), [])))
        label = ("messages: " + ", ".join(msgs[:2]) + ("…" if len(msgs) > 2 else "")) if msgs else "calls"
        out.append({"from": a, "to": b, "label": label[:40]})
    return out


def _entries(ix: _Index, old: dict[str, dict]) -> list[dict]:
    items = []
    for t in ix.types.values():
        test = ix.modules.get(t["module"], {}).get("test")
        if test:
            continue
        for m in ix.type_members[t["id"]]:
            for verb, route in m.get("ep") or []:
                kind = "ui" if verb == "PAGE" else "http"
                name = f"{verb} {route}" if kind == "http" else f"page {route}"
                items.append((kind, name, m, t))
        if t.get("consumes"):
            em = ix.entry_member(t["id"])
            if em is not None:
                for msg, _ in t["consumes"]:
                    items.append(("message", f"consumes {msg}", em, t))
        if "worker" in (t.get("stereo") or []):
            em = ix.entry_member(t["id"]) or next(iter(ix.type_members[t["id"]]), None)
            if em is not None:
                items.append(("job", f"job {_simple(t['name'])}", em, t))
    rank = {"http": 0, "message": 1, "job": 2, "ui": 3}
    items.sort(key=lambda x: (0 if x[2].get("status") else 1, rank.get(x[0], 4)))
    seen, per_type, out = set(), defaultdict(int), []
    for kind, name, m, t in items:
        key = _norm_route(name)
        if key in seen:
            continue
        changed = bool(m.get("status"))
        if not changed and per_type[t["id"]] >= 3:
            continue
        seen.add(key)
        per_type[t["id"]] += 1
        prev = old.get(key)
        what = (prev or {}).get("what") or m.get("doc") or _what(ix, m)
        out.append({"name": name[:80], "kind": kind, "file": m["file"], "line": m["line"], "what": what[:200],
                    "trace": ix.trace(m), **({"changed": m["status"]} if changed else {})})
        if len(out) >= MAX_ENTRIES:
            break
    return out


def _what(ix: _Index, m: dict) -> str:
    bits = []
    pubs = [p[0] for p in m.get("pub") or []]
    if pubs:
        bits.append("publishes " + ", ".join(dict.fromkeys(pubs)))
    callees = [ix.members[c[4]] for c in m.get("calls") or [] if c[4] in ix.members]
    label = lambda t: t["name"] if t.get("synthetic") else _simple(t["name"])
    names = list(dict.fromkeys(f"{label(ix.types[c['t']])}.{c['name']}" for c in callees if c["t"] in ix.types))
    if names:
        bits.append("calls " + ", ".join(names[:3]))
    text = "; ".join(bits)
    return text[:1].upper() + text[1:] if text else ""


def _terms(ix: _Index, old: list[dict]) -> list[dict]:
    files = {f["path"] for f in ix.model["files"]}
    kept = [t for t in old if not t.get("file") or t["file"] in files]
    if kept:
        return kept[:18]
    out = []
    for t in ix.types.values():
        if t.get("synthetic") or not t.get("doc") or ix.modules.get(t["module"], {}).get("test"):
            continue
        out.append({"term": _simple(t["name"]), "meaning": t["doc"].split(". ")[0][:220], "file": t["file"]})
    return out[:15]


def _patterns(ix: _Index) -> list[str]:
    by: dict[str, list[str]] = defaultdict(list)
    for t in ix.types.values():
        for s in t.get("stereo") or []:
            by[s].append(_simple(t["name"]) if not t.get("synthetic") else t["name"])
    text = {"saga": "Saga (state machine)", "consumer": "Message consumers", "endpoints": "Minimal API / route modules",
            "db": "DbContext", "worker": "Background services", "repository": "Repository"}
    return [f"{text[k]}: {', '.join(v[:4])}" for k, v in by.items() if k in text][:8]


def _resolve(ix: _Index, ref: str) -> tuple[dict | None, dict | None]:
    if ref in ix.members:
        m = ix.members[ref]
        return ix.types.get(m["t"]), m
    if ref in ix.types:
        return ix.types[ref], None
    for t in ix.types.values():
        names = {t["name"], _simple(t["name"])}
        if ref in names:
            return t, None
        for n in names:
            if ref.startswith(n + "."):
                rest = ref[len(n) + 1:].removesuffix("()")
                ms = ix.type_members[t["id"]]
                m = next((x for x in ms if x["name"] == rest), None) or next((x for x in ms if x["name"].startswith(rest)), None)
                if m:
                    return t, m
    return None, None


def unified_diff(root: str, scope: Scope, max_chars: int = MAX_MATERIAL) -> str:
    """The scope's change as a unified diff, untracked files included as new files."""
    base = getattr(scope.base, "rev", None)
    if base is None:
        return ""
    if scope.kind == "staged":
        args = ["--cached", base]
    elif isinstance(scope.head, RefSnapshot):
        args = [base, scope.head.rev]
    else:
        args = [base]
    text = git(root, "diff", "-M", "--no-color", "-U3", *args, "--", check=False).decode("utf-8", "replace")
    if not isinstance(scope.head, RefSnapshot) and scope.kind != "staged":
        listed = set(re.findall(r"^diff --git a/(.+?) b/", text, re.M))
        for c in scope.changes:
            if c.status == "A" and c.path not in listed:
                body = scope.head.read(c.path)
                if body is None:
                    continue
                lines = body.rstrip("\n").split("\n")
                text += (f"diff --git a/{c.path} b/{c.path}\nnew file mode 100644\n--- /dev/null\n+++ b/{c.path}\n"
                         f"@@ -0,0 +1,{len(lines)} @@\n" + "".join("+" + ln + "\n" for ln in lines))
    if len(text) > max_chars:
        text = text[:max_chars] + "\n… (diff cut)\n"
    return text.replace("\r\n", "\n")


def _changes(ix: _Index, model: dict, notes: dict | None, diff: str) -> dict | None:
    s = model.get("summary")
    if not s or not (s["files"] or diff):
        return None
    meta = model["meta"]
    out = {"label": meta.get("label", ""), "scope": meta.get("scope", ""), "at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
           "stats": s, "files": [{"path": f["path"], "status": f.get("status"), "adds": f.get("adds", 0), "dels": f.get("dels", 0)}
                                 for f in model["files"] if f.get("status")] + list(model.get("otherChanges") or [])}
    items = []
    from .explain import change_brief

    if notes and not (model.get("notes") or {}).get("notes"):
        model = {**model, "notes": notes}
    brief = change_brief(model)
    out["brief"] = brief
    if notes and notes.get("notes"):
        out["title"] = notes.get("title") or ""
        out["summary"] = notes.get("summary") or brief.get("outcome") or ""
        out["lang"] = notes.get("lang") or ""
        for i, n in enumerate(notes["notes"]):
            t, m = None, None
            for ref in n.get("targets") or []:
                t, m = _resolve(ix, ref)
                if t is not None:
                    break
            where = (f"{_simple(t['name']) if not t.get('synthetic') else t['name']}" + (f" › {m['name']}" if m else "")) if t else ""
            items.append({"n": i + 1, "title": n.get("title", ""), "text": n.get("text", ""), "why": n.get("why", ""),
                          "before": n.get("before", ""), "after": n.get("after", ""),
                          "kind": n.get("kind", "info"), "code": list(n.get("code") or [])[:4], "where": where,
                          "file": (m or t or {}).get("file", ""), "line": (m or t or {}).get("line", 1)})
    else:
        for t in [t for t in ix.types.values() if t.get("status")][:12]:
            ms = [m for m in ix.type_members[t["id"]] if m.get("status")]
            items.append({"n": len(items) + 1, "title": f"{_simple(t['name'])}: {t['status']}",
                          "text": ", ".join(f"{m['status']} {m['name']}" for m in ms[:5]), "why": "", "kind": "info",
                          "code": [], "where": _simple(t["name"]), "file": t["file"], "line": t["line"]})
    out["notes"] = items
    header = [f"// Change: {out.get('title') or meta.get('label', '')} in {meta.get('repo', '')} ({meta.get('label', '')})"]
    if brief.get("goal"):
        header.append("// Goal: " + brief["goal"])
    if out.get("summary"):
        header.append("// " + out["summary"])
    if not brief.get("explained"):
        header.append("// These notes only list what changed. Explain the outcome first, then the path.")
    pictures = {step.get("n"): step.get("picture") for step in brief.get("steps") or []}
    for n in items:
        line = f"// {n['n']}. {n['title']}" + (f" ({n['where']})" if n["where"] else "") + (f": {n['text']}" if n["text"] else "")
        if pictures.get(n["n"]):
            line += f" Picture: {pictures[n['n']]}."
        if n.get("before"):
            line += f" Before: {n['before']}"
        if n.get("after"):
            line += f" After: {n['after']}"
        if n["why"]:
            line += f" Why: {n['why']}"
        header.append(line)
    out["material"] = "\n".join(header) + "\n\n" + diff
    return out


def project_doc(model: dict, existing: dict | None = None, notes: dict | None = None, diff: str = "") -> dict:
    ix = _Index(model)
    old_atlas = (existing or {}).get("atlas") or {}
    areas, area_of = _areas(ix)
    for a in areas:  # keep a role an AI wrote earlier for an area with mostly the same files
        best, score = None, 0.0
        for o in old_atlas.get("areas") or []:
            inter = len(set(a["files"]) & set(o.get("files") or []))
            union = len(set(a["files"]) | set(o.get("files") or [])) or 1
            if inter / union > score:
                best, score = o, inter / union
        if best is not None and score >= 0.3 and best.get("role"):
            a["role"] = best["role"]
    old_entries = {_norm_route(e.get("name", "")): e for e in old_atlas.get("entries") or []}
    texts = model.get("text") or {}
    paths = sorted({f["path"] for f in model["files"] if f.get("status") != "D"})
    atlas = {
        "title": old_atlas.get("title") or model["meta"]["repo"],
        "summary": old_atlas.get("summary") or (
            f"{len(model['modules'])} modules, {len(ix.types)} types; "
            f"{sum(1 for m in ix.members.values() if m.get('ep'))} endpoints, {len(ix.consumers)} message types consumed."),
        "areas": areas,
        "flows": _flows(ix, area_of),
        "entries": _entries(ix, old_entries),
        "terms": _terms(ix, old_atlas.get("terms") or []),
        "patterns": (old_atlas.get("patterns") or _patterns(ix))[:10],
    }
    doc = {
        "name": (existing or {}).get("name") or model["meta"]["repo"],
        "updatedAt": time.strftime("%Y-%m-%dT%H:%M:%S.000Z", time.gmtime()),
        "fileCount": len(paths),
        "lines": sum(t.count("\n") + 1 for t in texts.values()),
        "paths": paths[:3000],
        "atlas": atlas,
        "source": "archlens",
    }
    changes = _changes(ix, model, notes, diff)
    if changes:
        doc["changes"] = changes
    return doc


def inbox_doc(doc: dict) -> dict | None:
    """The change as an item for Lector's inbox, the same shape /tolearn writes."""
    c = doc.get("changes")
    if not c:
        return None
    return {"title": "Change: " + (c.get("title") or c.get("label") or doc["name"]),
            "material": c["material"], "focus": c.get("summary") or "", "lang": c.get("lang") or "en",
            "createdAt": c["at"], "status": "new"}
