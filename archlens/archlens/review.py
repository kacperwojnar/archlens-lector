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


def _label(item: dict) -> str:
    return item.get("name") or item.get("id") or ""


def review_markdown(pack: dict) -> str:
    out = ["# Review this change"]
    goal = pack.get("goal") or {}
    if goal.get("text") or goal.get("title"):
        out += ["", "## Goal", goal.get("title") or goal.get("text") or ""]
        if goal.get("title") and goal.get("text") and goal.get("text") != goal.get("title"):
            out.append(goal["text"])
    clusters = pack.get("clusters") or []
    if isinstance(clusters, dict):
        clusters = clusters.get("clusters") or []
    if clusters:
        out += ["", "## Pieces of the change"]
        for cluster in clusters:
            tags = ", ".join(cluster.get("tags") or []) or "change"
            files = ", ".join(f.get("path") or "" for f in (cluster.get("files") or [])[:4])
            out.append(f"- {cluster.get('id')}: {tags}. {files}")
    findings = pack.get("findings") or []
    out += ["", f"## Watch first ({len(findings)})"]
    if not findings:
        out.append("No rule finding. Still read the changed path below.")
    for f in findings:
        out.append(f"- {f['message']}")
        out.append(f"  Check: {f['severity']}.")
        for e in (f.get("evidence") or [])[:2]:
            out.append(f"  Evidence: `{e}`")
    out += ["", "## Changed places, widest effect first"]
    for m in pack.get("members") or []:
        out.append("")
        out.append(f"### {m['name']} ({m['status']})")
        out.append(f"{m.get('file')}:{m.get('line')}")
        if m.get("sig"):
            out.append(f"Signature: `{m['sig']}`")
        if m.get("entryPoints"):
            out.append("Reached from: " + ", ".join(_label(e) for e in m["entryPoints"][:6]))
        if m.get("callers"):
            out.append("Called by: " + ", ".join(_label(c) for c in m["callers"][:8]))
        for p in m.get("publishes") or []:
            cons = ", ".join(_label(c) for c in p.get("consumers") or [])
            out.append(f"Publishes {p['message']}" + (f", consumed by {cons}" if cons else ", with no consumer"))
        if m.get("findings"):
            out.append("Watch: " + "; ".join(f.get("message") or f.get("rule") or "" for f in m["findings"]))
        if m.get("diff"):
            out.append("```diff")
            out += m["diff"][:24]
            out.append("```")
    left = pack.get("leftOut") or []
    if left:
        out += ["", "## Left out to keep this readable"]
        out += [f"- {x['id']}" for x in left]
    return "\n".join(out).strip() + "\n"
