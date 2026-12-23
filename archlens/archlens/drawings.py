"""Drawings: an abstraction somebody lays over the fixed map, with every line of it checked against the code.

A drawing is free in what it shows: the states of a saga, who may do what, how one object spreads through the
application, a change told as a journey, or anything else its author thinks of. It is not free in what it claims.
Each node and each arrow says where in the code it comes from, and archlens looks there:

    line   the code says it: the quoted line is there, the names meet in that member, a call or a message joins them
    path   the two places are joined through other code, and the way is listed
    place  the place exists, what it means is the author's reading
    idea   the author marked it as an idea, not as something in the code
    none   the code does not show it

What is missing can be drawn too, and is checked the other way round: an arrow marked "missing" holds only when the code
has no such connection.

Drawings are kept in the repository's git directory, as the notes are, so they never appear as a change. They are
checked again each time they are read, so a drawing that the code has left behind shows it by itself.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import time

from .gitscope import git_text
from .look import Look, simple

KINDS = ("state", "event", "role", "object", "step", "store", "service", "screen", "gate", "gap", "outside", "idea")
FREE = ("idea", "outside", "gap")  # may stand without a place in the code
BY = ("but", "so", "because", "then")  # how one step follows from another
MAX_NODES, MAX_EDGES, MAX_STEPS, MAX_LANES = 24, 48, 10, 8

FORMAT = """{
  "title": "what the drawing shows, 2 to 6 words",
  "kick": "the whole answer in ONE sentence of at most 14 words, in real terms, for a person who reads nothing else; it stands on top in large letters",
  "pull": "the one thing here that surprises, as a question of at most 14 words that the kick leaves open; the step marked aha answers it",
  "level": "the level of abstraction in 1 to 4 words, your own choice: states of a saga, who may do what, the life of an invoice, money, trust, time",
  "question": "the question it answers, one sentence",
  "summary": "the answer in one or two plain sentences",
  "lang": "language of the texts, e.g. pl or en",
  "form": "flow | lanes",
  "lanes": [{"id": "l1", "title": "only for form lanes: a band the nodes stand in, e.g. a role, a phase, a module, a layer"}],
  "nodes": [{
    "id": "n1",
    "label": "1 to 3 words, at most 22 characters",
    "kind": "state | event | role | object | step | store | service | screen | gate | gap (it should be there and is not) | outside | idea",
    "lane": "l1",
    "note": "what it is or does here, at most 14 words",
    "at": ["where it lives: a type or member id, Type, Type.member or path:line; one to six places"],
    "quote": "the line of code that shows it best, copied letter for letter; may be left out",
    "cover": "true for the one or two nodes that give away the answer to \"pull\": they lie face down until the step marked aha; leave it out everywhere else"
  }],
  "edges": [{
    "from": "n1", "to": "n2",
    "label": "why or when, at most 4 words",
    "at": ["the member that makes this happen, when it is neither end"],
    "quote": "the line that shows it; may be left out",
    "missing": "true only for a connection that should be there and is not; archlens checks that the code really has none"
  }],
  "steps": [{
    "by": "but, so, because or then: how this step follows from the one before; empty in the first",
    "aha": "true in exactly one step, in the second half: its last sentence is the one in which the clues fall together",
    "h": "headline, at most 7 words: one thing doing something to another",
    "say": "2 or 3 spoken sentences for a person who has not read the code",
    "r": "what it is in the code, one precise sentence with the real names",
    "show": ["n1", "n2"],
    "quote": "the line this step is about; may be left out"
  }],
  "next": ["up to 3 short questions a person would ask next"]
}"""


def _text(value, size: int) -> str:
    text = " ".join(str(value or "").split())
    return text if len(text) <= size else text[: size - 1].rsplit(" ", 1)[0].rstrip(",;:") + "…"


def _list(value) -> list:
    return value if isinstance(value, list) else [value] if isinstance(value, (str, dict)) and value else []


def _turn(nodes: list[dict], steps: list[dict]) -> None:
    """One step is the turn of the story. What it uncovers lies face down until then, so it may not appear earlier."""
    covered = {n["id"] for n in nodes if n.get("cover")}
    turn = next((i for i, s in enumerate(steps) if s.get("aha")), None)
    if turn is None:
        turn = next((i for i, s in enumerate(steps) if covered & set(s["show"])), None)
    for i, step in enumerate(steps):
        step.pop("aha", None)
        if i == turn and i:
            step["aha"] = True
    early = {x for s in steps[:turn] for x in s["show"]} if turn else covered
    late = set(steps[turn]["show"]) if turn else set()
    hidden = 0
    for node in nodes:
        if node.pop("cover", None) and node["id"] in late and node["id"] not in early and hidden < 3:
            node["cover"] = True
            hidden += 1


def normalize(raw: dict) -> dict:
    """The known fields of a drawing, in bounds. Anything else an author sent is left out."""
    if not isinstance(raw, dict):
        raise ValueError("a drawing is a JSON object")
    lanes, seen = [], set()
    for i, lane in enumerate(_list(raw.get("lanes"))[:MAX_LANES]):
        lane = lane if isinstance(lane, dict) else {"id": str(lane), "title": str(lane)}
        lid = str(lane.get("id") or lane.get("title") or f"l{i + 1}")[:60]
        if lid not in seen:
            seen.add(lid)
            lanes.append({"id": lid, "title": _text(lane.get("title") or lid, 40), **({"kind": str(lane["kind"])} if lane.get("kind") else {})})
    nodes, ids = [], set()
    for i, node in enumerate(_list(raw.get("nodes"))):
        if not isinstance(node, dict) or len(nodes) >= MAX_NODES:
            continue
        nid = str(node.get("id") or f"n{i + 1}")[:80]
        if nid in ids:
            continue
        ids.add(nid)
        kind = str(node.get("kind") or "step").lower()
        item = {"id": nid, "label": _text(node.get("label") or nid, 34), "kind": kind if kind in KINDS else "step",
                "note": _text(node.get("note"), 160), "at": [str(a)[:300] for a in _list(node.get("at"))][:8]}
        for key, size in (("lane", 60), ("quote", 300), ("f", 24)):
            if node.get(key):
                item[key] = str(node[key]).strip()[:size]
        for key in ("start", "end", "warn", "cover"):
            if node.get(key) in (True, "true", 1):
                item[key] = True
        nodes.append(item)
    known = {lane["id"] for lane in lanes}
    for node in nodes:
        if node.get("lane") and node["lane"] not in known and len(lanes) < MAX_LANES:
            known.add(node["lane"])
            lanes.append({"id": node["lane"], "title": _text(node["lane"], 40)})
    edges = []
    for edge in _list(raw.get("edges"))[: MAX_EDGES * 2]:
        if not isinstance(edge, dict) or len(edges) >= MAX_EDGES:
            continue
        a, b = str(edge.get("from") or ""), str(edge.get("to") or "")
        if a in ids and b in ids:
            item = {"from": a, "to": b, "label": _text(edge.get("label"), 40), "at": [str(x)[:300] for x in _list(edge.get("at"))][:4]}
            if edge.get("missing") in (True, "true"):
                item["missing"] = True
            elif edge.get("quote"):
                item["quote"] = str(edge["quote"]).strip()[:300]
            edges.append(item)
    steps = []
    for step in _list(raw.get("steps"))[:MAX_STEPS]:
        if not isinstance(step, dict):
            continue
        say = step.get("say")
        say = " ".join(str(x) for x in say) if isinstance(say, list) else str(say or "")
        item = {"h": _text(step.get("h") or step.get("title"), 90), "say": _text(say, 700), "r": _text(step.get("r"), 320),
                "show": [str(x) for x in _list(step.get("show")) if str(x) in ids]}
        if step.get("quote"):
            item["quote"] = str(step["quote"]).strip()[:300]
        if steps and str(step.get("by") or "").strip().lower() in BY:
            item["by"] = str(step["by"]).strip().lower()
        if step.get("aha") in (True, "true", 1):
            item["aha"] = True
        if isinstance(step.get("v"), dict) and len(json.dumps(step["v"])) < 4000:
            item["v"] = step["v"]  # a moving picture for Lector, drawn there and never read here
        if item["h"] or item["say"]:
            steps.append(item)
    _turn(nodes, steps)
    lanes = [lane for lane in lanes if any(n.get("lane") == lane["id"] for n in nodes)] or []
    out = {"title": _text(raw.get("title") or "Drawing", 80), "level": _text(raw.get("level"), 48), "question": _text(raw.get("question"), 240),
           "summary": _text(raw.get("summary"), 420), "lang": re.sub(r"[^A-Za-z-]", "", str(raw.get("lang") or "en"))[:12] or "en",
           "form": "lanes" if lanes and raw.get("form") != "flow" else "flow", "lanes": lanes, "nodes": nodes, "edges": edges, "steps": steps,
           "next": [_text(q, 120) for q in _list(raw.get("next")) if isinstance(q, str) and q.strip()][:3]}
    for key, size in (("kick", 160), ("pull", 160)):
        if raw.get(key):
            out[key] = _text(raw[key], size)
    for key in ("id", "by", "made", "scope", "lens", "chat"):
        if raw.get(key):
            out[key] = raw[key] if key == "chat" and isinstance(raw[key], dict) else str(raw[key])[:200]
    return out


# --- checking ------------------------------------------------------------------------------------------------
def _marks(label: str) -> list[str]:
    """The words of a label that could be names in code, longest first."""
    names = re.findall(r"[A-Za-z_][\w]{2,}", label or "")
    return sorted(set(names), key=len, reverse=True)


def _seen_in(look: Look, place: dict, label: str) -> int:
    """The line of the place where the label's name is written; 0 when it is not."""
    item = look.members.get(place.get("m") or "") or look.types.get(place.get("t") or "")
    if not item:
        return 0
    joined = re.sub(r"[\W_]+", "", label or "").lower()
    host = look.types.get(place.get("t") or "") or {}
    own = {simple(item["name"]), simple(host.get("name") or ""), f"{simple(host.get('name') or '')}.{item['name']}"}
    if joined and joined in {re.sub(r"[\W_]+", "", x.lower()) for x in own}:
        return place["line"] or 1
    asked = re.search(r"(?:^|\s)…?(/\S*)$", label or "")
    if asked and any(route.endswith(asked.group(1)) for _, route in item.get("ep") or []):
        return place["line"] or 1
    for name in _marks(label):
        if len(name) < 4:
            continue
        pattern = re.compile(rf"(?<![A-Za-z]){re.escape(name)}(?![a-z])")
        for n, text in look.body(item):
            if pattern.search(text):
                return n
    return 0


def _status(look: Look, places: list[dict], n: int = 0) -> str | None:
    """How the current change touched what is shown: the exact line when no symbol says it, else the symbol."""
    if n and places and not places[0].get("m") and n != places[0].get("line") and n in look.added(places[0]["file"] or ""):
        return "added"
    marks = {p.get("status") for p in places}
    return "added" if marks == {"added"} else "removed" if marks == {"removed"} else "modified" if marks - {None} else None


def _check_node(look: Look, node: dict) -> dict:
    out = {**node, "places": [], "proof": "none", "why": ""}
    missing = []
    for ref in node["at"]:
        got = look.resolve(ref)
        out["places"] += [p for p in got if p not in out["places"]]
        if not got:
            missing.append(ref)
    n = 0
    if node.get("quote"):
        hit = look.find_quote(node["quote"], [p["file"] for p in out["places"]])
        if hit:
            n = hit["line"]
            out["proof"] = "line"
            out["places"] = [hit] + [p for p in out["places"] if (p["t"], p["m"]) != (hit["t"], hit["m"])]
        else:
            out["why"] = "the quoted line is not in the code"
    if out["proof"] != "line" and not node["at"] and node["kind"] not in FREE:
        out["places"] = look.resolve(re.sub(r"\s+", "", node["label"]))[:2]
    if out["proof"] != "line" and out["places"]:
        for p in out["places"]:
            n = _seen_in(look, p, node["label"])
            if n:
                out["proof"] = "line"
                if p["m"] or n != p["line"]:
                    p["line"] = p["end"] = n
                break
        else:
            out["proof"] = "place"
    if missing:
        out["why"] = "no such place: " + ", ".join(missing[:3])
    if not out["places"]:
        out["proof"] = "idea" if node["kind"] in FREE else "none"
        out["why"] = out["why"] or ("" if out["proof"] == "idea" else "it names no place in the code")
    out["places"] = out["places"][:8]
    out["change"] = _status(look, out["places"], n)
    return out


def _check_edge(look: Look, edge: dict, nodes: dict[str, dict]) -> dict:
    a, b = nodes[edge["from"]], nodes[edge["to"]]
    out = {**edge, "places": [], "proof": "none", "how": "", "via": [], "why": ""}
    if edge.get("missing"):
        found = next((r for p in a["places"] for q in b["places"] for r in [look.relation(p, q) or look.path(p, q, limit=3)] if r), None)
        if found:
            out.update(how=found["how"], via=found["via"], why="the code does have this connection")
        elif a["places"] and b["places"]:
            out.update(proof="line", how="absent")
        else:
            out.update(proof="idea", how="absent")
        out["names"], out["change"] = [look.label(x) for x in out["via"]], None
        return out
    near = [p["file"] for p in a["places"] + b["places"]]
    if edge.get("quote"):
        hit = look.find_quote(edge["quote"], near)
        if hit:
            out.update(proof="line", how="quote", places=[hit])
            out["change"] = "added" if hit["line"] in look.added(hit["file"]) else None
            return out
        out["why"] = "the quoted line is not in the code"
    for ref in edge["at"]:
        for p in look.resolve(ref):
            out["places"].append(p)
            ends = [_seen_in(look, p, n["label"]) or any(p["m"] and q["m"] == p["m"] for q in n["places"]) for n in (a, b)]
            if all(ends):
                out.update(proof="line", how="named")
                lines = [x for x in ends if x and x is not True]
                if lines:
                    p["line"] = p["end"] = max(lines)
            elif out["proof"] == "none":
                out.update(proof="place", how="named")
    if out["proof"] != "line":
        back = None
        for p in a["places"]:
            for q in b["places"]:
                hit = look.relation(p, q)
                if hit:
                    out.update(proof="line", how=hit["how"], via=hit["via"], why="")
                    break
                back = back or look.relation(q, p)
            if out["proof"] == "line":
                break
        if out["proof"] not in ("line", "place"):
            way = next((w for p in a["places"] for q in b["places"] if (w := look.path(p, q))), None)
            if way:
                out.update(proof="path", how="path", via=way["via"], why="")
            elif back and back["how"] in ("call", "publish", "consume", "message", "uses", "implements", "inherits", "part"):
                out.update(proof="place", how=back["how"], via=back["via"], back=True, why="")
    if out["proof"] == "none" and "idea" in (a["proof"], b["proof"]):
        out.update(proof="idea", why="")
    elif out["proof"] == "none":
        out["why"] = out["why"] or "the code shows no call, message or use between these two"
    if out["proof"] in ("line", "path") and not out["places"] and out["via"]:
        first = look.members.get(out["via"][0])
        if first:
            out["places"] = [look.place(first)]
    fresh = bool(out["places"]) and out["how"] == "named" and out["places"][0]["line"] in look.added(out["places"][0]["file"] or "")
    out["change"] = "added" if fresh or _status(look, out["places"]) == "added" or "added" in (a.get("change"), b.get("change")) and out["proof"] in ("line", "path") else None
    out["names"] = [look.label(x) for x in out["via"]]
    return out


def check(look: Look, raw: dict) -> dict:
    """The drawing with a proof, places and the current change on every node and arrow, and a count of what holds."""
    d = normalize(raw)
    d["nodes"] = [_check_node(look, n) for n in d["nodes"]]
    by_id = {n["id"]: n for n in d["nodes"]}
    d["edges"] = [_check_edge(look, e, by_id) for e in d["edges"]]
    for step in d["steps"]:
        if step.get("quote"):
            hit = look.find_quote(step["quote"], [p["file"] for x in step["show"] for p in by_id[x]["places"]])
            step["place"] = hit
            if not hit:
                step["why"] = "the quoted line is not in the code"
    marks = [x["proof"] for x in d["nodes"] + d["edges"]]
    d["count"] = {"all": len(marks), **{k: marks.count(k) for k in ("line", "path", "place", "idea", "none")}}
    return d


def report(d: dict) -> str:
    """What the check found, for the agent that drew it."""
    c = d["count"]
    out = [f"Drawn on the map: \"{d['title']}\", id {d.get('id', '?')}. {len(d['nodes'])} places, {len(d['edges'])} arrows, {len(d['steps'])} steps.",
           f"The code confirms {c['line'] + c['path']} of {c['all']}; {c['place']} more point at a real place whose meaning is your reading; "
           f"{c['idea']} are marked as ideas; {c['none']} are not confirmed."]
    label = {n["id"]: n["label"] for n in d["nodes"]}
    for n in d["nodes"]:
        if n["proof"] == "none" or n["why"]:
            out.append(f"- node {n['id']} \"{n['label']}\": {n['why']}")
    for e in d["edges"]:
        if e["proof"] == "none" or e.get("back"):
            why = f"the code goes the other way ({e['how']})" if e.get("back") else e["why"]
            out.append(f"- arrow {e['from']} -> {e['to']} (\"{label[e['from']]}\" to \"{label[e['to']]}\"): {why}")
    for i, s in enumerate(d["steps"]):
        if s.get("why"):
            out.append(f"- step {i + 1} \"{s['h']}\": {s['why']}")
    if len(out) > 2:
        out.append(f"People see these marked as not confirmed. Point them at the right place with \"at\" or \"quote\", turn the arrow round, "
                   f"drop them, or give them kind \"idea\"; then draw again with \"id\": \"{d.get('id', '')}\" to replace this drawing.")
    return "\n".join(out)


# --- keeping -------------------------------------------------------------------------------------------------
def folder(root: str) -> str:
    git_dir = git_text(root, "rev-parse", "--absolute-git-dir", check=False)
    if git_dir:
        return os.path.join(git_dir, "archlens", "drawings")
    key = hashlib.sha1(os.path.abspath(root).encode("utf-8")).hexdigest()[:12]
    return os.path.join(os.path.expanduser("~"), ".archlens", "drawings", key)


def _path(root: str, did: str) -> str:
    return os.path.join(folder(root), re.sub(r"[^A-Za-z0-9_-]", "", did)[:60] + ".json")


def save(root: str, raw: dict, by: str = "agent") -> dict:
    d = normalize(raw)
    if not d["nodes"]:
        raise ValueError("a drawing needs at least one node")
    d["id"] = re.sub(r"[^A-Za-z0-9_-]", "", str(d.get("id") or ""))[:60] or "d" + hashlib.sha1(
        (d["title"] + str(time.time_ns())).encode("utf-8")).hexdigest()[:9]
    d["by"] = d.get("by") or by
    d["made"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    path = _path(root, d["id"])
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(d, fh, ensure_ascii=False, indent=1)
    os.replace(tmp, path)
    return d


def load(root: str) -> list[dict]:
    """The kept drawings, newest first."""
    out, where = [], folder(root)
    for name in os.listdir(where) if os.path.isdir(where) else []:
        if name.endswith(".json"):
            try:
                with open(os.path.join(where, name), encoding="utf-8") as fh:
                    out.append(normalize(json.load(fh)))
            except (OSError, ValueError):
                continue
    return sorted(out, key=lambda d: d.get("made") or "", reverse=True)


def remove(root: str, did: str) -> bool:
    path = _path(root, did)
    if os.path.isfile(path):
        os.remove(path)
        return True
    return False


def stamp(root: str) -> str:
    where, h = folder(root), hashlib.sha1()
    for name in sorted(os.listdir(where)) if os.path.isdir(where) else []:
        if name.endswith(".json"):
            try:
                h.update(f"{name}:{os.stat(os.path.join(where, name)).st_mtime_ns}".encode())
            except OSError:
                pass
    return h.hexdigest()[:10]
