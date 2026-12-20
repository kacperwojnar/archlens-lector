"""Review pack: every changed member with its blast radius, sibling members, and rule findings."""
from __future__ import annotations

import json

from .notes import member_diff
from .query import callers, consumers, entry_points, publishers
from .rules import run_rules

BUDGET = 80_000


def _member_pack(model: dict, m: dict, findings: list[dict]) -> dict:
    types = {t["id"]: t for t in model.get("types") or []}
    t = types.get(m["t"]) or {}
    related = [f for f in findings if m["id"] in (f.get("targets") or []) or m["t"] in (f.get("targets") or [])]
    call = callers(model, m["id"], depth=2)
    reach = entry_points(model, reaching=m["id"])
    pubs = []
    for msg, _ in m.get("pub") or []:
        pubs.append({"message": msg, "consumers": consumers(model, msg).get("consumers"),
                     "publishers": publishers(model, msg).get("publishers")})
    consumed = []
    for msg, _ in t.get("consumes") or []:
        consumed.append({"message": msg, "publishers": publishers(model, msg).get("publishers")})
    siblings = []
    for other in model.get("members") or []:
        if other["t"] != m["t"] or other["id"] == m["id"]:
            continue
        if other.get("kind") == m.get("kind") or (m.get("ep") and other.get("ep")):
            siblings.append({"id": other["id"], "name": other["name"], "status": other.get("status"),
                             "sig": other.get("sig")})
    if t.get("consumes"):
        msg = t["consumes"][0][0]
        for ot in model.get("types") or []:
            if ot["id"] != t["id"] and any(c[0] == msg for c in ot.get("consumes") or []):
                siblings.append({"id": ot["id"], "name": ot["name"], "kind": "consumer"})
    impact_n = len(call.get("callers") or []) + len(reach.get("entryPoints") or [])
    return {
        "id": m["id"], "name": m["name"], "status": m.get("status"), "file": m.get("file"),
        "line": m.get("line"), "sig": m.get("sig"),
        "diff": member_diff(m, model),
        "callers": call.get("callers") or [],
        "entryPoints": reach.get("entryPoints") or [],
        "publishes": pubs, "consumes": consumed, "siblings": siblings[:12],
        "findings": related, "impact": impact_n,
    }


def build_review(model: dict, budget: int = BUDGET) -> dict:
    findings = model.get("findings") or run_rules(model)
    changed = [m for m in model.get("members") or [] if m.get("status")]
    packs = [_member_pack(model, m, findings) for m in changed]
    packs.sort(key=lambda p: (-len(p["findings"]), -p["impact"], p["id"]))
    kept, left, size = [], [], 0
    for p in packs:
        chunk = json.dumps(p, ensure_ascii=False)
        if size + len(chunk) > budget and kept:
            left.append({"id": p["id"], "reason": "size budget"})
            continue
        kept.append(p)
        size += len(chunk)
    return {"goal": model.get("goal"), "findings": findings, "members": kept, "leftOut": left,
            "clusters": (model.get("clusters") or {}).get("clusters") if isinstance(model.get("clusters"), dict)
            else model.get("clusters")}


def review_markdown(pack: dict) -> str:
    out = ["# Review pack"]
    goal = pack.get("goal") or {}
    if goal.get("text") or goal.get("title"):
        out += ["", "## Goal", goal.get("title") or "", goal.get("text") or ""]
    findings = pack.get("findings") or []
    out += ["", f"## Findings ({len(findings)})"]
    if not findings:
        out.append("No rule findings.")
    for f in findings:
        out.append(f"- **{f['severity']}** `{f['rule']}`: {f['message']}")
        for e in f.get("evidence") or []:
            out.append(f"  - `{e}`")
    out += ["", "## Changed members"]
    for m in pack.get("members") or []:
        out.append("")
        out.append(f"### {m['status']} {m['name']}")
        out.append(f"id: `{m['id']}` · {m.get('file')}:{m.get('line')}")
        if m.get("sig"):
            out.append(f"signature: `{m['sig']}`")
        if m.get("entryPoints"):
            out.append("entry points: " + ", ".join(e.get("id") or "" for e in m["entryPoints"]))
        if m.get("callers"):
            out.append("callers: " + ", ".join(c.get("id") or "" for c in m["callers"][:12]))
        for p in m.get("publishes") or []:
            cons = ", ".join(c.get("name") or c.get("id") or "" for c in p.get("consumers") or [])
            out.append(f"publishes {p['message']}" + (f" → {cons}" if cons else " (no consumer)"))
        if m.get("diff"):
            out.append("```diff")
            out += m["diff"][:40]
            out.append("```")
        if m.get("findings"):
            out.append("findings: " + ", ".join(f["rule"] for f in m["findings"]))
    left = pack.get("leftOut") or []
    if left:
        out += ["", "## Left out (size budget)"]
        out += [f"- `{x['id']}` ({x['reason']})" for x in left]
    return "\n".join(out).strip() + "\n"
