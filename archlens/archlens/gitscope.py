"""Snapshots of a repository (working tree, index, any commit) and the change scopes built from them.

A scope is a pair of snapshots plus the list of files that differ between them:

    none      the working tree alone, no change overlay
    worktree  HEAD -> working tree (staged + unstaged + untracked): what you would commit
    staged    HEAD -> index: what the next commit contains
    branch    merge-base(default branch, HEAD) -> working tree: everything the branch's PR would carry
    pr        merge-base(base, PR head) -> PR head, fetched from origin as pull/<n>/head (GitHub)
    range     <base> -> <head> for any two refs (head may be omitted for the working tree)

Commits are read with git cat-file, never checked out, so a PR can be shown without touching the work tree.
"""
from __future__ import annotations

import contextlib
import os
import shutil
import subprocess
import tempfile
from dataclasses import dataclass, field

IGNORED_DIRS = {"node_modules", "bin", "obj", "dist", "build", ".next", ".nuxt", "out", "target", "vendor",
                ".venv", "venv", "__pycache__", ".git", ".idea", ".vs", ".vscode", "coverage",
                ".pytest_cache", ".mypy_cache", ".gradle", ".turbo", ".svelte-kit"}
MAX_FILE_BYTES = 600_000


class GitError(RuntimeError):
    pass


def _own_index(root: str, folder: str) -> dict[str, str]:
    """`git diff` writes the index again when a file has a new date and the same text, and holds its lock meanwhile: a commit of
    somebody else fails in that moment. With a copy of the index it reads the same and holds nothing of theirs."""
    said = subprocess.run(["git", "-C", root, "rev-parse", "--git-path", "index"], capture_output=True).stdout
    copy = os.path.join(folder, "index")
    try:
        with open(os.path.join(root, os.fsdecode(said.rstrip(b"\r\n"))), "rb") as there, open(copy, "wb") as here:
            shutil.copyfileobj(there, here)
            at = os.fstat(there.fileno())
        os.utime(copy, ns=(at.st_atime_ns, at.st_mtime_ns))  # git compares this date with those of the files
    except OSError:  # nothing was ever added here
        return {}
    return {"GIT_INDEX_FILE": copy}


def git(root: str, *args: str, input: bytes | None = None, check: bool = True) -> bytes:
    """What git says about a repository. It only reads, and never stands in the way of somebody who works there."""
    with tempfile.TemporaryDirectory(prefix="archlens-", ignore_cleanup_errors=True) if args[0] == "diff" else contextlib.nullcontext() as folder:
        proc = subprocess.run(["git", "-C", root, "-c", "core.quotepath=off", *args], input=input, capture_output=True,
                              env={**os.environ, "GIT_OPTIONAL_LOCKS": "0", **(_own_index(root, folder) if folder else {})})
    if check and proc.returncode != 0:
        raise GitError(f"git {' '.join(args)}: {proc.stderr.decode('utf-8', 'replace').strip()}")
    return proc.stdout


def git_text(root: str, *args: str, check: bool = True) -> str:
    return git(root, *args, check=check).decode("utf-8", "replace").strip()


def is_ignored_path(path: str) -> bool:
    parts = path.split("/")
    return any(p in IGNORED_DIRS for p in parts[:-1])


def decode(data: bytes) -> str:
    if data.startswith(b"\xef\xbb\xbf"):
        data = data[3:]
    return data.decode("utf-8", "replace").replace("\r\n", "\n").replace("\r", "\n")


# --- snapshots -----------------------------------------------------------------------------------------------
class Snapshot:
    label = "?"

    def paths(self) -> list[str]:
        raise NotImplementedError

    def read_many(self, paths: list[str]) -> dict[str, str]:
        raise NotImplementedError

    def read(self, path: str) -> str | None:
        return self.read_many([path]).get(path)


class EmptySnapshot(Snapshot):
    label = "(empty)"

    def paths(self) -> list[str]:
        return []

    def read_many(self, paths: list[str]) -> dict[str, str]:
        return {}


class WorktreeSnapshot(Snapshot):
    label = "working tree"

    def __init__(self, root: str, is_git: bool = True):
        self.root = root
        self.is_git = is_git
        self._paths: list[str] | None = None

    def paths(self) -> list[str]:
        if self._paths is None:
            if self.is_git:
                raw = git(self.root, "ls-files", "-co", "--exclude-standard", "-z").decode("utf-8", "replace")
                found = [p for p in raw.split("\0") if p]
                self._paths = sorted({p for p in found if os.path.isfile(os.path.join(self.root, p))})
            else:
                out = []
                for dirpath, dirnames, filenames in os.walk(self.root):
                    dirnames[:] = [d for d in dirnames if d not in IGNORED_DIRS and not d.startswith(".")]
                    rel = os.path.relpath(dirpath, self.root).replace("\\", "/")
                    for f in filenames:
                        out.append(f if rel == "." else f"{rel}/{f}")
                self._paths = sorted(out)
        return self._paths

    def read_many(self, paths: list[str]) -> dict[str, str]:
        out = {}
        for p in paths:
            full = os.path.join(self.root, p)
            try:
                if os.path.getsize(full) > MAX_FILE_BYTES:
                    continue
                with open(full, "rb") as fh:
                    out[p] = decode(fh.read())
            except OSError:
                continue
        return out


class _BlobReader:
    def _cat(self, root: str, specs: list[tuple[str, str]]) -> dict[str, str]:
        """specs: (path, object spec). Reads every object in one git cat-file --batch call."""
        if not specs:
            return {}
        data = git(root, "cat-file", "--batch", input=("\n".join(s for _, s in specs) + "\n").encode("utf-8"))
        out, pos = {}, 0
        for path, _ in specs:
            nl = data.index(b"\n", pos)
            header = data[pos:nl].decode("utf-8", "replace").split(" ")
            pos = nl + 1
            if len(header) < 3 or header[-1] == "missing" or header[1] != "blob":
                continue
            size = int(header[2])
            blob = data[pos : pos + size]
            pos += size + 1
            if size <= MAX_FILE_BYTES and b"\0" not in blob[:8000]:
                out[path] = decode(blob)
        return out


class RefSnapshot(Snapshot, _BlobReader):
    def __init__(self, root: str, rev: str, label: str | None = None):
        self.root = root
        self.rev = rev
        self.label = label or rev[:10]
        self._paths: list[str] | None = None

    def paths(self) -> list[str]:
        if self._paths is None:
            raw = git(self.root, "ls-tree", "-r", "-z", "--name-only", self.rev).decode("utf-8", "replace")
            self._paths = sorted(p for p in raw.split("\0") if p)
        return self._paths

    def read_many(self, paths: list[str]) -> dict[str, str]:
        return self._cat(self.root, [(p, f"{self.rev}:{p}") for p in paths])


class IndexSnapshot(Snapshot, _BlobReader):
    label = "index"

    def __init__(self, root: str):
        self.root = root
        self._entries: dict[str, str] | None = None

    def _load(self) -> dict[str, str]:
        if self._entries is None:
            raw = git(self.root, "ls-files", "-s", "-z").decode("utf-8", "replace")
            entries = {}
            for rec in raw.split("\0"):
                if not rec:
                    continue
                meta, _, path = rec.partition("\t")
                parts = meta.split()
                if len(parts) >= 3 and parts[2] in ("0", "2"):
                    entries[path] = parts[1]
            self._entries = entries
        return self._entries

    def paths(self) -> list[str]:
        return sorted(self._load())

    def read_many(self, paths: list[str]) -> dict[str, str]:
        entries = self._load()
        return self._cat(self.root, [(p, entries[p]) for p in paths if p in entries])


# --- scopes --------------------------------------------------------------------------------------------------
@dataclass
class FileChange:
    path: str
    status: str  # A | M | D | R
    old_path: str | None = None
    adds: int = 0
    dels: int = 0


@dataclass
class Scope:
    kind: str
    label: str
    head: Snapshot
    base: Snapshot | None = None
    changes: list[FileChange] = field(default_factory=list)
    info: dict = field(default_factory=dict)


@dataclass
class RepoInfo:
    root: str
    name: str
    is_git: bool
    branch: str = ""
    head: str = ""
    default_branch: str = ""
    has_commits: bool = False
    remote: str = ""


def repo_info(path: str) -> RepoInfo:
    path = os.path.abspath(path)
    try:
        root = git_text(path, "rev-parse", "--show-toplevel")
    except (GitError, FileNotFoundError):
        return RepoInfo(root=path, name=os.path.basename(path), is_git=False)
    root = os.path.normpath(root)
    info = RepoInfo(root=root, name=os.path.basename(root), is_git=True)
    info.branch = git_text(root, "rev-parse", "--abbrev-ref", "HEAD", check=False)
    info.head = git_text(root, "rev-parse", "--verify", "--quiet", "HEAD", check=False)
    info.has_commits = bool(info.head)
    info.default_branch = default_branch(root)
    info.remote = git_text(root, "remote", "get-url", "origin", check=False)
    return info


def default_branch(root: str) -> str:
    ref = git_text(root, "symbolic-ref", "--quiet", "--short", "refs/remotes/origin/HEAD", check=False)
    if ref:
        return ref
    for candidate in ("main", "master", "develop", "origin/main", "origin/master"):
        if git_text(root, "rev-parse", "--verify", "--quiet", candidate, check=False):
            return candidate
    return ""


def resolve_scope(path: str, kind: str = "worktree", *, pr: int | None = None, base: str | None = None,
                  head: str | None = None, fetch: bool = True, network: bool = True) -> tuple[RepoInfo, Scope]:
    info = repo_info(path)
    root = info.root
    worktree = WorktreeSnapshot(root, info.is_git)
    if not info.is_git or kind == "none":
        return info, Scope("none", "current state", worktree)
    if not info.has_commits:
        return info, Scope("worktree", "all files (no commits yet)", worktree, EmptySnapshot(),
                           _untracked(root, worktree.paths()))

    if kind == "worktree":
        changes = _diff(root, ["HEAD"]) + _untracked(root)
        return info, Scope("worktree", "uncommitted changes", worktree, RefSnapshot(root, "HEAD", "HEAD"), changes,
                           {"base": "HEAD", "head": "working tree"})
    if kind == "staged":
        return info, Scope("staged", "staged changes", IndexSnapshot(root), RefSnapshot(root, "HEAD", "HEAD"),
                           _diff(root, ["--cached", "HEAD"]), {"base": "HEAD", "head": "index"})
    if kind == "branch":
        target = base or info.default_branch
        if not target:
            raise GitError("no default branch found; pass --base")
        mb = git_text(root, "merge-base", target, "HEAD")
        changes = _diff(root, [mb]) + _untracked(root)
        return info, Scope("branch", f"{info.branch} vs {target} (incl. uncommitted)", worktree,
                           RefSnapshot(root, mb, f"merge-base {target}"), changes,
                           {"base": target, "baseSha": mb, "head": info.branch})
    if kind == "pr":
        if not pr:
            raise GitError("pass a pull request number")
        meta = _pr_meta(root, pr, info.remote, network=network)
        base_branch = base or meta.get("baseRefName") or info.default_branch.replace("origin/", "")
        if fetch:
            git(root, "fetch", "--no-tags", "--quiet", "origin", f"pull/{pr}/head")
            head_sha = git_text(root, "rev-parse", "FETCH_HEAD")
            git(root, "fetch", "--no-tags", "--quiet", "origin", base_branch.replace("origin/", ""))
            base_sha = git_text(root, "rev-parse", "FETCH_HEAD")
        else:
            head_sha = meta.get("headRefOid") or git_text(root, "rev-parse", f"refs/pull/{pr}/head")
            base_sha = git_text(root, "rev-parse", base_branch)
        mb = git_text(root, "merge-base", base_sha, head_sha)
        merged = False
        if mb == head_sha:
            # already merged: compare against the base as it was right before the merge commit
            for merge in git_text(root, "rev-list", "--ancestry-path", "--merges", "--reverse",
                                  f"{head_sha}..{base_sha}", check=False).splitlines():
                parents = git_text(root, "rev-list", "--parents", "-n", "1", merge).split()[1:]
                if len(parents) >= 2 and head_sha in parents[1:]:
                    mb = git_text(root, "merge-base", parents[0], head_sha)
                    merged = True
                    break
        title = meta.get("title") or ""
        label = f"PR #{pr}" + (" (merged)" if merged else "") + (f" — {title}" if title else "")
        return info, Scope("pr", label, RefSnapshot(root, head_sha, f"PR #{pr}"), RefSnapshot(root, mb, base_branch),
                           _diff(root, [mb, head_sha]),
                           {"pr": pr, "title": title, "body": meta.get("body") or "",
                            "url": meta.get("url") or _github_pr_url(info.remote, pr),
                            "base": base_branch, "merged": merged,
                            "head": meta.get("headRefName", f"pull/{pr}/head"), "headSha": head_sha, "baseSha": mb,
                            "author": (meta.get("author") or {}).get("login", "")})
    if kind == "range":
        if not base:
            raise GitError("range needs --base (and optionally --head; default is the working tree)")
        base_sha = git_text(root, "rev-parse", "--verify", base)
        if head:
            head_sha = git_text(root, "rev-parse", "--verify", head)
            return info, Scope("range", f"{base} → {head}", RefSnapshot(root, head_sha, head),
                               RefSnapshot(root, base_sha, base), _diff(root, [base_sha, head_sha]),
                               {"base": base, "head": head})
        return info, Scope("range", f"{base} → working tree", worktree, RefSnapshot(root, base_sha, base),
                           _diff(root, [base_sha]) + _untracked(root), {"base": base, "head": "working tree"})
    raise GitError(f"unknown scope {kind!r}")


def _diff(root: str, revs: list[str]) -> list[FileChange]:
    status = git(root, "diff", "--name-status", "-z", "-M", *revs, "--").decode("utf-8", "replace").split("\0")
    changes: dict[str, FileChange] = {}
    i = 0
    while i < len(status) - 1:
        code = status[i]
        if not code:
            i += 1
            continue
        letter = code[0]
        if letter in "RC":
            old, new = status[i + 1], status[i + 2]
            changes[new] = FileChange(new, "R" if letter == "R" else "A", old if letter == "R" else None)
            i += 3
        else:
            p = status[i + 1]
            changes[p] = FileChange(p, {"A": "A", "D": "D"}.get(letter, "M"))
            i += 2
    numstat = git(root, "diff", "--numstat", "-z", "-M", *revs, "--").decode("utf-8", "replace").split("\0")
    i = 0
    while i < len(numstat):
        rec = numstat[i]
        if not rec:
            i += 1
            continue
        parts = rec.split("\t")
        if len(parts) == 3 and parts[2] == "" and i + 2 < len(numstat):
            path = numstat[i + 2]
            i += 3
        else:
            path = parts[2] if len(parts) > 2 else ""
            i += 1
        ch = changes.get(path)
        if ch is not None:
            ch.adds = int(parts[0]) if parts[0].isdigit() else 0
            ch.dels = int(parts[1]) if parts[1].isdigit() else 0
    return list(changes.values())


def _untracked(root: str, paths: list[str] | None = None) -> list[FileChange]:
    if paths is None:
        raw = git(root, "ls-files", "-o", "--exclude-standard", "-z").decode("utf-8", "replace")
        paths = [p for p in raw.split("\0") if p]
    out = []
    for p in paths:
        try:
            with open(os.path.join(root, p), "rb") as fh:
                data = fh.read(MAX_FILE_BYTES + 1)
            adds = data.count(b"\n") + (0 if data.endswith(b"\n") or not data else 1)
        except OSError:
            adds = 0
        out.append(FileChange(p, "A", adds=adds))
    return out


def _github_pr_url(remote: str, number: int) -> str:
    import re

    m = re.search(r"github\.com[:/]([^/]+)/([^/]+?)(?:\.git)?/?$", remote or "")
    return f"https://github.com/{m.group(1)}/{m.group(2)}/pull/{number}" if m else ""


def _gh_pr(root: str, number: int) -> dict:
    """Title, branches and author from the GitHub CLI when it is installed; empty otherwise."""
    if not shutil.which("gh"):
        return {}
    import json

    proc = subprocess.run(["gh", "pr", "view", str(number), "--json",
                           "title,body,url,baseRefName,headRefName,headRefOid,author"], cwd=root, capture_output=True)
    if proc.returncode != 0:
        return {}
    try:
        return json.loads(proc.stdout.decode("utf-8", "replace"))
    except ValueError:
        return {}


def _http_pr(remote: str, number: int, timeout: float = 8.0) -> dict:
    """Public GitHub REST API, no token. Empty on any failure."""
    import json
    import urllib.error
    import urllib.request

    m = __import__("re").search(r"github\.com[:/]([^/]+)/([^/]+?)(?:\.git)?/?$", remote or "")
    if not m:
        return {}
    url = f"https://api.github.com/repos/{m.group(1)}/{m.group(2)}/pulls/{number}"
    req = urllib.request.Request(url, headers={"Accept": "application/vnd.github+json", "User-Agent": "archlens"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read().decode("utf-8", "replace"))
    except (urllib.error.URLError, TimeoutError, ValueError, OSError):
        return {}
    if not isinstance(data, dict) or data.get("message") == "Not Found":
        return {}
    return {"title": data.get("title") or "", "body": data.get("body") or "",
            "url": data.get("html_url") or "",
            "author": {"login": ((data.get("user") or {}).get("login") or "")},
            "baseRefName": ((data.get("base") or {}).get("ref") or ""),
            "headRefName": ((data.get("head") or {}).get("ref") or ""),
            "headRefOid": ((data.get("head") or {}).get("sha") or "")}


def _pr_meta(root: str, number: int, remote: str = "", network: bool = True) -> dict:
    meta = _gh_pr(root, number)
    if meta.get("title"):
        return meta
    if network:
        http = _http_pr(remote, number)
        if http:
            return {**http, **{k: v for k, v in meta.items() if v}}
    return meta


def list_prs(root: str) -> list[dict]:
    if not shutil.which("gh"):
        return []
    import json

    proc = subprocess.run(["gh", "pr", "list", "--limit", "30", "--json", "number,title,headRefName,author"],
                          cwd=root, capture_output=True)
    if proc.returncode != 0:
        return []
    try:
        return json.loads(proc.stdout.decode("utf-8", "replace"))
    except ValueError:
        return []


def list_branches(root: str) -> list[str]:
    raw = git_text(root, "for-each-ref", "--sort=-committerdate", "--format=%(refname:short)",
                   "refs/heads", "refs/remotes", check=False)
    return [b for b in raw.splitlines() if b and not b.endswith("/HEAD")][:60]
