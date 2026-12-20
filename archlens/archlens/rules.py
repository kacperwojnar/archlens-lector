"""Architecture rules over the model. Each finding is grounded in file:line evidence."""
from __future__ import annotations

import re
from collections import defaultdict

AUTH_HINT = re.compile(
    r"RequireAuthorization|Authorize|\[Authorize|IsAdmin|RequireAdmin|MustBeAdmin|"
    r"admin.?check|EnsureAdmin|HasPermission", re.I)
SAVE = re.compile(r"\bSaveChanges(?:Async)?\s*\(")
PUBLISH = re.compile(r"\b(?:Publish|Send|PublishAsync|SendAsync)\s*\(")
OUTBOX = re.compile(r"outbox|AddEntityFrameworkOutbox|UseBusOutbox|InboxState", re.I)
REGISTER = re.compile(r"AddConsumer\s*<\s*(\w+)|AddConsumer\s*\(\s*typeof\s*\(\s*(\w+)", re.I)
STATUS_SET = re.compile(r"\.(Status|State)\s*=\s*([\"'][^\"']+[\"']|[A-Za-z0-9_.]+)")
STATUS_CHECK = re.compile(r"\.(Status|State)\s*(==|!=|is\b)|switch\s*\([^)]*(Status|State)", re.I)
ENUM_VALUE = re.compile(r"^\s*([A-Za-z_]\w*)\s*(?:=\s*[^,]+)?\s*,?\s*$")
SWITCH_CASE = re.compile(r"\b(?:case\s+|=\s*)([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)?)")
ROUTE_CALL = re.compile(
    r"""(?:api|fetch|axios(?:\.\w+)?)\s*\(\s*['"`]([^'"`]+)['"`](?:\s*,\s*\{[^}]*method\s*:\s*['"`](\w+))?""",
    re.I)
FRONTEND_METHOD = re.compile(r"""(?:api|fetch)\s*\(\s*['"`]([^'"`]+)['"`]\s*,\s*\{[^}]*method\s*:\s*['"`](\w+)""", re.I)


def _finding(rule: str, severity: str, targets: list[str], evidence: list[str], message: str) -> dict:
    return {"rule": rule, "severity": severity, "targets": targets, "evidence": evidence, "message": message}


def _line(model: dict, file: str | None, line: int | None, base: bool = False) -> str:
    if not file or not line:
        return ""
    text = (model.get("baseText") if base else model.get("text") or {}).get(file) or ""
    if not text:
        text = ((model.get("otherBaseText") if base else model.get("otherText")) or {}).get(file) or ""
    lines = text.split("\n")
    return lines[line - 1].rstrip() if 0 < line <= len(lines) else ""


def _ev(model: dict, file, line, base=False) -> str:
    return f"{file}:{line} {_line(model, file, line, base)}".rstrip()


def _body(model: dict, m: dict) -> str:
    removed = m.get("status") == "removed"
    text = (model.get("baseText") if removed else model.get("text") or {}).get(
        m.get("baseFile") if removed else m.get("file")) or ""
    start = m.get("baseLine") if removed else m.get("line")
    end = m.get("baseEnd") if removed else m.get("end")
    if not text or not start:
        return ""
    return "\n".join(text.split("\n")[start - 1 : end])


def _all_text(model: dict) -> str:
    parts = list((model.get("text") or {}).values()) + list((model.get("otherText") or {}).values())
    return "\n".join(parts)


def _index(model: dict):
    types = {t["id"]: t for t in model.get("types") or []}
    members = {m["id"]: m for m in model.get("members") or []}
    return types, members


def rule_messages(model: dict) -> list[dict]:
    types, members = _index(model)
    published: dict[str, list[str]] = defaultdict(list)
    consumed: dict[str, list[str]] = defaultdict(list)
    for m in members.values():
        if m.get("status") == "removed":
            continue
        for msg, _ in m.get("pub") or []:
            published[msg].append(m["id"])
    for t in types.values():
        if t.get("status") == "removed":
            continue
        for msg, _ in t.get("consumes") or []:
            consumed[msg].append(t["id"])
    findings = []
    changed_msgs = set()
    for m in members.values():
        if m.get("status"):
            for msg, _ in m.get("pub") or []:
                changed_msgs.add(msg)
    for t in types.values():
        if t.get("status"):
            for msg, _ in t.get("consumes") or []:
                changed_msgs.add(msg)
    # if nothing messaging-related changed, still report published-without-consumer for changed publishers
    for msg, pubs in published.items():
        if consumed.get(msg):
            continue
        if not any(members[p].get("status") for p in pubs if p in members) and msg not in changed_msgs:
            continue
        m = members.get(pubs[0])
        findings.append(_finding(
            "message-no-consumer", "high", pubs,
            [_ev(model, m.get("file"), m.get("line"))] if m else [],
            f"{msg} is published but no consumer handles it."))
    blob = _all_text(model)
    registered = {a or b for a, b in REGISTER.findall(blob)}
    consumers = [t for t in types.values() if t.get("consumes") and t.get("status") != "removed"]
    for t in consumers:
        simple = t["name"].rsplit(".", 1)[-1]
        if registered and simple not in registered and t.get("status"):
            findings.append(_finding(
                "consumer-not-registered", "high", [t["id"]],
                [_ev(model, t.get("file"), t.get("line"))],
                f"{simple} consumes a message but is never registered (AddConsumer<{simple}> or equivalent)."))
        for msg, _ in t.get("consumes") or []:
            if msg not in published and t.get("status"):
                findings.append(_finding(
                    "consumer-never-published", "medium", [t["id"]],
                    [_ev(model, t.get("file"), t.get("line"))],
                    f"{simple} consumes {msg}, but nothing in the head publishes {msg}."))
    if registered:
        known = {t["name"].rsplit(".", 1)[-1] for t in types.values()}
        for name in registered:
            if name not in known:
                continue
            t = next(t for t in types.values() if t["name"].rsplit(".", 1)[-1] == name)
            if t.get("status") and not t.get("consumes"):
                findings.append(_finding(
                    "registered-not-consumer", "low", [t["id"]],
                    [_ev(model, t.get("file"), t.get("line"))],
                    f"{name} is registered as a consumer but does not declare a consumed message."))
    return findings


def rule_publish_before_save(model: dict) -> list[dict]:
    if OUTBOX.search(_all_text(model)):
        return []
    findings = []
    for m in model.get("members") or []:
        if not m.get("status") or m.get("status") == "removed":
            continue
        body = _body(model, m)
        pub, save = PUBLISH.search(body), SAVE.search(body)
        if pub and save and pub.start() < save.start():
            line = (m.get("line") or 1) + body[: pub.start()].count("\n")
            findings.append(_finding(
                "publish-before-save", "high", [m["id"]],
                [_ev(model, m.get("file"), line)],
                f"{m['name']} publishes or sends before SaveChanges, and no transactional outbox is configured."))
    return findings


def _dbset_entities(model: dict) -> set[str]:
    names = set()
    blob = _all_text(model) + "\n" + "\n".join((model.get("baseText") or {}).values())
    for m in re.finditer(r"DbSet\s*<\s*(\w+)\s*>", blob):
        names.add(m.group(1))
    return names


def rule_entity_without_migration(model: dict) -> list[dict]:
    entities = _dbset_entities(model)
    if not entities:
        return []
    files = [f["path"] for f in (model.get("files") or []) if f.get("status")]
    files += [f["path"] for f in model.get("otherChanges") or []]
    has_mig = any(re.search(r"(^|/)Migrations/|Migration.*\.cs$|ModelSnapshot\.cs$|\.sql$", p.replace("\\", "/"))
                  for p in files)
    if has_mig:
        return []
    findings = []
    types, members = _index(model)
    for t in types.values():
        simple = t["name"].rsplit(".", 1)[-1]
        if simple not in entities or not t.get("status"):
            continue
        changed_props = [members[mid] for mid in t.get("members") or []
                         if mid in members and members[mid].get("status")
                         and members[mid].get("kind") in ("property", "field", "enum")]
        if t.get("status") == "added" or changed_props or t.get("kind") == "enum" and t.get("status"):
            findings.append(_finding(
                "entity-without-migration", "high", [t["id"]] + [p["id"] for p in changed_props],
                [_ev(model, t.get("file"), t.get("line"))],
                f"{simple} is stored in a DbSet and changed, but the change has no migration."))
    return findings


def _auth_in(model: dict, m: dict) -> bool:
    body = _body(model, m)
    if AUTH_HINT.search(body) or AUTH_HINT.search(" ".join(m.get("dec") or [])):
        return True
    for c in m.get("calls") or []:
        if AUTH_HINT.search(c[0] or ""):
            return True
    return False


def rule_endpoint_auth(model: dict) -> list[dict]:
    types, members = _index(model)
    findings = []
    by_type: dict[str, list[dict]] = defaultdict(list)
    for m in members.values():
        if m.get("kind") == "endpoint" or m.get("ep"):
            by_type[m["t"]].append(m)
    for tid, eps in by_type.items():
        siblings = [m for m in eps if m.get("status") != "added" and m.get("status") != "removed"]
        newcomers = [m for m in eps if m.get("status") == "added"]
        if not newcomers or not siblings:
            continue
        if not any(_auth_in(model, s) for s in siblings):
            continue
        for m in newcomers:
            if not _auth_in(model, m):
                findings.append(_finding(
                    "endpoint-missing-auth", "high", [m["id"]],
                    [_ev(model, m.get("file"), m.get("line"))],
                    f"New endpoint {m['name']} does not use the authorization its sibling endpoints use."))
    return findings


def rule_removed_still_referenced(model: dict) -> list[dict]:
    types, members = _index(model)
    findings = []
    live_calls = []
    for m in members.values():
        if m.get("status") == "removed":
            continue
        for c in m.get("calls") or []:
            live_calls.append((m, c))
    for m in members.values():
        if m.get("status") != "removed":
            continue
        hits = []
        for caller, c in live_calls:
            if c[4] == m["id"] or (c[0] == m["name"] and not c[4] and (c[5] == m["t"] or c[5] is None)):
                hits.append(caller)
        if hits:
            findings.append(_finding(
                "removed-still-referenced", "high", [m["id"]] + [h["id"] for h in hits],
                [_ev(model, h.get("file"), next((c[2] for c in h.get("calls") or [] if c[0] == m["name"]), h.get("line")))
                 for h in hits[:4]],
                f"{m['name']} was removed or renamed, but the head still calls it."))
    return findings


def rule_signature_callers(model: dict) -> list[dict]:
    types, members = _index(model)
    findings = []
    for m in members.values():
        if m.get("status") != "modified" or not m.get("renamedFrom"):
            # also catch param count change without renamedFrom: compare params length vs callers' arg counts
            pass
        if not m.get("status") or m.get("status") == "removed":
            continue
        new_n = len(m.get("params") or [])
        for caller in members.values():
            if caller.get("status"):
                continue  # unchanged callers
            for c in caller.get("calls") or []:
                if c[4] != m["id"]:
                    continue
                args = c[6] if len(c) > 6 and isinstance(c[6], int) and c[6] >= 0 else _arg_count(
                    _line(model, caller.get("file"), c[2]), c[0])
                if args is not None and args != new_n and m.get("kind") in ("method", "function", "ctor"):
                    findings.append(_finding(
                        "signature-callers-stale", "high", [m["id"], caller["id"]],
                        [_ev(model, caller.get("file"), c[2])],
                        f"{caller['name']} still calls {m['name']} with {args} argument(s); the signature now has {new_n}."))
    return findings


def _arg_count(line: str, name: str) -> int | None:
    i = line.find(name + "(")
    if i < 0:
        return None
    rest = line[i + len(name) + 1 :]
    depth, args, cur = 1, 0, ""
    for ch in rest:
        if ch == "(":
            depth += 1
        elif ch == ")":
            depth -= 1
            if depth == 0:
                if cur.strip() or args:
                    args += 1 if cur.strip() or args == 0 and cur.strip() else 0
                    if not cur.strip() and args == 0:
                        return 0
                return args if (cur.strip() or args) else 0
        elif ch == "," and depth == 1:
            args += 1
            cur = ""
            continue
        cur += ch
    return None


def rule_enum_switch(model: dict) -> list[dict]:
    types, members = _index(model)
    findings = []
    for t in types.values():
        if t.get("kind") != "enum" or t.get("status") not in ("added", "modified"):
            continue
        head = (model.get("text") or {}).get(t.get("file") or "") or ""
        base = (model.get("baseText") or {}).get(t.get("baseFile") or t.get("file") or "") or ""
        def values(text, start, end):
            body = "\n".join(text.split("\n")[start - 1 : end]) if text and start else ""
            return {m.group(1) for line in body.split("\n") if (m := ENUM_VALUE.match(line))
                    and m.group(1) not in ("enum", t["name"].rsplit(".", 1)[-1])}
        new_vals = values(head, t.get("line"), t.get("end")) - values(base, t.get("baseLine") or 0, t.get("baseEnd") or 0)
        if t.get("status") == "added":
            new_vals = values(head, t.get("line"), t.get("end"))
        if not new_vals:
            # fallback: added enum members
            new_vals = {members[mid]["name"] for mid in t.get("members") or []
                        if mid in members and members[mid].get("status") == "added"}
        if not new_vals:
            continue
        simple = t["name"].rsplit(".", 1)[-1]
        for m in members.values():
            if m.get("status") == "removed":
                continue
            body = _body(model, m)
            if simple not in body or "switch" not in body:
                continue
            missing = [v for v in new_vals if v not in body]
            if missing and m.get("status") != "added":
                findings.append(_finding(
                    "enum-unhandled", "medium", [t["id"], m["id"]],
                    [_ev(model, m.get("file"), m.get("line"))],
                    f"{m['name']} switches on {simple} but does not handle {', '.join(sorted(missing))}."))
            elif missing and "switch" in body:
                # changed switch that still misses the new value
                if m.get("status"):
                    findings.append(_finding(
                        "enum-unhandled", "medium", [t["id"], m["id"]],
                        [_ev(model, m.get("file"), m.get("line"))],
                        f"{m['name']} switches on {simple} but does not handle {', '.join(sorted(missing))}."))
    return findings


def _norm_route(route: str) -> str:
    route = re.sub(r"^https?://[^/]+", "", route.split("?")[0])
    if not route.startswith("/"):
        route = "/" + route
    return re.sub(r"\{[^}]+\}", "{}", route.rstrip("/") or "/")


def rule_frontend_routes(model: dict) -> list[dict]:
    backend = {}
    for m in model.get("members") or []:
        if m.get("status") == "removed":
            continue
        for verb, route in m.get("ep") or []:
            backend[(_norm_route(route), verb.upper())] = m
            backend[(_norm_route(route), "ANY")] = m
    removed = {}
    for m in model.get("members") or []:
        if m.get("status") != "removed":
            continue
        for verb, route in m.get("ep") or []:
            removed[(_norm_route(route), verb.upper())] = m
    findings = []
    texts = {**(model.get("text") or {}), **(model.get("otherText") or {})}
    frontend_files = [p for p in texts if p.endswith((".ts", ".tsx", ".js", ".jsx"))]
    seen_front = set()
    for path in frontend_files:
        text = texts[path]
        for i, line in enumerate(text.split("\n"), 1):
            for match in ROUTE_CALL.finditer(line):
                route = _norm_route(match.group(1))
                method = (match.group(2) or "GET").upper()
                mm = FRONTEND_METHOD.search(line)
                if mm:
                    method = mm.group(2).upper()
                seen_front.add((route, method))
                if (route, method) in backend or (route, "ANY") in backend:
                    continue
                # only flag when the change touched this file or the route
                file_changed = any(f.get("path") == path and f.get("status") for f in
                                   list(model.get("files") or []) + list(model.get("otherChanges") or []))
                if file_changed or any(m.get("status") for m in model.get("members") or [] if m.get("ep")):
                    findings.append(_finding(
                        "frontend-unknown-route", "high", [],
                        [f"{path}:{i} {line.strip()}"],
                        f"The frontend calls {method} {route}, but the backend does not define that route."))
    for (route, verb), m in removed.items():
        if any(r == route for r, _ in seen_front):
            findings.append(_finding(
                "removed-route-still-called", "high", [m["id"]],
                [_ev(model, m.get("baseFile") or m.get("file"), m.get("baseLine") or m.get("line"), base=True)],
                f"{verb} {route} was removed, but the frontend still calls it."))
    return findings


def rule_status_guard(model: dict) -> list[dict]:
    types, members = _index(model)
    new_status = set()
    for t in types.values():
        if t.get("kind") == "enum" and t.get("status"):
            for mid in t.get("members") or []:
                m = members.get(mid)
                if m and m.get("status") == "added":
                    new_status.add(m["name"])
    if not new_status:
        # also look at added assignments' values
        pass
    findings = []
    setters = []
    checkers = []
    for m in members.values():
        if m.get("status") == "removed":
            continue
        body = _body(model, m)
        if STATUS_SET.search(body):
            setters.append(m)
        if STATUS_CHECK.search(body):
            checkers.append(m)
    if not new_status and not any(m.get("status") for m in checkers):
        return []
    guarded_types = {m["t"] for m in checkers}
    for m in setters:
        if not m.get("status"):
            continue
        body = _body(model, m)
        if STATUS_CHECK.search(body):
            continue
        t = types.get(m["t"]) or {}
        stereo = set(t.get("stereo") or [])
        if not (stereo & {"consumer", "endpoints", "controller"} or m.get("kind") == "endpoint"):
            continue
        if checkers or new_status:
            findings.append(_finding(
                "status-without-guard", "high", [m["id"]],
                [_ev(model, m.get("file"), m.get("line"))],
                f"{m['name']} sets a status without checking the current status"
                + (f" (new status: {', '.join(sorted(new_status))})" if new_status else "") + "."))
    return findings


RULES = [
    rule_messages,
    rule_publish_before_save,
    rule_entity_without_migration,
    rule_endpoint_auth,
    rule_removed_still_referenced,
    rule_signature_callers,
    rule_enum_switch,
    rule_frontend_routes,
    rule_status_guard,
]


def run_rules(model: dict) -> list[dict]:
    findings = []
    seen = set()
    for rule in RULES:
        for f in rule(model):
            key = (f["rule"], tuple(f["targets"]), f["message"])
            if key in seen:
                continue
            seen.add(key)
            findings.append(f)
    order = {"high": 0, "medium": 1, "low": 2}
    findings.sort(key=lambda f: (order.get(f["severity"], 9), f["rule"]))
    return findings


def findings_as_notes(findings: list[dict]) -> dict:
    notes = []
    for i, f in enumerate(findings, 1):
        notes.append({
            "id": f"r{i}",
            "targets": f.get("targets") or [],
            "title": (f["message"] or f["rule"]).split(".")[0][:72],
            "text": f["message"],
            "code": (f.get("evidence") or [])[:1],
            "why": f"Confirm this {f['severity']} finding by reading the evidence line.",
            "kind": "risk",
            "rule": f["rule"],
            "severity": f["severity"],
        })
    return {"lang": "en", "title": "Rule findings", "summary": f"{len(notes)} architecture rule finding(s).",
            "notes": notes, "links": [], "source": "rules"}
