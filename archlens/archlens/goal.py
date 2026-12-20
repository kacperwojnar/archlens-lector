"""The intent of a change: pull-request title and body, plus commit subjects and bodies.

`gh` is used when it is installed. Otherwise, for a GitHub remote, the public REST API is tried
without a token. The network call is optional and any failure is ignored: commit messages from
`git log base..head` are always available for branch, range and pull-request scopes.
"""
from __future__ import annotations

from .gitscope import Scope, git_text, _pr_meta


def pr_metadata(root: str, number: int, remote: str = "", network: bool = True) -> dict:
    return _pr_meta(root, number, remote, network=network)


def commit_messages(root: str, base: str | None, head: str | None) -> list[dict]:
    if not base:
        return []
    spec = f"{base}..{head}" if head and head not in ("working tree", "index") else f"{base}..HEAD"
    raw = git_text(root, "log", "--format=%H%x1f%s%x1f%b%x1e", spec, check=False)
    out = []
    for rec in raw.split("\x1e"):
        rec = rec.strip()
        if not rec:
            continue
        parts = rec.split("\x1f")
        if len(parts) < 2:
            continue
        out.append({"sha": parts[0][:12], "subject": parts[1].strip(),
                    "body": (parts[2] if len(parts) > 2 else "").strip()})
    return out


def change_goal(root: str, scope: Scope, remote: str = "", network: bool = True) -> dict:
    info = dict(scope.info or {})
    title = info.get("title") or ""
    body = info.get("body") or ""
    source = []
    if scope.kind == "pr" and info.get("pr"):
        meta = pr_metadata(root, int(info["pr"]), remote, network=network)
        title = title or meta.get("title") or ""
        body = body or meta.get("body") or ""
        if title:
            source.append("pull request")
        info.update({k: meta.get(k) for k in ("title", "url", "baseRefName") if meta.get(k)})
    base = info.get("baseSha") or info.get("base")
    head = info.get("headSha") or (None if info.get("head") in ("working tree", "index") else info.get("head"))
    if scope.kind == "worktree":
        commits = []
    elif scope.kind == "staged":
        commits = []
    else:
        commits = commit_messages(root, str(base) if base else None, str(head) if head else None)
        if commits:
            source.append("commits")
    lines = []
    if title:
        lines.append(title)
    if body:
        lines.append(body.strip())
    for c in commits:
        lines.append(c["subject"] + (("\n" + c["body"]) if c["body"] else ""))
    text = "\n\n".join(x for x in lines if x).strip()
    if not text and scope.kind in ("worktree", "staged"):
        text = scope.label
    return {"title": title, "body": body, "commits": commits, "text": text,
            "source": source or (["scope"] if text else [])}


def goal_digest(goal: dict | None) -> str:
    if not goal or not (goal.get("text") or goal.get("title")):
        return ""
    out = ["## Goal of the change"]
    if goal.get("title"):
        out.append(goal["title"])
    if goal.get("body"):
        out.append(goal["body"].strip())
    for c in goal.get("commits") or []:
        out.append(f"- {c['sha']} {c['subject']}")
        if c.get("body"):
            out.append("  " + c["body"].replace("\n", "\n  "))
    if not goal.get("title") and not goal.get("commits") and goal.get("text"):
        out.append(goal["text"])
    return "\n".join(out)
