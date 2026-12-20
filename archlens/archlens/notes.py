"""Notes an AI reviewer draws on the map, and the digest it reads to write them.

The digest is a compact, plain-text account of a change set: every changed type and member with its diff, what
the changed code calls, which messages it publishes and who consumes them, and which unchanged code calls into it.
An AI (Claude Code, or the API) reads it and answers with notes: short "here, this, because" annotations, each
pinned to types or members, plus links that tell the story in order. The viewer draws them by hand over the map.

Notes live in the repository's git directory, so they never show up as a change, and they remember a fingerprint
of the change set they describe, so the viewer can say when the code has moved on since they were written.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import time

from .gitscope import git_text

NOTES_FORMAT = """{
  "lang": "language of the notes as a BCP 47 code, e.g. en",
  "title": "name of the change in a few words",
  "summary": "two or three sentences: what the change does, and how the notes are ordered",
  "notes": [
    {
      "id": "n1",
      "targets": ["type or member id from the digest, or Type / Type.member"],
      "title": "what changed here, in plain words, at most 8 words",
      "text": "what a person can do now, one sentence",
      "before": "what this place did before, one sentence",
      "after": "what this place does now, one sentence",
      "code": ["+ the one changed line that shows it best"],
      "why": "why it is needed, or what to watch out for, one sentence",
      "kind": "feature | flow | refactor | risk | info"
    }
  ],
  "links": [{"from": "n1", "to": "n2", "label": "how step 1 leads to step 2"}],
  "goal": "what the change sets out to do, one sentence",
  "groups": [{
    "id": "g1",
    "title": "short name of this group",
    "kind": "goal | supporting | refactor | unrelated | infra | tests | docs | deps | cleanup",
    "fitsGoal": true,
    "summary": "what this group changes",
    "clusters": ["c1"],
    "targets": ["type or member ids"],
    "suggestSplit": false,
    "why": "why it belongs here, or why it should be its own PR"
  }]
}

Every note may also carry an optional "group": "g1". Old notes without goal or groups still load."""


def scope_key(kind: str, pr=None, base=None, head=None) -> str:
    if kind == "pr":
        key = f"pr-{pr}"
    elif kind == "range":
        key = f"range-{base}-{head or 'worktree'}"
    elif kind == "branch":
        key = f"branch-{base or 'default'}"
    else:
        key = kind
    return re.sub(r"[^A-Za-z0-9._-]+", "_", key)


def notes_path(root: str, key: str) -> str | None:
    git_dir = git_text(root, "rev-parse", "--absolute-git-dir", check=False)
    if not git_dir:
        return None
    return os.path.join(git_dir, "archlens", f"notes-{key}.json")


def fingerprint(model: dict) -> str:
    """Changes whenever a changed symbol appears, disappears or its diff changes."""
    items = []
    for t in model.get("types", []):
        if t.get("status"):
            items.append(["t", t["id"], t["status"]])
    for m in model.get("members", []):
        if m.get("status"):
            items.append(["m", m["id"], m["status"], m.get("diff") or [m.get("line"), m.get("end")]])
    items.sort(key=lambda x: (x[0], x[1]))
    return hashlib.sha1(json.dumps(items, ensure_ascii=False).encode("utf-8")).hexdigest()[:16]


def load_notes(root: str, key: str, model: dict) -> dict | None:
    path = notes_path(root, key)
    if not path or not os.path.isfile(path):
        return None
    try:
        with open(path, encoding="utf-8") as fh:
            notes = json.load(fh)
    except (OSError, ValueError):
        return None
    notes["stale"] = notes.get("fingerprint") != fingerprint(model)
    return notes


def save_notes(root: str, key: str, model: dict, notes: dict) -> str:
    path = notes_path(root, key)
    if not path:
        raise RuntimeError("notes need a git repository")
    if not isinstance(notes.get("notes"), list):
        raise ValueError("notes JSON needs a 'notes' list")
    if "groups" in notes and notes["groups"] is not None and not isinstance(notes.get("groups"), list):
        raise ValueError("notes JSON 'groups' must be a list")
    notes = {**notes, "fingerprint": fingerprint(model)}
    notes.pop("stale", None)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(notes, fh, ensure_ascii=False, indent=2)
    return path


def clear_notes(root: str, key: str) -> bool:
    path = notes_path(root, key)
    if path and os.path.isfile(path):
        os.remove(path)
        return True
    return False


# --- digest --------------------------------------------------------------------------------------------------
def _lines(texts: dict, file: str | None, start: int, end: int) -> list[str]:
    text = texts.get(file or "")
    return text.split("\n")[start - 1 : end] if text else []


def member_diff(m: dict, model: dict, limit: int = 60) -> list[str]:
    head = model.get("text", {})
    base = model.get("baseText", {})
    out: list[str] = []
    if m.get("status") == "modified" and m.get("diff"):
        b = _lines(base, m.get("baseFile"), m["baseLine"], m["baseEnd"])
        h = _lines(head, m["file"], m["line"], m["end"])
        for tag, i1, i2, j1, j2 in m["diff"]:
            if tag == "e":
                same = h[j1:j2]
                if len(same) > 4:
                    out += ["  " + x for x in same[:2]] + [f"  … {len(same) - 4} unchanged lines"] + ["  " + x for x in same[-2:]]
                else:
                    out += ["  " + x for x in same]
                continue
            out += ["- " + x for x in b[i1:i2]]
            out += ["+ " + x for x in h[j1:j2]]
    elif m.get("status") == "added":
        out = ["+ " + x for x in _lines(head, m["file"], m["line"], m["end"])]
    elif m.get("status") == "removed":
        out = ["- " + x for x in _lines(base, m.get("baseFile"), m["baseLine"], m["baseEnd"])]
    if len(out) > limit:
        out = out[:limit] + [f"… {len(out) - limit} more lines"]
    return out


def digest(model: dict) -> str:
    from .categorize import cluster_changes, clusters_digest
    from .goal import goal_digest

    types = {t["id"]: t for t in model["types"]}
    members = {m["id"]: m for m in model["members"]}
    modules = {m["id"]: m for m in model["modules"]}

    def name(tid: str) -> str:
        t = types.get(tid)
        return (t["name"] if t else tid) if not (t and t.get("synthetic")) else t["name"]

    def mname(mid: str) -> str:
        m = members.get(mid)
        return f"{name(m['t'])}.{m['name']}" if m else mid

    callers: dict[str, list[str]] = {}
    consumers: dict[str, list[str]] = {}
    for m in model["members"]:
        for c in m.get("calls") or []:
            if c[4]:
                callers.setdefault(c[4], []).append(m["id"])
    for t in model["types"]:
        for msg, _ in t.get("consumes") or []:
            consumers.setdefault(msg, []).append(t["id"])

    meta, s = model["meta"], model.get("summary") or {}
    out = [f"# Change digest: {meta.get('label')}",
           f"repository {meta.get('repo')}, {meta.get('baseLabel')} -> {meta.get('headLabel')}"]
    if s:
        out.append(f"{s['files']} files (+{s['adds']} -{s['dels']}); types +{s['types']['added']} ~{s['types']['modified']} "
                   f"-{s['types']['removed']}; members +{s['members']['added']} ~{s['members']['modified']} -{s['members']['removed']}")
    goal_text = goal_digest(model.get("goal"))
    if goal_text:
        out.append("")
        out.append(goal_text)
    clustered = model.get("clusters") or cluster_changes(model)
    out.append("")
    out.append(clusters_digest(clustered if isinstance(clustered, dict) else {"clusters": clustered}))
    out.append("")
    out.append("## How to explain this change")
    out.append("Write for a person who has not read the diff. One idea per note. Order the notes along the flow:")
    out.append("entry point, then the effect, then risks, then short clean-ups. Each note says what is possible now,")
    out.append("what was true before, what is true after, and the one line that proves it. Do not repeat the same fact")
    out.append("in the title, the text and the why. Do not open with a history of the files.")
    out.append("")
    changed = [t for t in model["types"] if t.get("status")]
    if not changed:
        out.append("No source symbols changed.")
    for t in changed:
        mod = modules.get(t["module"], {})
        out.append(f"## {t['status'].upper()} {t['kind']} {t['name']}")
        out.append(f"id: {t['id']} | module: {mod.get('name', t['module'])} | {t['file']}:{t['line']}")
        if t.get("movedFrom"):
            out.append(f"moved from {t['movedFrom']}")
        if t.get("doc"):
            out.append(f"doc: {t['doc']}")
        if t.get("stereo"):
            out.append("roles: " + ", ".join(t["stereo"]))
        if t.get("consumes"):
            out.append("consumes: " + ", ".join(c[0] for c in t["consumes"]))
        for mid in t["members"]:
            m = members[mid]
            if not m.get("status"):
                continue
            out.append("")
            out.append(f"### {m['status']} {m['kind']} {m['name']}" + (" (signature changed)" if m.get("renamedFrom") else ""))
            out.append(f"id: {m['id']}")
            if m.get("sig") and m["kind"] != "endpoint":
                out.append(f"signature: {m['sig']}")
            facts = []
            resolved = [c for c in m.get("calls") or [] if c[4]]
            if resolved:
                facts.append("calls " + ", ".join(dict.fromkeys(
                    mname(c[4]) + (f" [{members[c[4]]['status']}]" if members.get(c[4], {}).get("status") else "") for c in resolved)))
            for msg, _ in m.get("pub") or []:
                cons = consumers.get(msg, [])
                facts.append(f"publishes {msg}" + (" -> consumed by " + ", ".join(name(c) for c in cons) if cons else ""))
            who = [x for x in callers.get(mid, []) if members.get(x)]
            if who:
                facts.append("called by " + ", ".join(dict.fromkeys(mname(x) for x in who)))
            out += facts
            diff = member_diff(m, model)
            if diff:
                out.append("```diff")
                out += diff
                out.append("```")
        out.append("")
    other = model.get("otherChanges") or []
    if other:
        out.append("## Other changed files (no code symbols)")
        out += [f"- {o['status']} {o['path']} (+{o['adds']} -{o['dels']})" for o in other]
        out.append("")
    out.append("## Write notes")
    out.append("Explain this change to a reviewer in the order above. First name the goal in one sentence and split "
               "the clusters into groups: which serve the goal, which support it, and which should be their own PR. "
               "Then write notes pinned to a place on the architecture map. Each note has a short title, one sentence "
               "of what is possible now, before, after, one proof line, and why. Name its group. Targets must be ids "
               "from this digest (or Type / Type.member). Answer with JSON only:")
    out.append(NOTES_FORMAT)
    return "\n".join(out)


# --- outbox: packs picked on the map, waiting for Lector ---------------------------------------------------
# One fixed folder for every repository, so Lector's desktop app can watch it: it moves each pack it takes to
# outbox/sent and starts the lesson. Without the app, /to-lector in Claude Code sends them through Lector's inbox.
def outbox_dir(root: str | None = None) -> str:
    return os.environ.get("ARCHLENS_OUTBOX") or os.path.join(os.path.expanduser("~"), ".archlens", "outbox")


def outbox_add(root: str | None, item: dict) -> str:
    d = outbox_dir()
    os.makedirs(d, exist_ok=True)
    name = time.strftime("%Y%m%d-%H%M%S") + "-" + hashlib.sha1(json.dumps(item, sort_keys=True).encode()).hexdigest()[:6]
    tmp = os.path.join(d, name + ".tmp")
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump({**item, "id": name}, fh, ensure_ascii=False)
    os.replace(tmp, os.path.join(d, name + ".json"))  # the watcher never sees a half-written pack
    return name


def outbox_pending(name: str) -> bool:
    return os.path.isfile(os.path.join(outbox_dir(), re.sub(r"[^A-Za-z0-9._-]", "", name) + ".json"))


def outbox_list(root: str | None = None) -> list[dict]:
    d, out = outbox_dir(), []
    for f in sorted(os.listdir(d)) if os.path.isdir(d) else []:
        if not f.endswith(".json"):
            continue
        try:
            with open(os.path.join(d, f), encoding="utf-8") as fh:
                out.append(json.load(fh))
        except (OSError, ValueError):
            pass
    return out


def outbox_remove(root: str | None, ids: list[str]) -> int:
    """Moves sent packs to outbox/sent, as the Lector app does, rather than deleting them."""
    d, n = outbox_dir(), 0
    for i in ids:
        path = os.path.join(d, re.sub(r"[^A-Za-z0-9._-]", "", i) + ".json")
        if os.path.isfile(path):
            os.makedirs(os.path.join(d, "sent"), exist_ok=True)
            os.replace(path, os.path.join(d, "sent", os.path.basename(path)))
            n += 1
    return n
