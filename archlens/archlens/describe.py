"""Grouped pull-request description rendered from stored notes and groups. Never posts it."""
from __future__ import annotations

ORDER = ["goal", "supporting", "infra", "deps", "tests", "docs", "cleanup", "refactor", "unrelated"]
HEADING = {
    "goal": "Goal",
    "supporting": "Supporting work",
    "infra": "Infrastructure and configuration",
    "deps": "Dependencies",
    "tests": "Tests",
    "docs": "Docs",
    "cleanup": "Clean-ups",
    "refactor": "Refactors",
    "unrelated": "Unrelated (consider a separate PR)",
}


def _kind(group: dict) -> str:
    k = (group.get("kind") or "supporting").lower()
    if k in ("infra", "config"):
        return "infra"
    if k in ("cleanup", "refactor"):
        return k
    return k if k in HEADING else "supporting"


def describe_change(model: dict, notes: dict | None) -> str:
    notes = notes or {}
    goal = notes.get("goal") or (model.get("goal") or {}).get("text") or (model.get("meta") or {}).get("label") or ""
    groups = list(notes.get("groups") or [])
    clusters = model.get("clusters") or {}
    if isinstance(clusters, dict):
        clusters = clusters.get("clusters") or []
    by_id = {c["id"]: c for c in clusters}
    lines = ["# " + (notes.get("title") or (model.get("meta") or {}).get("label") or "Change"),
             "", "## Goal", goal or "_No goal text was stored._", ""]
    if notes.get("summary"):
        lines += [notes["summary"], ""]
    if not groups:
        lines += ["## Groups",
                  "No AI groups are stored yet. Deterministic clusters:", ""]
        for c in clusters:
            lines.append(f"- `{c['id']}` tags: {', '.join(c.get('tags') or []) or 'none'}; "
                         f"files: {', '.join(f['path'] for f in c.get('files') or [])}")
        lines.append("")
    grouped = {k: [] for k in ORDER}
    for g in groups:
        grouped.setdefault(_kind(g), []).append(g)
    notes_by_group: dict[str, list] = {}
    for n in notes.get("notes") or []:
        notes_by_group.setdefault(n.get("group") or "", []).append(n)
    for kind in ORDER:
        items = grouped.get(kind) or []
        if not items:
            continue
        lines.append(f"## {HEADING[kind]}")
        lines.append("")
        for g in items:
            mark = ""
            if g.get("suggestSplit") or g.get("fitsGoal") is False or kind == "unrelated":
                mark = " — consider a separate PR"
            fit = "fits the goal" if g.get("fitsGoal", True) else "does not fit the goal"
            lines.append(f"### {g.get('title') or g.get('id')}{mark}")
            lines.append(f"{g.get('summary') or ''} ({fit})".strip())
            if g.get("why"):
                lines.append(g["why"])
            files = []
            for cid in g.get("clusters") or []:
                files += [f["path"] for f in (by_id.get(cid) or {}).get("files") or []]
            if files:
                lines.append("Files: " + ", ".join(dict.fromkeys(files)))
            for n in notes_by_group.get(g.get("id") or "", []):
                lines.append(f"- {n.get('title')}: {n.get('text') or ''}")
                if n.get("before"):
                    lines.append(f"  Before: {n['before']}")
                if n.get("after"):
                    lines.append(f"  After: {n['after']}")
                for c in (n.get("code") or [])[:2]:
                    lines.append(f"  `{c}`")
                if n.get("kind") == "risk" and n.get("why"):
                    lines.append(f"  Risk: {n['why']}")
            lines.append("")
    leftover = [n for n in notes.get("notes") or [] if not n.get("group")]
    if leftover:
        lines += ["## Other notes", ""]
        for n in leftover:
            lines.append(f"- {n.get('title')}: {n.get('text') or ''}")
        lines.append("")
    lines += ["## Review checklist", "",
              "- [ ] The goal section matches the pull request title and commits",
              "- [ ] Every group that does not fit the goal is split or justified",
              "- [ ] Rule findings were confirmed or rejected against the code",
              "- [ ] Tests cover the goal path, including consumers and entry points",
              ""]
    return "\n".join(lines)
