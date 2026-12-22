"""Lenses: ready ways to look at a repository, computed from the code alone.

A lens is a drawing (drawings.py) made without a model: the states an object or a saga goes through, the messages and
who hears them, who may call what, how one domain object spreads through the application, and what the current change
does. An agent starts from them, or from nothing, and draws its own.

With a base model beside the head model the same lens is read twice, and what differs is the change itself.
"""
from __future__ import annotations

import re
from collections import defaultdict

from .drawings import MAX_NODES, check
from .look import Look, simple, words

SET_NAME = re.compile(r"(Status|State|Stage|Phase)$")
NOBODY, SIGNED = "?", "*"
TEXT = {
    "en": {
        "states": "States", "events": "Events", "roles": "Who may do what", "object": "Object", "change": "This change",
        "q.states": "Which states does {0} go through, and what moves it on?", "q.events": "Who announces what, and who reacts?",
        "q.roles": "What can each kind of user do, and where does the code check it?",
        "q.object": "Where does {0} spread through the application?", "q.change": "What does this change do to the rest?",
        "any": "any state", "any.note": "some of these ways do not check the state they leave", "except": "{0}, not from {1}", "start": "Start", "end": "End",
        "from": "Who announces", "event": "Message", "to": "Who reacts", "deaf": "nobody in this repository listens to it",
        "mute": "nobody in this repository sends it", "nobody": "No check found", "nobody.note": "no authorization was found on the way in",
        "anyone": "Anyone", "signed": "Any signed-in user", "core": "The object itself", "in": "Ways in", "rules": "Logic", "store": "Storage",
        "messages": "Messages", "screen": "Screens", "around": "Other code", "touch": "{0} places", "same": "stays in this state on {0}",
        "s.states": "{0} has {1} states and {2} ways between them.", "s.events": "{0} messages. {1} of them have no listener here.",
        "s.roles": "{0} ways in, {1} kinds of users. {2} without a check.", "s.object": "{0} reaches {1} types in {2} modules.",
        "s.change": "{0} changed places and what they touch.", "left": "{0} more are not drawn.", "calls": "calls it", "moves": "moves on",
        "whole": "The whole picture", "leaves": "From {0}", "hear": "{0}", "can": "{0} can", "level.states": "states", "level.events": "messages",
        "level.roles": "roles", "level.object": "one object", "level.change": "the change"},
    "pl": {
        "states": "Stany", "events": "Zdarzenia", "roles": "Kto co może", "object": "Obiekt", "change": "Ta zmiana",
        "q.states": "Przez jakie stany przechodzi {0} i co je zmienia?", "q.events": "Kto co ogłasza i kto na to reaguje?",
        "q.roles": "Co może każdy rodzaj użytkownika i gdzie kod to sprawdza?",
        "q.object": "Gdzie {0} rozlewa się po aplikacji?", "q.change": "Co ta zmiana robi z resztą?",
        "any": "dowolny stan", "any.note": "część tych przejść nie sprawdza, z jakiego stanu wychodzi", "except": "{0}, nie z {1}", "start": "Początek", "end": "Koniec",
        "from": "Kto ogłasza", "event": "Wiadomość", "to": "Kto reaguje", "deaf": "nikt w tym repozytorium jej nie słucha",
        "mute": "nikt w tym repozytorium jej nie wysyła", "nobody": "Nie widać sprawdzenia", "nobody.note": "na wejściu nie znaleziono kontroli uprawnień",
        "anyone": "Każdy", "signed": "Każdy zalogowany", "core": "Sam obiekt", "in": "Wejścia", "rules": "Logika", "store": "Zapis",
        "messages": "Wiadomości", "screen": "Ekrany", "around": "Inny kod", "touch": "miejsc: {0}", "same": "zostaje w tym stanie po {0}",
        "s.states": "{0}: stanów {1}, przejść {2}.", "s.events": "Wiadomości: {0}. Bez słuchacza w tym repozytorium: {1}.",
        "s.roles": "Wejść: {0}, rodzajów użytkowników: {1}. Bez sprawdzenia: {2}.", "s.object": "{0}: typów po drodze {1}, modułów {2}.",
        "s.change": "Zmienione miejsca ({0}) i to, czego dotykają.", "left": "Nie narysowano jeszcze: {0}.", "calls": "woła", "moves": "zmienia stan",
        "whole": "Cały obraz", "leaves": "Ze stanu {0}", "hear": "{0}", "can": "{0} może", "level.states": "stany", "level.events": "wiadomości",
        "level.roles": "role", "level.object": "jeden obiekt", "level.change": "zmiana"},
}


def say(lang: str, key: str, *args) -> str:
    text = TEXT["pl" if str(lang).lower().startswith("pl") else "en"][key]
    return text.format(*args) if args else text


def _is_test(look: Look, t: dict) -> bool:
    return "test" in (t.get("stereo") or []) or bool((look.modules.get(t.get("module") or "") or {}).get("test"))


def _live(look: Look) -> list[dict]:
    return [t for t in look.types.values() if t.get("status") != "removed" and not _is_test(look, t)]


# --- states --------------------------------------------------------------------------------------------------
def _close(text: str, start: int) -> int:
    """The index just after the parenthesis that closes the one at start."""
    depth, i, quote = 0, start, ""
    while i < len(text):
        c = text[i]
        if quote:
            if c == "\\":
                i += 1
            elif c == quote:
                quote = ""
        elif c in "\"'":
            quote = c
        elif c == "(":
            depth += 1
        elif c == ")":
            depth -= 1
            if not depth:
                return i + 1
        i += 1
    return len(text)


def _joined(look: Look, item: dict) -> tuple[str, list[int]]:
    """The code of an item as one text, with the line number of each character's row."""
    rows = look.body(item)
    text, starts = "", []
    for n, row in rows:
        starts.append((len(text), n))
        text += row + "\n"
    return text, starts


def _line_at(starts: list, pos: int) -> int:
    n = starts[0][1] if starts else 0
    for at, line in starts:
        if at > pos:
            break
        n = line
    return n


def _saga(look: Look, t: dict) -> dict | None:
    """States and transitions of a state machine written as Initially / During / When / TransitionTo."""
    own = look.of.get(t["id"]) or []
    states = [m for m in own if (m.get("vtype") or "") == "State" and m.get("status") != "removed"]
    if not states:
        return None
    names = {m["name"]: m for m in states}
    message = {m["name"]: re.sub(r"^Event<\s*(.+?)\s*>$", r"\1", m.get("vtype") or "") for m in own if (m.get("vtype") or "").startswith("Event")}
    moves, stays = [], defaultdict(list)
    used = {"Initial": False, "Final": False}
    for host in [m for m in own if m["kind"] in ("ctor", "method")]:
        text, starts = _joined(look, host)
        for block in re.finditer(r"\b(Initially|DuringAny|During|WhenEnter)\s*\(", text):
            end = _close(text, block.end() - 1)
            body = text[block.end(): end - 1]
            head = body.split("When(")[0].split("Ignore(")[0]
            sources = ["Initial"] if block.group(1) == "Initially" else [SIGNED] if block.group(1) == "DuringAny" else [
                x for x in re.findall(r"\b[A-Za-z_]\w*\b", head) if x in names or x in used]
            whens = list(re.finditer(r"\bWhen\s*\(\s*([A-Za-z_]\w*)", body))
            for i, when in enumerate(whens):
                part = body[when.start(): whens[i + 1].start() if i + 1 < len(whens) else len(body)]
                goes = [(x.group(1), when.start() + x.start()) for x in re.finditer(r"\bTransitionTo\s*\(\s*(?:\w+\.)*([A-Za-z_]\w*)", part)]
                goes += [("Final", when.start() + x.start()) for x in re.finditer(r"\b(?:Finalize|SetCompleted\w*)\s*\(", part)]
                event = when.group(1)
                for s in sources:
                    for target, at in goes:
                        if target in names or target in used:
                            moves.append({"from": s, "to": target, "by": message.get(event) or event, "m": host["id"],
                                          "line": _line_at(starts, block.end() + at)})
                    if not goes:
                        stays[s].append(message.get(event) or event)
    return {"id": f"states:{t['id']}", "name": simple(t["name"]), "home": t, "states": names, "first": ["Initial"], "last": ["Final"],
            "moves": moves, "stays": stays, "order": ["Initial", *names, "Final"]}


def _edge_of_life(look: Look, got: dict, name: str) -> dict:
    """The line where a state machine's life begins or ends: MassTransit keeps these two states without naming them."""
    move = next((m for m in got["moves"] if m["to" if name == "Final" else "from"] == name), None)
    member = move and look.members.get(move["m"])
    word = "Finalize|SetCompleted" if name == "Final" else "Initially"
    row = next((x.strip() for n, x in look.body(member) if re.search(word, x)), "") if member else ""
    return {"quote": row} if len(row) > 5 else {}


def _from_states(rows: list[tuple[int, str]], upto: int, token: str) -> tuple[list[str], list[str]]:
    """The states a method lets through and those it turns away before it writes the new one, read from its comparisons."""
    out: list[str] = []
    refused: list[str] = []
    for n, text in rows:
        if n > upto:
            break
        for sign, value in re.findall(rf"(===?|!==?|\bis\s+not\b|\bis\b|\bcase\b)\s*(?:\w+\.)*{token}", text):
            stops = re.search(r"\b(throw|return|raise|continue)\b", " ".join(x for k, x in rows if n <= k <= n + 2))
            passes = (sign.startswith("!") or "not" in sign) == bool(stops)
            if value not in out + refused:
                (out if passes else refused).append(value)
        extra = re.search(rf"\bis\s+(?:\w+\.)*{token}((?:\s+or\s+(?:\w+\.)*{token})+)", text)
        if extra:
            more = [v for v in re.findall(token, extra.group(0)) if v not in out + refused]
            (refused if re.search(r"\b(throw|return|raise|continue)\b", " ".join(x for k, x in rows if n <= k <= n + 2)) else out).extend(more)
    return out, refused


def _enum_set(look: Look, t: dict) -> dict | None:
    """States kept as an enum: every place that writes one of them, and the state it asks for before."""
    name = simple(t["name"])
    values = {m["name"]: m for m in look.of.get(t["id"]) or [] if m["kind"] in ("enum", "field") and m.get("status") != "removed"}
    if len(values) < 2:
        return None
    token = rf"{re.escape(name)}\.([A-Za-z_]\w*)"
    write = re.compile(rf"(?:(?<![=!<>])=(?![=>])|:|\b(?:set|change|mark|move|transition|update)\w*\s*\([^()]*?)\s*(?:\w+\.)*{token}", re.I)
    moves, first = [], []
    for m in look.members.values():
        host = look.types.get(m["t"]) or {}
        if m.get("status") == "removed" or m["t"] == t["id"] or _is_test(look, host):
            continue
        rows = look.body(m)
        if not any(name + "." in x for _, x in rows):
            continue
        for n, text in rows:
            for hit in write.finditer(text):
                target = hit.group(1)
                if target not in values or re.search(r"\bcase\b|\?.*$", text[: hit.start()]):
                    continue
                if m["kind"] in ("property", "field"):
                    first.append(target)
                    continue
                passed, refused = _from_states(rows, n, token)
                for s in [s for s in passed if s in values and s != target] or [SIGNED]:
                    moves.append({"from": s, "to": target, "by": m["name"], "m": m["id"], "line": n, "not": [r for r in refused if r in values and r != target]})
    if not moves:
        return None
    return {"id": f"states:{t['id']}", "name": name, "home": t, "states": values, "first": first, "last": [], "moves": moves,
            "stays": {}, "order": list(values)}


def _string_set(look: Look, t: dict) -> dict | None:
    """States kept as words in a Status property: status = "Paid"."""
    prop = next((m for m in look.of.get(t["id"]) or [] if re.fullmatch(r"(?i)status|state|stage|phase", m["name"])
                 and re.search(r"(?i)str|\||'|\"", m.get("vtype") or "") and m.get("status") != "removed"), None)
    if not prop or "message" in (t.get("stereo") or []) or t["kind"] == "interface":
        return None
    name, own = simple(t["name"]), prop["name"]
    write = re.compile(rf"\b{own}\s*(?<![=!<>])=(?!=)\s*[\"']([A-Za-z_][\w -]*)[\"']")
    token = r"[\"']([A-Za-z_][\w -]*)[\"']"
    moves, first, values = [], [], {}
    for m in look.members.values():
        if m.get("status") == "removed" or _is_test(look, look.types.get(m["t"]) or {}):
            continue
        rows = look.body(m)
        if m["t"] != t["id"] and not any(re.search(rf"\b{re.escape(name)}\b", x) for _, x in rows):
            continue
        for n, text in rows:
            for hit in write.finditer(text):
                values.setdefault(hit.group(1), (m, n))
                if m["id"] == prop["id"]:
                    first.append(hit.group(1))
                    continue
                before = [(k, x) for k, x in rows if own in x]
                passed, refused = _from_states(before, n, token)
                sources = [s for s in passed if s != hit.group(1)]
                for s in sources:
                    values.setdefault(s, (m, n))
                for s in sources or [SIGNED]:
                    moves.append({"from": s, "to": hit.group(1), "by": m["name"], "m": m["id"], "line": n, "not": refused})
    if not moves or len(values) < 2:
        return None
    return {"id": f"states:{t['id']}", "name": name, "home": t, "states": {}, "words": values, "first": first, "last": [],
            "moves": moves, "stays": {}, "order": list(values)}


def _state_sets(look: Look) -> list[dict]:
    out = []
    for t in _live(look):
        if "saga" in (t.get("stereo") or []) or any((m.get("vtype") or "") == "State" for m in look.of.get(t["id"]) or []):
            got = _saga(look, t)
        elif SET_NAME.search(simple(t["name"])) and (t["kind"] == "enum" or any("Enum" in b[0] for b in t.get("bases") or [])):
            got = _enum_set(look, t)
        elif t["kind"] in ("class", "record", "struct", "type"):
            got = _string_set(look, t)
        else:
            got = None
        if got:
            out.append(got)
    return out


def _states(look: Look, got: dict, lang: str) -> dict:
    nodes, edges, home = [], [], got["home"]
    used = {m["from"] for m in got["moves"]} | {m["to"] for m in got["moves"]}
    for name in got["order"]:
        if name in ("Initial", "Final") and name not in got["states"]:
            if name in used:
                nodes.append({"id": name, "label": say(lang, "start" if name == "Initial" else "end"), "kind": "gate", "at": [home["id"]],
                              "start": name == "Initial", "end": name == "Final", **_edge_of_life(look, got, name)})
            continue
        m = got["states"].get(name)
        where = [m["id"]] if m else []
        node = {"id": name, "label": name, "kind": "state", "at": where, "start": name in got["first"] and "Initial" not in used}
        if not m:
            host, n = got["words"][name]
            node.update(at=[f"{host['file']}:{n}"], quote=look.line(host["file"], n))
        if got["stays"].get(name):
            node["note"] = say(lang, "same", ", ".join(dict.fromkeys(got["stays"][name])))
        nodes.append(node)
    if any(m["from"] == SIGNED for m in got["moves"]):
        nodes.append({"id": SIGNED, "label": say(lang, "any"), "kind": "idea", "at": [],
                      **({} if all(m.get("not") for m in got["moves"] if m["from"] == SIGNED) else {"note": say(lang, "any.note"), "warn": True})})
    seen = set()
    for m in got["moves"]:
        key = (m["from"], m["to"], m["by"])
        if key in seen:
            continue
        seen.add(key)
        host = look.members[m["m"]]
        turned = ", ".join(m.get("not") or []) if m["from"] == SIGNED else ""
        edges.append({"from": m["from"], "to": m["to"], "label": say(lang, "except", m["by"], turned) if turned else m["by"], "at": [f"{host['file']}:{m['line']}"], "quote": look.line(host["file"], m["line"]),
                      "line": [host["file"], m["line"]]})
    steps = [{"h": say(lang, "whole"), "say": say(lang, "s.states", got["name"], len([n for n in nodes if n["kind"] == "state"]), len(edges)), "show": []}]
    label = {n["id"]: n["label"] for n in nodes}
    for n in nodes:
        out = [e for e in edges if e["from"] == n["id"]]
        if out and len(steps) < 9:
            text = "; ".join(f"{e['label']} → {label[e['to']]}" for e in out)
            steps.append({"h": say(lang, "leaves", n["label"]) if n["id"] != SIGNED else say(lang, "any").capitalize(), "say": text + ".", "r": n.get("note") or "", "show": [n["id"], *dict.fromkeys(e["to"] for e in out)]})
    return {"title": f"{say(lang, 'states')}: {got['name']}", "question": say(lang, "q.states", got["name"]), "nodes": nodes, "edges": edges,
            "steps": steps, "summary": steps[0]["say"], "form": "flow"}


# --- events --------------------------------------------------------------------------------------------------
def _events(look: Look, lang: str, cap: int = MAX_NODES) -> dict | None:
    live = {t["id"] for t in _live(look)}
    names = [x for x in dict.fromkeys([*look.pubs, *look.cons])
             if any(look.members[m]["t"] in live for m in look.pubs.get(x) or []) or any(t in live for t in look.cons.get(x) or [])]
    if not names:
        return None

    def symbol(msg: str) -> dict | None:
        ids = [i for m in look.pubs.get(msg) or [] for x, i in look.members[m]["pub"] if x == msg and i]
        ids += [i for t in look.cons.get(msg) or [] for x, i in look.types[t]["consumes"] if x == msg and i]
        return look.types.get(ids[0]) if ids else None

    def rank(msg: str) -> tuple:
        s = symbol(msg)
        changed = bool(s and s.get("status")) or any(look.members[m].get("status") for m in look.pubs.get(msg) or [])
        return (not changed, -len(look.pubs.get(msg) or []) - len(look.cons.get(msg) or []), names.index(msg))

    nodes, edges, left, order = {}, [], 0, sorted(names, key=rank)
    for msg in order:
        senders = [m for m in dict.fromkeys(look.pubs.get(msg) or []) if look.members[m]["t"] in live]
        hearers = [t for t in dict.fromkeys(look.cons.get(msg) or []) if t in live]
        fresh = {f"t:{look.members[m]['t']}" for m in senders} | {f"t:{t}" for t in hearers} | {"e:" + msg}
        if len(set(nodes) | fresh) > cap - 4:
            left += 1
            continue
        s = symbol(msg)
        note = say(lang, "deaf") if not hearers else say(lang, "mute") if not senders else ""
        nodes["e:" + msg] = {"id": "e:" + msg, "label": simple(msg), "kind": "event", "at": [s["id"]] if s else [], "note": note, "warn": not hearers}
        if not s:
            host = look.members[senders[0]] if senders else look.types[hearers[0]]
            hit = next((n for n, x in look.body(host) if simple(msg) in x), 0)
            nodes["e:" + msg]["at"] = [f"{host['file']}:{hit}"] if hit else []
        for m in senders:
            host = look.types[look.members[m]["t"]]
            node = nodes.setdefault("t:" + host["id"], {"id": "t:" + host["id"], "label": simple(host["name"]), "kind": "service", "at": []})
            if m not in node["at"]:
                node["at"].append(m)
            line = next((n for n, x in look.body(look.members[m]) if re.search(rf"\b{re.escape(simple(msg))}\b", x)), None)
            edges.append({"from": node["id"], "to": "e:" + msg, "label": look.members[m]["name"] if look.members[m]["kind"] != "ctor" else "",
                          "at": [m], "line": [host["file"], line], **({"quote": look.line(look.members[m]["file"], line)} if line else {})})
        for t in hearers:
            host = look.types[t]
            entry = look.entry(t)
            node = nodes.setdefault("t:" + t, {"id": "t:" + t, "label": simple(host["name"]), "kind": "service", "at": []})
            for x in [entry or t]:
                if x not in node["at"]:
                    node["at"].append(x)
            edges.append({"from": "e:" + msg, "to": "t:" + t, "label": "", "at": [t]})
    seen, unique = set(), []
    for e in edges:
        if (e["from"], e["to"]) not in seen:
            seen.add((e["from"], e["to"]))
            unique.append(e)
    deaf = [n["label"] for n in nodes.values() if n["kind"] == "event" and n.get("warn")]
    first = say(lang, "s.events", len(names), len([x for x in names if not look.cons.get(x)])) + (" " + say(lang, "left", left) if left else "")
    steps = [{"h": say(lang, "whole"), "say": first, "show": []}]
    label = {n["id"]: n["label"] for n in nodes.values()}
    for msg in order:
        if "e:" + msg in nodes and len(steps) < 9:
            into = [label[e["from"]] for e in unique if e["to"] == "e:" + msg]
            out = [label[e["to"]] for e in unique if e["from"] == "e:" + msg]
            steps.append({"h": simple(msg), "say": f"{', '.join(into) or '?'} → {simple(msg)} → {', '.join(out) or '?'}.", "r": nodes["e:" + msg]["note"],
                          "show": ["e:" + msg, *[e["from"] for e in unique if e["to"] == "e:" + msg], *[e["to"] for e in unique if e["from"] == "e:" + msg]]})
    return {"title": say(lang, "events"), "question": say(lang, "q.events"), "nodes": list(nodes.values()), "edges": unique, "steps": steps,
            "summary": first, "form": "flow", "deaf": deaf}


# --- roles ---------------------------------------------------------------------------------------------------
_NAMES = r"[\"']([^\"']+)[\"']"
ROLE_RULES = [  # (pattern, how the match names the roles)
    (re.compile(r"\bRoles\s*=\s*(?:\"([^\"]+)\"|(?:nameof\()?([\w.]+))"), "list"),
    (re.compile(r"\bPolicy\s*=\s*(?:\"([^\"]+)\"|(?:nameof\()?([\w.]+))"), "list"),
    (re.compile(r"\[Authorize\s*\(\s*\"([^\"]+)\"\s*\)\]"), "list"),
    (re.compile(r"\bRequireAuthorization\s*\(\s*\"([^\"]+)\""), "list"),
    (re.compile(r"\b(?:RequireRole|IsInRole|EnsureRole|hasRole|hasAnyRole|hasAuthority|hasAnyAuthority|requireRole|checkRole|roles_required|role_required|"
                r"permission_required|has_role|RolesAllowed|Secured|Roles|HasPermission|requirePermission)\s*\(\s*([^()]*)\)"), "quoted"),
    (re.compile(r"\b(?:Require|Ensure|Is|MustBe|Assert|require_?|ensure_?|is_?|get_current_)(Admin|Owner|Manager|Superuser|Staff|Operator|admin|owner|manager|superuser|staff|operator)\w*\s*\)?"), "word"),
]
ANYONE = re.compile(r"\[AllowAnonymous\]|\.AllowAnonymous\s*\(|@PermitAll\b|@Public\s*\(|\bpermitAll\b|\[Authorize\b.*AllowAnonymous")
SIGNED_IN = re.compile(r"\[Authorize\s*[\],(]|\.RequireAuthorization\s*\(|@login_required|\brequireAuth\b|\bisAuthenticated\b|\bget_current_user\b|"
                       r"@UseGuards\s*\(|@PreAuthorize|\bLoginRequiredMixin\b|\bensureLoggedIn\b|\brequireLogin\b|\bIsAuthenticated\b")


def _access(rows: list[tuple[int, str]]) -> dict:
    """{role or * (signed in) or 'anyone': line} said by these lines."""
    out: dict[str, int] = {}
    for n, text in rows:
        for pattern, how in ROLE_RULES:
            for hit in pattern.finditer(text):
                raw = next((g for g in hit.groups() if g), "")
                names = re.findall(_NAMES, raw) if how == "quoted" else [x.rsplit(".", 1)[-1] for x in raw.split(",")]
                for name in names:
                    for one in name.split(","):
                        one = re.sub(r"^ROLE_", "", one.strip())
                        if one:
                            out.setdefault(one if how != "word" else one.capitalize(), n)
        if ANYONE.search(text):
            out.setdefault("anyone", n)
        elif SIGNED_IN.search(text) and SIGNED not in out:
            out[SIGNED] = n
    if len(out) > 1:
        out.pop(SIGNED, None)
    return out


def _guards(look: Look, m: dict) -> tuple[dict, str]:
    """Who may enter through this member: read on the member, on what registers it, then on its type."""
    t = look.types.get(m["t"]) or {}
    rows = look.lines(m["file"])
    own = look.body(m)
    n = (m.get("end") or 0) + 1  # .RequireAuthorization("Admin") after the handler
    if m["kind"] == "endpoint":
        if own:
            own = own[:-1] + [(own[-1][0], rows[own[-1][0] - 1])]
        while n <= len(rows) and re.match(r"\s*\.\w+", rows[n - 1]) and n < (m.get("end") or 0) + 8:
            own.append((n, rows[n - 1]))
            n += 1
    got = _access(own)
    if got:
        return got, m["file"]
    if m["kind"] == "endpoint" and own:
        recv = re.match(r"\s*(\w+)\s*\.", rows[(m.get("line") or 1) - 1])
        for host in look.of.get(m["t"]) or []:
            if recv and host["id"] != m["id"]:
                text, starts = _joined(look, host)
                made = re.search(rf"\b{re.escape(recv.group(1))}\s*=\s*[^;]*?Map\w*Group[^;]*;", text)
                if made:
                    got = _access([(_line_at(starts, made.start()) + i, x) for i, x in enumerate(made.group(0).split("\n"))])
                    if got:
                        return got, host["file"]
    first = min([x["line"] for x in look.of.get(t.get("id") or "") or [] if x.get("line") and x["file"] == t.get("file") and x["kind"] != "ctor"] or [t.get("end") or 0])
    if not t.get("synthetic"):
        got = _access([(k, x) for k, x in look.body(t) if k < first])
        if got:
            return got, t["file"]
    # one call further in: a helper of the same type or a filter
    for callee in look.callees.get(m["id"]) or []:
        c = look.members[callee]
        if c["t"] == m["t"] and re.search(r"(?i)auth|role|permission|admin", c["name"]):
            line = next((k for k, x in own if c["name"] in x), m.get("line") or 1)
            return {**(_access([(line, c["name"] + "()")]) or {SIGNED: line})}, m["file"]
    return {}, m["file"]


def _same(rows: list[list[str]]) -> list[tuple]:
    out = []
    for column in zip(*rows):
        if len(set(column)) > 1 or "{" in column[0]:
            break
        out.append(column)
    return out if all(len(r) > len(out) for r in rows) or len(out) < 2 else out[:-1] if any(len(r) == len(out) for r in rows) and len(out) > 2 else out


def _roles(look: Look, lang: str, cap: int = MAX_NODES) -> dict | None:
    ways = [m for t in _live(look) for m in look.of.get(t["id"]) or [] if m.get("ep") and m.get("status") != "removed" and t.get("lang") != "tsx"]
    if not ways:
        return None
    by_role: dict[str, list[tuple[dict, int, str]]] = defaultdict(list)
    for m in ways:
        got, file = _guards(look, m)
        for role, n in (got or {NOBODY: m.get("line") or 1}).items():
            by_role[role].append((m, n, file))
    if set(by_role) == {NOBODY}:
        return None
    order = sorted([r for r in by_role if r not in (NOBODY, SIGNED, "anyone")], key=lambda r: -len(by_role[r]))
    order += [r for r in (SIGNED, "anyone", NOBODY) if r in by_role]
    title = {NOBODY: say(lang, "nobody"), SIGNED: say(lang, "signed"), "anyone": say(lang, "anyone")}
    lanes, nodes, edges, steps, left = [], {}, [], [], 0
    routes = [m["ep"][0][1] for m in ways]
    common = "/".join(a[0] for a in _same([r.split("/") for r in routes])) if len(routes) > 1 else ""
    kinds = order[:7] if cap <= MAX_NODES else order
    room = max(2, (cap - len(kinds)) // max(1, len(kinds)))
    for role in kinds:
        rid = "r:" + role
        lanes.append({"id": rid, "title": title.get(role, role), "kind": "warn" if role == NOBODY else ""})
        ways_in = sorted(by_role[role], key=lambda x: (not x[0].get("status"), x[0]["name"]))
        shown = ways_in[:room]
        left += len(ways_in) - len(shown)
        m, n, file = shown[0]
        if role == NOBODY:
            nodes[rid] = {"id": rid, "label": title[NOBODY], "kind": "idea", "lane": rid, "note": say(lang, "nobody.note"), "at": [], "warn": True}
        else:
            nodes[rid] = {"id": rid, "label": title.get(role, role), "kind": "role", "lane": rid, "at": [f"{f}:{k}" for _, k, f in shown[:6]],
                          "quote": look.line(file, n), "f": "person"}
        for m, n, file in shown:
            verb, route = m["ep"][0]
            nid = f"{rid}>{m['id']}"
            nodes[nid] = {"id": nid, "label": f"{verb} {route[len(common):] or '/'}", "kind": "gate", "lane": rid,
                          "at": [m["id"]], "note": f"{look.label(m['id'])}, {route}"}
            edges.append({"from": rid, "to": nid, "label": "", "at": [f"{file}:{n}"], "line": [file, n],
                          **({} if role == NOBODY else {"quote": look.line(file, n)})})
        steps.append({"h": title.get(role, role) if role == NOBODY else say(lang, "can", title.get(role, role)),
                      "say": ", ".join(f"{m['ep'][0][0]} {m['ep'][0][1]}" for m, _, _ in shown) + ".", "r": nodes[rid].get("note") or "",
                      "show": [rid, *[f"{rid}>{m['id']}" for m, _, _ in shown]]})
    first = say(lang, "s.roles", len(ways), len([r for r in order if r != NOBODY]), len(by_role.get(NOBODY) or [])) + (" " + say(lang, "left", left) if left else "")
    return {"title": say(lang, "roles"), "question": say(lang, "q.roles"), "nodes": list(nodes.values()), "edges": edges, "lanes": lanes, "form": "lanes",
            "steps": [{"h": say(lang, "whole"), "say": first, "show": []}, *steps][:10], "summary": first}


# --- one domain object ---------------------------------------------------------------------------------------
FRONT = {"typescript", "tsx", "javascript", "jsx"}
NOT_OBJECT = {"service", "repository", "db", "worker", "controller", "endpoints", "consumer", "config", "exception", "extensions", "middleware",
              "message", "entry", "ui", "saga", "test"}
NOISE = re.compile(r"(Dto|Request|Response|Command|Query|Options|Status|State|Type|Kind|Event|Exception|Handler|Validator|Mapper|Factory|Props|Model|View|Result|Context|Base|Info|Data|Args)$")


def _carries(name: str, stem: list[str]) -> bool:
    got = words(name)
    return any(got[i: i + len(stem)] == stem for i in range(len(got) - len(stem) + 1))


def _reach(look: Look, t: dict) -> dict[str, list[str]]:
    """type id -> members of it that name the object, its parts or what is called after it."""
    stem, name = words(simple(t["name"])), simple(t["name"])
    out: dict[str, list[str]] = {}
    word = re.compile(rf"\b{re.escape(name)}\b")
    for other in _live(look):
        if other["id"] == t["id"]:
            continue
        hits = [m["id"] for m in look.of.get(other["id"]) or [] if m.get("status") != "removed" and m["kind"] != "enum" and (
            _carries(m["name"], stem) and len(stem) > 0 or any(word.search(x) for _, x in look.body(m)))]
        if hits or _carries(simple(other["name"]), stem) or (other["id"], t["id"]) in look.edges:
            out[other["id"]] = hits
    return out


def _objects(look: Look) -> list[tuple[int, dict]]:
    """Domain objects of the repository, the most widespread first."""
    live = _live(look)
    names = [words(simple(t["name"])) for t in live]
    stored = {re.sub(r"^.*<\s*(\w+)\s*>.*$", r"\1", m["vtype"]) for m in look.members.values() if re.search(r"\b(DbSet|Repository|Collection)<", m.get("vtype") or "")}
    out = []
    for t in live:
        name = simple(t["name"])
        if name.startswith("_") or t["kind"] not in ("class", "record", "struct", "type", "interface") or t.get("synthetic") or t.get("outer") or NOT_OBJECT & set(t.get("stereo") or []) \
                or NOISE.search(name) or re.match(r"^I[A-Z]", name) and t["kind"] == "interface" or "static" in (t.get("mods") or []):
            continue
        stem = words(name)
        named = sum(1 for w in names if any(w[i: i + len(stem)] == stem for i in range(len(w) - len(stem) + 1))) - 1
        users = {s for (s, target) in look.edges if target == t["id"] and s in look.types and not _is_test(look, look.types[s])}
        modules = {look.types[s]["module"] for s in users}
        score = named * 2 + len(users) + 3 * len(modules) + (8 if name in stored else 0) + (3 if re.search(r"(?i)\b(domain|model|models|entities|entity|core)\b", (t.get("ns") or "") + " " + t["file"].replace("/", " ")) else 0)
        if (named >= 1 and users) or name in stored or len(modules) >= 2:
            out.append((score, t))
    out.sort(key=lambda x: (-x[0], x[1]["name"]))
    seen, best = set(), []
    for score, t in out:  # the same name in the backend and on the screen is one object
        if simple(t["name"]).lower() not in seen:
            seen.add(simple(t["name"]).lower())
            best.append((score, t))
    return best


def _object(look: Look, t: dict, lang: str, cap: int = MAX_NODES) -> dict:
    name, reach = simple(t["name"]), _reach(look, t)
    lanes = [(k, say(lang, k)) for k in ("screen", "in", "rules", "core", "store", "messages", "around")]
    stem = words(name)

    def lane_of(o: dict) -> str:
        s = set(o.get("stereo") or [])
        if o.get("lang") in FRONT and t.get("lang") not in FRONT:
            return "screen"
        if o["kind"] == "module" and o.get("lang") in ("tsx", "javascript", "typescript", "jsx") or "ui" in s:
            return "screen"
        if s & {"endpoints", "controller"}:
            return "in"
        if "message" in s:
            return "messages"
        if s & {"repository", "db"} or re.search(r"(?i)repositor|store|dao|mapping|configuration", simple(o["name"])):
            return "store"
        if s & {"service", "consumer", "saga", "worker"} or re.search(r"(Service|Handler|Validator|Calculator|Policy|Processor|Factory)$", simple(o["name"])):
            return "rules"
        if o["kind"] == "interface" and any("implements" in e["k"] and lane_of(look.types[a]) == "store" for (a, b), e in look.edges.items() if b == o["id"] and a in look.types and a != o["id"]):
            return "store"
        return "core" if _carries(simple(o["name"]), stem) else "around"

    order = sorted(reach, key=lambda i: (not look.types[i].get("status"), not _carries(simple(look.types[i]["name"]), stem), -len(reach[i])))
    by_lane: dict[str, list[str]] = defaultdict(list)
    for i in order:
        by_lane[lane_of(look.types[i])].append(i)
    shown, room = [t["id"]], cap - 2
    for depth in range(8 if cap <= MAX_NODES else cap):  # a few from each band before many from one
        for key, _ in lanes:
            if depth < len(by_lane[key]) and len(shown) < room:
                shown.append(by_lane[key][depth])
    nodes = []
    for i in shown:
        o = look.types[i]
        kind = {"screen": "screen", "in": "gate", "rules": "service", "core": "object", "store": "store", "messages": "event", "around": "step"}["core" if i == t["id"] else lane_of(o)]
        at = [i] if i == t["id"] else [i, *reach[i][:6]]
        label = simple(o["name"]) if not o.get("synthetic") else o["file"].rsplit("/", 1)[-1]
        nodes.append({"id": i, "label": label, "kind": kind, "lane": "core" if i == t["id"] else lane_of(o), "at": at, "start": i == t["id"],
                      "note": "" if i == t["id"] else say(lang, "touch", len(reach[i])) if reach[i] else ""})
    edges, http = [], {}
    for mid, targets in look.http.items():
        for target, n, route in targets:
            http.setdefault((look.members[mid]["t"], look.members[target]["t"]), (mid, n, route))
    ids = set(shown)
    for (a, b), (mid, n, route) in http.items():
        if a in ids and b in ids:
            edges.append({"from": a, "to": b, "label": route.split(" ")[0], "at": [mid], "quote": look.line(look.members[mid]["file"], n), "line": [look.members[mid]["file"], n]})
    for (a, b), e in look.edges.items():
        if a in ids and b in ids and a != b and not (a, b) in http and (t["id"] in (a, b) or e["k"] - {"uses"}):
            weight = 4 if "message" in e["k"] else 3 if "calls" in e["k"] else 2 if e["k"] & {"implements", "inherits"} else 1
            edges.append({"from": a, "to": b, "label": ", ".join(sorted(e["labels"]))[:38], "at": [], "w": weight + (2 if t["id"] in (a, b) else 0)})
    edges.sort(key=lambda e: -e.pop("w", 6))
    modules = {look.types[i]["module"] for i in reach} | {t["module"]}
    left = len(reach) + 1 - len(shown)
    first = say(lang, "s.object", name, len(reach), len(modules)) + (" " + say(lang, "left", left) if left > 0 else "")
    label = {n["id"]: n["label"] for n in nodes}
    steps = [{"h": say(lang, "whole"), "say": first, "show": []}, {"h": say(lang, "core"), "say": ", ".join(label[n["id"]] for n in nodes if n["lane"] == "core") + ".",
                                                                    "show": [n["id"] for n in nodes if n["lane"] == "core"]}]
    for key, title in lanes:
        here = [n["id"] for n in nodes if n["lane"] == key]
        if here and key != "core":
            steps.append({"h": title, "say": ", ".join(label[i] for i in here) + ".", "show": [*here, t["id"]]})
    return {"title": f"{say(lang, 'object')}: {name}", "question": say(lang, "q.object", name), "nodes": nodes, "edges": edges[:36] if cap <= MAX_NODES else edges, "steps": steps,
            "lanes": [{"id": k, "title": v} for k, v in lanes if any(n["lane"] == k for n in nodes)], "form": "lanes", "summary": first}


# --- the change ----------------------------------------------------------------------------------------------
def _change_types(look: Look, lang: str, rows: list[dict], whole: list[dict], tests: set[str]) -> dict:
    """A big change, one node for each changed type: those that carry most of it and are most tied together come first."""
    mine: dict[str, list[dict]] = defaultdict(list)
    for m in rows:
        mine[m["t"]].append(m)
    for t in whole:
        if t["id"] not in tests:
            mine.setdefault(t["id"], [])
    ties = defaultdict(int)
    for (a, b), e in look.edges.items():
        if a in mine and b in mine:
            ties[a] += 1
            ties[b] += 1
    order = sorted(mine, key=lambda i: (-(len(mine[i]) + 3 * ties[i] + 6 * any(m.get("ep") for m in mine[i])), i))
    nodes, edges = [], []
    for i in order[:18]:
        t = look.types.get(i) or {}
        s = set(t.get("stereo") or [])
        kind = "event" if "message" in s else "gate" if s & {"endpoints", "controller"} else "store" if s & {"db", "repository"} else "screen" if "ui" in s else \
            "service" if s & {"service", "consumer", "saga", "worker"} else "object"
        nodes.append({"id": i, "label": simple(t["name"]) if not t.get("synthetic") else t["file"].rsplit("/", 1)[-1], "kind": kind,
                      "at": [i, *[m["id"] for m in mine[i][:6]]], "note": say(lang, "touch", len(mine[i])) if mine[i] else ""})
    ids = {n["id"] for n in nodes}
    for (a, b), e in look.edges.items():
        if a in ids and b in ids:
            edges.append({"from": a, "to": b, "label": ", ".join(sorted(e["labels"]))[:38], "at": [], "w": len(e["k"]) + 3 * ("message" in e["k"])})
    edges.sort(key=lambda e: -e.pop("w"))
    left = len(order) - len(nodes)
    first = say(lang, "s.change", len(rows)) + (" " + say(lang, "left", left) if left > 0 else "")
    steps = [{"h": say(lang, "whole"), "say": first, "show": []}]
    label = {n["id"]: n["label"] for n in nodes}
    for n in nodes[:8]:
        names = [m["name"] for m in mine[n["id"]]]
        steps.append({"h": n["label"], "say": ", ".join(names[:6]) + (" …" if len(names) > 6 else ".") if names else n["label"] + ".",
                      "show": [n["id"], *[e["to"] for e in edges if e["from"] == n["id"]]]})
    return {"title": say(lang, "change"), "question": say(lang, "q.change"), "nodes": nodes, "edges": edges[:30], "steps": steps, "summary": first, "form": "flow", "labels": label}


def _change(look: Look, lang: str) -> dict | None:
    changed = [m for m in look.members.values() if m.get("status") and m["kind"] not in ("ctor",)]
    whole = [t for t in look.types.values() if t.get("status") and not any(m["t"] == t["id"] for m in changed)]
    if not changed and not whole:
        return None
    tests = {t["id"] for t in look.types.values() if _is_test(look, t)}
    order = {"endpoint": 0, "component": 1, "method": 2, "function": 2, "main": 2, "enum": 3, "property": 5, "field": 5}
    linked = lambda m: bool(m.get("ep") or m.get("pub") or look.callers.get(m["id"]) or look.callees.get(m["id"]))
    rows = sorted([m for m in changed if m["t"] not in tests], key=lambda m: (not m.get("ep"), not linked(m), order.get(m["kind"], 4), m["file"], m.get("line") or 0))
    if len(rows) > 18:
        return _change_types(look, lang, rows, whole, tests)
    # a new type stands for its fields
    fresh = {t["id"] for t in look.types.values() if t.get("status") in ("added", "removed")}
    nodes, edges, room = {}, [], 16
    for m in rows:
        t = look.types.get(m["t"]) or {}
        small = m["kind"] in ("property", "field") and t.get("id") in fresh
        nid = t["id"] if small else m["id"]
        if nid in nodes or len(nodes) >= room:
            continue
        kind = "gate" if m.get("ep") else "event" if "message" in (t.get("stereo") or []) else "screen" if m["kind"] == "component" else "state" if m["kind"] == "enum" else \
            "store" if set(t.get("stereo") or []) & {"db", "repository"} else "object" if small or m["kind"] in ("property", "field") else "step"
        label = f"{m['ep'][0][0]} {m['ep'][0][1]}" if m.get("ep") else simple(t["name"]) if small else look.label(m["id"])
        nodes[nid] = {"id": nid, "label": label if len(label) <= 34 else label.rsplit(".", 1)[-1], "kind": kind, "at": [nid]}
    for t in whole:
        if t["id"] not in tests and t["id"] not in nodes and len(nodes) < room:
            nodes[t["id"]] = {"id": t["id"], "label": simple(t["name"]), "kind": "event" if "message" in (t.get("stereo") or []) else "object", "at": [t["id"]]}

    def add(a: str, b: str, label: str = "", at: list | None = None) -> None:
        if a != b and a in nodes and b in nodes and not any(e["from"] == a and e["to"] == b for e in edges):
            edges.append({"from": a, "to": b, "label": label, "at": at or []})

    def around(nid: str) -> bool:
        if nid in nodes:
            return True
        if len(nodes) >= MAX_NODES - 2:
            return False
        item = look.members.get(nid) or look.types.get(nid)
        t = look.types.get(item.get("t") or "") or item
        if t["id"] in tests:
            return False
        nodes[nid] = {"id": nid, "label": simple(t["name"]) if item is t else look.label(nid)[-34:], "kind": "service" if item is t else "step", "at": [nid], "note": say(lang, "around")}
        return True

    for m in rows:
        for c in look.callees.get(m["id"]) or []:
            if m["id"] in nodes and (c in nodes or look.members[c].get("status")):
                add(m["id"], c)
        for msg, tid in m.get("pub") or []:
            if m["id"] in nodes and tid and (tid in nodes or around(tid)):
                nodes[tid].update(kind="event")
                nodes[tid].pop("note", None)
                add(m["id"], tid)
                heard = look.cons.get(msg) or []
                if not heard:
                    nodes[tid].update(warn=True, note=say(lang, "deaf"))
                for t in heard[:3]:
                    if around(t):
                        add(tid, t)
        for c in list(dict.fromkeys(look.callers.get(m["id"]) or []))[:2]:
            if m["id"] in nodes and around(c):
                add(c, m["id"])
        for mid, targets in look.http.items():
            for target, n, route in targets:
                if target == m["id"] and m["id"] in nodes and around(mid):
                    add(mid, m["id"], route.split(" ")[0])
        t = look.types.get(m["t"]) or {}
        for other in rows:  # a method that writes a new state, a field that a changed method reads
            if other["id"] in nodes and m["id"] in nodes and other["kind"] == "enum" and m["kind"] in ("method", "function"):
                name = simple((look.types.get(other["t"]) or {}).get("name") or "")
                if any(f"{name}.{other['name']}" in x for _, x in look.body(m)):
                    add(m["id"], other["id"])
    count = len([n for n in nodes.values() if n.get("note") != say(lang, "around")])
    left = max(0, len([m for m in rows if m["id"] not in nodes and m["t"] not in nodes]))
    first = say(lang, "s.change", count) + (" " + say(lang, "left", left) if left else "")
    steps = [{"h": say(lang, "whole"), "say": first, "show": []}]
    label, into = {n["id"]: n["label"] for n in nodes.values()}, {e["to"] for e in edges}
    walk, seen = [n for n in nodes if n not in into] + list(nodes), set()

    def go(nid: str) -> None:
        if nid in seen or len(steps) >= 9:
            return
        seen.add(nid)
        out = [e["to"] for e in edges if e["from"] == nid]
        if out:
            steps.append({"h": label[nid], "say": f"{label[nid]} → {', '.join(label[x] for x in out)}.", "r": nodes[nid].get("note") or "", "show": [nid, *out]})
        for x in out:
            go(x)

    for nid in walk:
        go(nid)
    return {"title": say(lang, "change"), "question": say(lang, "q.change"), "nodes": list(nodes.values()), "edges": edges, "steps": steps, "summary": first, "form": "flow"}


# --- what there is to look at ----------------------------------------------------------------------------------
def catalog(look: Look, lang: str = "en") -> list[dict]:
    """The lenses that have something to show in this repository, those the change touched first."""
    out = []

    def add(lid: str, kind: str, title: str, count: int, changed: bool) -> None:
        out.append({"id": lid, "kind": kind, "title": title, "count": count, "changed": changed})

    if any(x.get("status") for x in [*look.types.values(), *look.members.values()]):
        add("change", "change", say(lang, "change"), sum(1 for m in look.members.values() if m.get("status")), True)
    for got in _state_sets(look):
        hosts = {m["m"] for m in got["moves"]}
        add(got["id"], "states", got["name"], len(got["order"]) if got["states"] else len(got["words"]),
            bool(got["home"].get("status")) or any(look.members[h].get("status") for h in hosts))
    names = set(look.pubs) | set(look.cons)
    if names:
        add("events", "events", say(lang, "events"), len(names), any(look.members[m].get("status") for ms in look.pubs.values() for m in ms))
    roles = _roles(look, lang)
    if roles:
        add("roles", "roles", say(lang, "roles"), len(roles["lanes"]), any(m.get("ep") and m.get("status") for m in look.members.values()))
    for score, t in _objects(look)[:6]:
        reach = _reach(look, t)
        add(f"object:{t['id']}", "object", simple(t["name"]), len(reach), bool(t.get("status")) or any(look.types[i].get("status") for i in reach))
    return out


def draw(look: Look, lens: str, lang: str = "en", cap: int = MAX_NODES) -> dict | None:
    """The raw drawing of a lens; None when this repository has nothing to show through it."""
    kind, _, subject = lens.partition(":")
    raw = None
    if kind == "states":
        got = next((g for g in _state_sets(look) if g["id"] == lens or simple(g["home"]["name"]).lower() == subject.lower()), None)
        raw = _states(look, got, lang) if got else None
        lens = got["id"] if got else lens
    elif kind == "events":
        raw = _events(look, lang, cap)
    elif kind == "roles":
        raw = _roles(look, lang, cap)
    elif kind == "change":
        raw = _change(look, lang)
    elif kind == "object":
        t = look.types.get(subject) or next((x for _, x in _objects(look) if simple(x["name"]).lower() == subject.lower()), None) or next(
            (x for x in _live(look) if simple(x["name"]).lower() == subject.lower()), None)
        raw = _object(look, t, lang, cap) if t else None
        lens = f"object:{t['id']}" if t else lens
    if raw is None:
        return None
    return {**raw, "id": "lens-" + re.sub(r"[^A-Za-z0-9]+", "-", lens)[-50:].strip("-"), "lens": lens, "by": "code", "lang": lang, "level": say(lang, "level." + kind)}


def _ways(raw: dict) -> set:
    return {(e["from"], e["to"], e.get("label") or "") for e in raw["edges"]}


def lens(look: Look, name: str, lang: str = "en", base: Look | None = None) -> dict | None:
    """The checked drawing of a lens, with what the change added and took away when the base is known."""
    raw, compare = draw(look, name, lang), base is not None and name != "change"
    before = draw(base, name, lang, 9999) if compare else None
    if raw is None and before is None:
        return None
    if raw is None:
        raw = {**draw(base, name, lang), "nodes": [], "edges": []}
        raw["steps"] = raw["steps"][:1]
    out = check(look, raw)
    if not compare:
        return out
    before = before or {"nodes": [], "edges": [], "lanes": []}
    whole = draw(look, name, lang, 9999) or {"nodes": [], "edges": []}  # what was left out for room did not go away
    had, now = {n["id"] for n in before["nodes"]}, {n["id"] for n in whole["nodes"]}
    old, new = _ways(before), _ways(whole)
    for n in out["nodes"]:
        n["change"] = None if n["id"] in ("Initial", "Final", SIGNED) else "added" if n["id"] not in had else "modified" if n["change"] in ("modified", "added") else None
    for e in out["edges"]:
        e["change"] = None if (e["from"], e["to"], e.get("label") or "") in old else "added"
    gone = [n for n in before["nodes"] if n["id"] not in now]
    out["nodes"] += [{**n, "places": [], "proof": "line", "why": "", "change": "removed", "note": n.get("note") or ""} for n in gone[:6]]
    ids = {n["id"] for n in out["nodes"]}
    out["edges"] += [{"from": e["from"], "to": e["to"], "label": e.get("label") or "", "at": [], "places": [], "proof": "line", "how": "base", "via": [],
                      "names": [], "why": "", "change": "removed"} for e in before["edges"]
                     if (e["from"], e["to"], e.get("label") or "") not in new and e["from"] in ids and e["to"] in ids][:12]
    titles = {lane["id"] for lane in out["lanes"]}
    out["lanes"] += [lane for lane in before.get("lanes") or [] if lane["id"] not in titles and any(n.get("lane") == lane["id"] for n in gone[:6])]
    return out
