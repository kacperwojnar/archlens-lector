"""A short explanation of a change, for a person or a chat.

The brief is built from the model, the stored notes and the rule findings. It is not a free-form
monologue: goal, what is possible now, the steps in order, work that does not fit, and what to watch.
When notes are missing, the brief says so and lists the clusters instead of inventing an explanation.
"""
from __future__ import annotations

import re

from .notes import member_diff
from .query import callers, consumers, find, impact, member_info, overview, publishers, type_info

CHANGE_ASK = re.compile(
    r"\b(explain (this |the )?change|what changed|what does this change|summarize (this |the )?change)\b"
    r"|(explain|describe|summarize|what|which|kind|kinds|jakie|wyjaśnij|wyjasnij).{0,48}(change|changes|changed|zmian)",
    re.I)
OVERVIEW_ASK = re.compile(
    r"\b(architecture|overview|modules|how (is|does) (this|the) (app|system|repo)|architektur\w*)\b",
    re.I)
NAME_ASK = re.compile(r"\b([A-Z][A-Za-z0-9]+(?:\.[A-Za-z_][\w]*)*)\b")
CONSUME_ASK = re.compile(r"\b(?:who consumes|consumers of|who handles)\s+([A-Za-z_][\w.]*)", re.I)
IMPACT_ASK = re.compile(r"\b(?:what breaks if i change|impact of|who depends on)\s+([A-Za-z_][\w.:/ -]*)", re.I)
CALL_ASK = re.compile(r"\b(?:who calls|callers of)\s+([A-Za-z_][\w.:/ -]*)", re.I)


def _goal(model: dict) -> str:
    notes = model.get("notes") or {}
    if notes.get("goal"):
        return str(notes["goal"]).strip()
    goal = model.get("goal") or {}
    return str(goal.get("title") or goal.get("text") or (model.get("meta") or {}).get("label") or "").strip()


def _short(text: str, limit: int = 180) -> str:
    text = " ".join(str(text or "").split())
    if len(text) <= limit:
        return text
    cut = text[:limit].rsplit(" ", 1)[0]
    return (cut or text[:limit]).rstrip(".,;") + "."


def _picture(step: dict) -> str:
    blob = " ".join([step.get("title") or "", step.get("text") or "", step.get("why") or ""]).lower()
    if step.get("before") and step.get("after"):
        if any(word in blob for word in ("risk", "watch", "missing", "without")):
            return "risk-line"
        return "before-after"
    if "migrat" in blob:
        return "missing-migration"
    if "test" in blob:
        return "covering-test"
    if any(word in blob for word in ("consumer", "message", "publish")):
        return "message-consumer"
    if any(word in blob for word in ("status", "state")):
        return "state-change"
    if any(word in blob for word in ("risk", "watch")):
        return "risk-line"
    return "request-path"


def _changed_text(model: dict) -> str:
    parts = []
    for member in model.get("members") or []:
        if not member.get("status"):
            continue
        parts.append(member.get("name") or "")
        parts.extend(member_diff(member, model) or [])
    for text in (model.get("text") or {}).values():
        if text:
            parts.append(text)
    for change in model.get("otherChanges") or []:
        parts.append(change.get("path") or "")
    return "\n".join(parts)


def check_brief(model: dict, brief: dict) -> list[str]:
    """Problems that make a brief unsafe to treat as an explanation."""
    problems = []
    blob = _changed_text(model)
    seen = set()
    for step in brief.get("steps") or []:
        title = (step.get("title") or "").strip().lower()
        key = (title, tuple(step.get("targets") or []))
        if title and key in seen:
            problems.append(f"Step {step.get('n')} repeats the previous step.")
        if title:
            seen.add(key)
        code = str(step.get("code") or "").strip().lstrip("+-").strip()
        if brief.get("explained") and not code:
            problems.append(f"Step {step.get('n')} has no cited line.")
        elif code and code not in blob:
            problems.append(f"Step {step.get('n')} cites a line that is not in this change.")
        if not step.get("picture"):
            step["picture"] = _picture(step)
        step["checked"] = not any(p.startswith(f"Step {step.get('n')} ") for p in problems)
    return problems


def _first_added(model: dict, member: dict) -> str:
    for line in member_diff(member, model) or []:
        if line.startswith("+") and line[1:].strip():
            return line.strip()
    return ""


def _state_words(status: str | None) -> tuple[str, str]:
    if status == "added":
        return "This place was not in the previous version.", "This place is new."
    if status == "removed":
        return "This place was in the previous version.", "This place is gone."
    return "This place already existed.", "The code of this place changed."


def walk_change(model: dict) -> list[dict]:
    """A reading path through the change, taken from calls and messages in the model."""
    members = {m["id"]: m for m in model.get("members") or []}
    types = {t["id"]: t for t in model.get("types") or []}
    consumers: dict[str, list[str]] = {}
    for typ in types.values():
        for msg, _ in typ.get("consumes") or []:
            consumers.setdefault(msg, []).append(typ["id"])
    changed = [m for m in members.values() if m.get("status")]
    starts = [m for m in changed if m.get("kind") == "endpoint" or m.get("ep")]
    if not starts:
        starts = [m for m in changed if m.get("kind") in ("method", "function", "endpoint")]
    steps: list[dict] = []
    seen: set[str] = set()

    def add(member: dict, title: str, text: str, picture: str) -> None:
        if member["id"] in seen or len(steps) >= 8:
            return
        seen.add(member["id"])
        before, after = _state_words(member.get("status"))
        steps.append({
            "n": len(steps) + 1,
            "title": _short(title, 80),
            "text": _short(text),
            "before": before,
            "after": after,
            "code": _first_added(model, member),
            "why": "",
            "group": "",
            "targets": [member["id"]],
            "picture": picture,
        })

    followed: set[str] = set()

    def follow(member: dict) -> None:
        if member["id"] in followed or len(steps) >= 8:  # methods can call themselves, or each other in a circle
            return
        followed.add(member["id"])
        for call in member.get("calls") or []:
            callee = members.get(call[4]) if len(call) > 4 else None
            if callee and callee.get("status"):
                add(callee, callee.get("name") or "Changed method",
                    f"{member.get('name')} calls {callee.get('name')}.", "request-path")
                follow(callee)
        for msg, _ in member.get("pub") or []:
            for type_id in consumers.get(msg, []):
                typ = types.get(type_id) or {}
                handler = None
                for mid in typ.get("members") or []:
                    candidate = members.get(mid)
                    if candidate and candidate.get("name") in ("Consume", "ConsumeAsync", "Handle", "HandleAsync"):
                        handler = candidate
                        break
                if handler is None:
                    handler = next((members[mid] for mid in typ.get("members") or [] if mid in members), None)
                if handler:
                    add(handler, typ.get("name") or msg,
                        f"{member.get('name')} publishes {msg}, and {typ.get('name')} handles it.",
                        "message-consumer")

    for start in starts:
        route = ""
        if start.get("ep"):
            route = " ".join(f"{verb} {path}" for verb, path in start["ep"])
        add(start, route or start.get("name") or "Entry",
            f"The change starts at {route or start.get('name')}.", "request-path")
        follow(start)
    leftover = [m for m in changed if m["id"] not in seen and m.get("kind") not in ("field", "property")]
    if leftover and len(steps) < 8:
        names = ", ".join(m.get("name") or "member" for m in leftover[:4])
        if len(leftover) > 4:
            names += f" and {len(leftover) - 4} more"
        tests = all("test" in ((types.get(m.get("t") or "") or {}).get("file") or "").lower() for m in leftover)
        before, after = "These places were not part of the entry path.", "They changed in the same change."
        steps.append({
            "n": len(steps) + 1,
            "title": "Also changed",
            "text": f"Also changed: {names}.",
            "before": before,
            "after": after,
            "code": _first_added(model, leftover[0]),
            "why": "",
            "group": "",
            "targets": [m["id"] for m in leftover[:4]],
            "picture": "covering-test" if tests else "before-after",
        })
    return steps


def change_brief(model: dict) -> dict:
    notes = model.get("notes") if isinstance(model.get("notes"), dict) else {}
    explained = bool(notes and notes.get("notes") and not notes.get("stale"))
    steps = []
    walked = False
    if explained:
        for i, note in enumerate(notes.get("notes") or [], 1):
            code = [c for c in (note.get("code") or []) if str(c).strip()][:1]
            steps.append({
                "n": i,
                "title": _short(note.get("title") or f"Step {i}", 80),
                "text": _short(note.get("text") or ""),
                "before": _short(note.get("before") or ""),
                "after": _short(note.get("after") or ""),
                "code": code[0] if code else "",
                "why": _short(note.get("why") or "", 140),
                "group": note.get("group") or "",
                "targets": list(note.get("targets") or []),
            })
    else:
        steps = walk_change(model)
        walked = bool(steps)
        if not steps:
            clusters = model.get("clusters") or {}
            if isinstance(clusters, dict):
                clusters = clusters.get("clusters") or []
            for i, cluster in enumerate(clusters, 1):
                files = ", ".join(f.get("path") or "" for f in (cluster.get("files") or [])[:3])
                tags = ", ".join(cluster.get("tags") or []) or "change"
                steps.append({
                    "n": i,
                    "title": f"Cluster {cluster.get('id') or i}: {tags}",
                    "text": f"{len(cluster.get('nodes') or [])} change(s) in {files or 'changed files'}.",
                    "before": "", "after": "", "code": "", "why": "", "group": "",
                })
    groups = notes.get("groups") if explained else []
    split = []
    for group in groups or []:
        if group.get("fitsGoal") is False or group.get("suggestSplit") or group.get("kind") == "unrelated":
            split.append({
                "title": group.get("title") or group.get("id") or "Unrelated work",
                "why": _short(group.get("why") or group.get("summary") or "This does not serve the goal."),
            })
    watch = []
    for finding in model.get("findings") or []:
        evidence = (finding.get("evidence") or [""])[0]
        watch.append({
            "severity": finding.get("severity") or "medium",
            "text": _short(finding.get("message") or finding.get("rule") or ""),
            "evidence": evidence,
        })
    outcome = ""
    if explained:
        outcome = _short(notes.get("summary") or notes.get("goal") or "")
    elif walked:
        outcome = _short(" ".join(step["text"] for step in steps[:3]))
    brief = {
        "goal": _goal(model),
        "explained": explained,
        "walked": walked,
        "outcome": outcome,
        "steps": steps[:8],
        "moreSteps": max(0, len(steps) - 8),
        "split": split,
        "watch": watch[:6],
        "moreWatch": max(0, len(watch) - 6),
        "problems": [],
    }
    brief["problems"] = check_brief(model, brief)
    brief["checked"] = not brief["problems"]
    if brief["explained"] and brief["problems"]:
        brief = repair_brief(model, brief)
    return brief


def _cited(code: str) -> str:
    return str(code or "").strip().lstrip("+-").strip()


def _line_from_targets(model: dict, targets: list) -> str:
    members = model.get("members") or []
    for target in targets or []:
        needle = str(target).lower()
        for member in members:
            if not member.get("status"):
                continue
            labels = {str(member.get("id") or "").lower(), str(member.get("name") or "").lower()}
            if needle not in labels and not any(needle.endswith(label) for label in labels if label):
                continue
            for line in member_diff(member, model) or []:
                if line.startswith("+") and line[1:].strip():
                    return line.strip()
    return ""


def repair_brief(model: dict, brief: dict) -> dict:
    """Drop a repeated step and replace a cited line that is not in the change."""
    blob = _changed_text(model)
    kept, seen = [], set()
    for step in brief.get("steps") or []:
        title = (step.get("title") or "").strip().lower()
        if title and title in seen:
            continue
        if title:
            seen.add(title)
        code = _cited(step.get("code") or "")
        if not code or code not in blob:
            found = _line_from_targets(model, step.get("targets") or [])
            step = {**step, "code": found}
        kept.append(step)
    for i, step in enumerate(kept, 1):
        step["n"] = i
    brief["steps"] = kept
    brief["problems"] = check_brief(model, brief)
    brief["checked"] = not brief["problems"]
    brief["repaired"] = True
    return brief


def brief_markdown(brief: dict) -> str:
    lines = ["# What this change does", ""]
    lines.append(brief.get("goal") or "No goal text is available yet.")
    lines.append("")
    if brief.get("outcome"):
        lines += ["## Now", brief["outcome"], ""]
    elif not brief.get("explained"):
        lines += ["## Now",
                  "This is a list of the changed pieces, not an explanation yet. "
                  "The notes for this change have not been written.", ""]
    lines.append("## In order")
    if not brief.get("steps"):
        lines.append("Nothing changed in this scope.")
    for step in brief.get("steps") or []:
        lines.append(f"{step['n']}. {step['title']}")
        if step.get("text"):
            lines.append(f"   {step['text']}")
        if step.get("before") or step.get("after"):
            if step.get("before"):
                lines.append(f"   Before: {step['before']}")
            if step.get("after"):
                lines.append(f"   After: {step['after']}")
        if step.get("code"):
            lines.append(f"   `{step['code']}`")
        if step.get("picture"):
            lines.append(f"   Picture: {step['picture']}")
    if brief.get("moreSteps"):
        lines.append(f"{brief['moreSteps']} more step(s) are on the map.")
    if brief.get("split"):
        lines += ["", "## Does not fit the goal"]
        for item in brief["split"]:
            lines.append(f"- {item['title']}: {item['why']}")
    if brief.get("watch"):
        lines += ["", "## Watch"]
        for item in brief["watch"]:
            line = f"- {item['text']}"
            if item.get("evidence"):
                line += f" ({item['evidence']})"
            lines.append(line)
        if brief.get("moreWatch"):
            lines.append(f"- {brief['moreWatch']} more finding(s) are in the review pack.")
    if brief.get("problems"):
        lines += ["", "## Check"]
        lines += [f"- {problem}" for problem in brief["problems"]]
    lines += ["", "Open the map for the code, or Lector for the narrated lesson."]
    return "\n".join(lines).strip() + "\n"


def _subject(text: str) -> str:
    return text.strip().strip("?.!").split()[0] if text.strip() else ""


def _names(items: list[dict], key: str = "name") -> str:
    names = []
    for item in items:
        name = item.get(key) or item.get("id") or ""
        if name and name not in names:
            names.append(name)
    return ", ".join(names[:8])


def change_answer(model: dict) -> str:
    """A few sentences about the current change, taken from the notes or the walked steps."""
    brief = change_brief(model)
    lines = []
    if brief.get("goal"):
        lines.append(brief["goal"])
    outcome = brief.get("outcome") or ""
    if outcome and outcome != brief.get("goal"):
        lines.append(outcome)
    elif not brief.get("explained") and not brief.get("walked"):
        lines.append("The notes for this change are not written yet.")
    for step in brief.get("steps") or []:
        bit = f"{step['n']}. {step['title']}."
        if step.get("text") and step["text"].rstrip(".") != step["title"].rstrip("."):
            bit += " " + step["text"]
        lines.append(bit)
    if brief.get("moreSteps"):
        lines.append(f"{brief['moreSteps']} more step(s) are on the map.")
    groups = ((model.get("notes") or {}).get("groups") or []) if brief.get("explained") else []
    extra = [g.get("title") or g.get("id") for g in groups if g.get("kind") in ("tests", "infra", "unrelated")]
    extra = [name for name in extra if name]
    if extra:
        lines.append("Also in this change: " + ", ".join(extra) + ".")
    return "\n".join(lines).strip()


def overview_answer(model: dict) -> str:
    view = overview(model)
    modules = ", ".join(m.get("name") or m.get("id") or "" for m in view.get("modules") or [] if not m.get("test"))
    entries = []
    for item in view.get("entryPoints") or []:
        routes = item.get("routes") or item.get("ep") or []
        label = " ".join(f"{verb} {path}" for verb, path in routes) if routes else (item.get("name") or "")
        if label and label not in entries:
            entries.append(label)
    messages = ", ".join(view.get("messages") or [])
    lines = []
    if modules:
        lines.append("Modules: " + modules + ".")
    if entries:
        lines.append("Entry points: " + ", ".join(entries[:8]) + ".")
    if messages:
        lines.append("Messages: " + messages + ".")
    return "\n".join(lines) or "This model has no modules yet."


def _named(model: dict, question: str) -> dict | None:
    skip = {"What", "Who", "How", "Why", "When", "Where", "Which", "Could", "Can", "Does", "The", "This", "That"}
    names = [name for name in NAME_ASK.findall(question) if name not in skip]
    for name in names:
        found = consumers(model, name)
        if found.get("consumers"):
            who = _names(found.get("consumers") or [])
            pubs = _names(publishers(model, found.get("message") or name).get("publishers") or [])
            text = f"{found['message']} is consumed by {who}."
            if pubs:
                text = f"{pubs} publishes {found['message']}. " + text
            return {"answer": text, "kind": "consumers"}
        hit = find(model, name)
        hits = hit.get("hits") or []
        exact = [h for h in hits if (h.get("name") or "").lower() == name.lower()]
        chosen = exact or hits
        if not chosen:
            continue
        item = chosen[0]
        if item.get("match") == "member" or item.get("kind") in ("method", "function", "endpoint"):
            info = member_info(model, item["id"], code=False)
            bits = [f"{info.get('typeName') or ''}.{info.get('name')}".strip(".")]
            if info.get("status"):
                bits.append(f"This member is {info['status']}.")
            callers_ = _names(info.get("callers") or [])
            if callers_:
                bits.append(f"Called by {callers_}.")
            pubs = ", ".join(p[0] for p in info.get("publishes") or [])
            if pubs:
                bits.append(f"Publishes {pubs}.")
            routes = " ".join(f"{verb} {path}" for verb, path in info.get("endpoints") or [])
            if routes:
                bits.append(routes + ".")
            return {"answer": " ".join(bits), "kind": "member"}
        info = type_info(model, item["id"])
        bits = [info.get("name") or name]
        if info.get("status"):
            bits.append(f"This type is {info['status']}.")
        members = _names(info.get("members") or [])
        if members:
            bits.append("Members: " + members + ".")
        consumes = ", ".join(msg for msg, _ in info.get("consumes") or [])
        if consumes:
            bits.append("Consumes " + consumes + ".")
        return {"answer": " ".join(bits), "kind": "type"}
    return None


def answer_question(model: dict, question: str) -> dict | None:
    """Answer a question from the model. Return None when the model has no matching fact."""
    q = (question or "").strip()
    if not q:
        return None
    if CHANGE_ASK.search(q):
        return {"answer": change_answer(model), "kind": "change"}
    match = CONSUME_ASK.search(q)
    if match:
        found = consumers(model, match.group(1))
        names = _names(found.get("consumers") or [])
        if not names:
            return {"answer": f"No consumer of {found.get('message') or match.group(1)} is in this model.",
                    "kind": "consumers"}
        return {"answer": f"{found['message']} is consumed by {names}.", "kind": "consumers"}
    match = IMPACT_ASK.search(q)
    if match:
        subject = _subject(match.group(1))
        hit = find(model, subject)
        target = (hit.get("hits") or [{}])[0].get("id")
        if not target:
            return {"answer": f"Nothing in this model matches {subject}.", "kind": "impact"}
        result = impact(model, target)
        deps = _names(result.get("dependents") or [])
        entries = _names(result.get("entryPoints") or [])
        text = f"Changing {subject} reaches {deps or 'no other member'}."
        if entries:
            text += f" Entry points: {entries}."
        return {"answer": text, "kind": "impact"}
    match = CALL_ASK.search(q)
    if match:
        subject = _subject(match.group(1))
        hit = find(model, subject)
        target = (hit.get("hits") or [{}])[0].get("id")
        if not target:
            return {"answer": f"Nothing in this model matches {subject}.", "kind": "callers"}
        result = callers(model, target, depth=1)
        names = _names(result.get("callers") or [])
        return {"answer": f"{subject} is called by {names or 'nobody in this model'}.", "kind": "callers"}
    if OVERVIEW_ASK.search(q):
        return {"answer": overview_answer(model), "kind": "overview"}
    named = _named(model, q)
    if named:
        return named
    return None
