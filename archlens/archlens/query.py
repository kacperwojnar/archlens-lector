"""Graph queries over the architecture model. Every function returns JSON-ready dicts with ids, files and lines."""
from __future__ import annotations

from collections import defaultdict, deque

from .categorize import cluster_changes
from .notes import member_diff


def _index(model: dict) -> dict:
    types = {t["id"]: t for t in model.get("types") or []}
    members = {m["id"]: m for m in model.get("members") or []}
    callers: dict[str, list[str]] = defaultdict(list)
    callees: dict[str, list[str]] = defaultdict(list)
    pubs: dict[str, list[str]] = defaultdict(list)
    cons: dict[str, list[str]] = defaultdict(list)
    for m in members.values():
        for c in m.get("calls") or []:
            if c[4]:
                callers[c[4]].append(m["id"])
                callees[m["id"]].append(c[4])
        for msg, _ in m.get("pub") or []:
            pubs[msg].append(m["id"])
    for t in types.values():
        for msg, _ in t.get("consumes") or []:
            cons[msg].append(t["id"])
    return {"types": types, "members": members, "callers": callers, "callees": callees,
            "pubs": pubs, "cons": cons}


def _loc(item: dict | None) -> dict:
    if not item:
        return {}
    return {"id": item["id"], "name": item.get("name"), "file": item.get("file"),
            "line": item.get("line"), "end": item.get("end"), "kind": item.get("kind"),
            "status": item.get("status")}


def _resolve(model: dict, ref: str) -> tuple[dict | None, dict | None]:
    ix = _index(model)
    if ref in ix["members"]:
        m = ix["members"][ref]
        return ix["types"].get(m["t"]), m
    if ref in ix["types"]:
        return ix["types"][ref], None
    needle = ref.lower()
    for t in ix["types"].values():
        names = {t["name"].lower(), t["name"].rsplit(".", 1)[-1].lower(), t["id"].lower()}
        if needle in names:
            return t, None
        for mid in t.get("members") or []:
            m = ix["members"].get(mid)
            if not m:
                continue
            labels = {m["name"].lower(), f"{t['name']}.{m['name']}".lower(),
                      f"{t['name'].rsplit('.', 1)[-1]}.{m['name']}".lower()}
            if needle in labels or needle == m["id"].lower():
                return t, m
    return None, None


def find(model: dict, text: str) -> dict:
    q = (text or "").strip().lower()
    hits = []
    if not q:
        return {"query": text, "hits": []}
    for t in model.get("types") or []:
        blob = " ".join([t["id"], t["name"], t.get("file") or "", " ".join(t.get("stereo") or [])]).lower()
        routes = []
        if q in blob:
            hits.append({**_loc(t), "match": "type"})
            continue
        for mid in t.get("members") or []:
            pass
    for m in model.get("members") or []:
        routes = " ".join(f"{v} {r}" for v, r in (m.get("ep") or []))
        pubs = " ".join(p[0] for p in (m.get("pub") or []))
        blob = " ".join([m["id"], m["name"], m.get("file") or "", routes, pubs]).lower()
        if q in blob:
            hits.append({**_loc(m), "match": "member", "type": m["t"], "routes": m.get("ep") or [],
                         "publishes": [p[0] for p in (m.get("pub") or [])]})
    for t in model.get("types") or []:
        for msg, _ in t.get("consumes") or []:
            if q in msg.lower() and not any(h.get("id") == t["id"] for h in hits):
                hits.append({**_loc(t), "match": "message", "consumes": msg})
    return {"query": text, "hits": hits[:80]}


def type_info(model: dict, id: str) -> dict:
    t, _ = _resolve(model, id)
    if not t:
        return {"error": f"unknown type {id}"}
    ix = _index(model)
    members = [_loc(ix["members"][mid]) | {"sig": ix["members"][mid].get("sig"),
                                           "status": ix["members"][mid].get("status")}
               for mid in t.get("members") or [] if mid in ix["members"]]
    return {**_loc(t), "doc": t.get("doc"), "bases": t.get("bases"), "stereo": t.get("stereo"),
            "consumes": t.get("consumes"), "members": members, "module": t.get("module")}


def member_info(model: dict, id: str, code: bool = True) -> dict:
    t, m = _resolve(model, id)
    if not m:
        return {"error": f"unknown member {id}"}
    ix = _index(model)
    callers = [_loc(ix["members"][c]) for c in dict.fromkeys(ix["callers"].get(m["id"], [])) if c in ix["members"]]
    calls = [{"name": c[0], "recv": c[1], "line": c[2], "kind": c[3], "member": c[4], "type": c[5]}
             for c in m.get("calls") or []]
    out = {**_loc(m), "sig": m.get("sig"), "type": m["t"], "typeName": (t or {}).get("name"),
           "doc": m.get("doc"), "calls": calls, "callers": callers,
           "publishes": m.get("pub") or [], "endpoints": m.get("ep") or []}
    if code:
        out["diff"] = member_diff(m, model) if m.get("status") else []
        text = (model.get("baseText") if m.get("status") == "removed" else model.get("text") or {}).get(
            m.get("baseFile") if m.get("status") == "removed" else m.get("file"))
        if text:
            start = m.get("baseLine") if m.get("status") == "removed" else m.get("line")
            end = m.get("baseEnd") if m.get("status") == "removed" else m.get("end")
            out["body"] = "\n".join(text.split("\n")[start - 1 : end])
    return out


def _walk(start: list[str], adj: dict[str, list[str]], depth: int) -> list[dict]:
    seen, out = set(start), []
    q = deque((s, 0) for s in start)
    while q:
        cur, d = q.popleft()
        if d >= depth:
            continue
        for nxt in dict.fromkeys(adj.get(cur, [])):
            if nxt in seen:
                continue
            seen.add(nxt)
            out.append({"id": nxt, "depth": d + 1, "from": cur})
            q.append((nxt, d + 1))
    return out


def callers(model: dict, id: str, depth: int = 2) -> dict:
    t, m = _resolve(model, id)
    ix = _index(model)
    starts = [m["id"]] if m else [mid for mid in (t or {}).get("members") or []]
    if not starts:
        return {"error": f"unknown id {id}"}
    found = _walk(starts, ix["callers"], max(1, depth))
    return {"id": (m or t)["id"], "depth": depth,
            "callers": [{**_loc(ix["members"].get(x["id"])), **x} for x in found]}


def callees(model: dict, id: str, depth: int = 2) -> dict:
    t, m = _resolve(model, id)
    ix = _index(model)
    starts = [m["id"]] if m else [mid for mid in (t or {}).get("members") or []]
    if not starts:
        return {"error": f"unknown id {id}"}
    found = _walk(starts, ix["callees"], max(1, depth))
    return {"id": (m or t)["id"], "depth": depth,
            "callees": [{**_loc(ix["members"].get(x["id"])), **x} for x in found]}


def publishers(model: dict, message: str) -> dict:
    ix = _index(model)
    ids = ix["pubs"].get(message) or []
    if not ids:
        # case-insensitive
        for name, mids in ix["pubs"].items():
            if name.lower() == message.lower():
                ids, message = mids, name
                break
    return {"message": message, "publishers": [_loc(ix["members"][i]) | {"type": ix["members"][i]["t"]}
                                               for i in ids if i in ix["members"]]}


def consumers(model: dict, message: str) -> dict:
    ix = _index(model)
    ids = ix["cons"].get(message) or []
    if not ids:
        for name, tids in ix["cons"].items():
            if name.lower() == message.lower():
                ids, message = tids, name
                break
    return {"message": message, "consumers": [_loc(ix["types"][i]) for i in ids if i in ix["types"]]}


def _consumer_entry(model: dict, type_id: str) -> str | None:
    ix = _index(model)
    t = ix["types"].get(type_id)
    if not t:
        return None
    names = ("Consume", "ConsumeAsync", "Handle", "HandleAsync", "HandleMessage", "Process")
    members = [ix["members"][mid] for mid in t.get("members") or [] if mid in ix["members"]]
    for n in names:
        for m in members:
            if m["name"] == n:
                return m["id"]
    return members[0]["id"] if members else None


def message_flow(model: dict, id: str, depth: int = 4) -> dict:
    t, m = _resolve(model, id)
    start = m["id"] if m else None
    if not start and t:
        start = (t.get("members") or [None])[0]
    if not start:
        return {"error": f"unknown id {id}"}
    ix = _index(model)
    steps = []
    seen = set()
    q = deque([(start, 0)])
    while q:
        cur, d = q.popleft()
        if cur in seen or d > depth:
            continue
        seen.add(cur)
        mem = ix["members"].get(cur)
        if not mem:
            continue
        steps.append(_loc(mem) | {"depth": d})
        for callee in ix["callees"].get(cur, []):
            q.append((callee, d + 1))
        for msg, _ in mem.get("pub") or []:
            for cid in ix["cons"].get(msg, []):
                entry = _consumer_entry(model, cid)
                steps.append({"message": msg, "from": cur, "consumer": cid, "depth": d + 1})
                if entry:
                    q.append((entry, d + 1))
    return {"id": start, "steps": steps}


def path(model: dict, src: str, dst: str) -> dict:
    a_t, a_m = _resolve(model, src)
    b_t, b_m = _resolve(model, dst)
    if not (a_m or a_t) or not (b_m or b_t):
        return {"error": "unknown start or end", "from": src, "to": dst}
    ix = _index(model)
    starts = [a_m["id"]] if a_m else list((a_t or {}).get("members") or [])
    goals = {b_m["id"]} if b_m else set((b_t or {}).get("members") or [])
    if b_t and not b_m:
        goals.add(b_t["id"])
    # graph: member -> callees, publisher -> consumer entry, type ids as hubs
    adj: dict[str, list[tuple[str, str]]] = defaultdict(list)
    for mid, cs in ix["callees"].items():
        for c in cs:
            adj[mid].append((c, "call"))
    for msg, pubs in ix["pubs"].items():
        for p in pubs:
            for cid in ix["cons"].get(msg, []):
                entry = _consumer_entry(model, cid) or cid
                adj[p].append((entry, "message:" + msg))
    prev: dict[str, tuple[str, str] | None] = {s: None for s in starts}
    q = deque(starts)
    found = None
    while q:
        cur = q.popleft()
        if cur in goals:
            found = cur
            break
        for nxt, how in adj.get(cur, []):
            if nxt not in prev:
                prev[nxt] = (cur, how)
                q.append(nxt)
    if not found:
        return {"from": src, "to": dst, "path": []}
    chain = []
    cur = found
    while cur:
        chain.append(cur)
        step = prev.get(cur)
        cur = step[0] if step else None
    chain.reverse()
    hops = []
    for i, node in enumerate(chain):
        item = _loc(ix["members"].get(node) or ix["types"].get(node))
        if i:
            item["via"] = prev[node][1]
        hops.append(item)
    return {"from": src, "to": dst, "path": hops}


def _entry_ids(model: dict) -> list[str]:
    out = []
    for t in model.get("types") or []:
        stereo = set(t.get("stereo") or [])
        if stereo & {"endpoints", "consumer", "entry", "controller", "worker"}:
            out.extend(t.get("members") or [])
        for mid in t.get("members") or []:
            pass
    for m in model.get("members") or []:
        if m.get("kind") in ("endpoint", "main") or m.get("ep"):
            if m["id"] not in out:
                out.append(m["id"])
    return out


def impact(model: dict, id: str) -> dict:
    t, m = _resolve(model, id)
    if not (t or m):
        return {"error": f"unknown id {id}"}
    ix = _index(model)
    starts = [m["id"]] if m else list((t or {}).get("members") or [])
    # reverse calls plus reverse messages
    rev: dict[str, list[str]] = defaultdict(list)
    for callee, cs in ix["callers"].items():
        rev[callee].extend(cs)
    for msg, cids in ix["cons"].items():
        entries = [_consumer_entry(model, c) for c in cids]
        for p in ix["pubs"].get(msg, []):
            for e in entries:
                if e:
                    rev[e].append(p)
    found = _walk(starts, rev, 12)
    reached = set(starts) | {x["id"] for x in found}
    entries = [_loc(ix["members"][e]) for e in _entry_ids(model) if e in reached and e in ix["members"]]
    return {"id": (m or t)["id"],
            "dependents": [{**_loc(ix["members"].get(x["id"])), **x} for x in found],
            "entryPoints": entries}


def entry_points(model: dict, reaching: str | None = None) -> dict:
    ix = _index(model)
    ids = _entry_ids(model)
    items = [_loc(ix["members"][i]) | {"type": ix["members"][i]["t"]} for i in ids if i in ix["members"]]
    if reaching:
        hit = impact(model, reaching)
        keep = {e["id"] for e in hit.get("entryPoints") or []}
        # also keep an entry that is the target itself
        t, m = _resolve(model, reaching)
        if m:
            keep.add(m["id"])
        items = [x for x in items if x["id"] in keep]
    return {"reaching": reaching, "entryPoints": items}


def changes(model: dict, hub_threshold: int = 4) -> dict:
    clustered = cluster_changes(model, hub_threshold=hub_threshold)
    notes = model.get("notes") or {}
    return {"summary": model.get("summary"),
            "types": [_loc(t) for t in model.get("types") or [] if t.get("status")],
            "members": [_loc(m) | {"type": m["t"]} for m in model.get("members") or [] if m.get("status")],
            "clusters": clustered.get("clusters"),
            "groups": notes.get("groups") or [],
            "goal": (model.get("goal") or {}).get("text") or notes.get("goal")}


def overview(model: dict) -> dict:
    messages = sorted({msg for t in model.get("types") or [] for msg, _ in t.get("consumes") or []} |
                      {p[0] for m in model.get("members") or [] for p in m.get("pub") or []})
    return {"repo": (model.get("meta") or {}).get("repo"),
            "modules": [{"id": m["id"], "name": m["name"], "kind": m["kind"], "deps": m.get("deps"),
                         "test": m.get("test")} for m in model.get("modules") or []],
            "entryPoints": entry_points(model)["entryPoints"],
            "messages": messages}
