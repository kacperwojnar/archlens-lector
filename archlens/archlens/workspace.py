"""One repository, open: its model for each scope, read again only when the files behind it change.

The map's server, the agent's tools and Lector's server all work on the same workspace, so what one of them draws
the others show.
"""
from __future__ import annotations

import hashlib
import os
import threading

from . import drawings
from .analyzer import build_model
from .enrich import attach
from .gitscope import GitError, Scope, git, git_text, repo_info, resolve_scope
from .look import Look
from .notes import notes_path, scope_key

LIVE_SCOPES = {"none", "worktree", "staged", "branch"}


def worktree_stamp(root: str) -> str:
    """Changes whenever HEAD moves, the index changes or a modified or untracked file is saved again."""
    h = hashlib.sha1()
    h.update(git(root, "rev-parse", "--verify", "--quiet", "HEAD", check=False))
    status = git(root, "status", "--porcelain=v1", "-z", "--untracked-files=all")
    h.update(status)
    for token in status.decode("utf-8", "replace").split("\0"):
        if len(token) > 3 and token[2] == " ":
            try:
                st = os.stat(os.path.join(root, token[3:]))
                h.update(f"{st.st_mtime_ns}:{st.st_size}".encode())
            except OSError:
                pass
    return h.hexdigest()[:16]


def scope_of(p: dict | None = None) -> dict:
    p = p or {}
    return {"scope": p.get("scope") or "worktree", "pr": p.get("pr") or None, "base": p.get("base") or None, "head": p.get("head") or None}


class Workspace:
    def __init__(self, repo: str, network: bool = True):
        self.repo = repo
        self.network = network
        self.info = repo_info(repo)
        self.lock = threading.RLock()
        self._models: dict[tuple, tuple[str, dict]] = {}
        self._looks: dict[int, Look] = {}
        self._bases: dict[str, Look] = {}

    @property
    def root(self) -> str:
        return self.info.root

    def stamp(self, p: dict) -> str:
        live = p["scope"] in LIVE_SCOPES or (p["scope"] == "range" and not p["head"])
        if not live or not self.info.is_git:
            return "fixed"
        return worktree_stamp(self.root)

    def notes_stamp(self, p: dict) -> str:
        if not self.info.is_git:
            return ""
        path = notes_path(self.root, scope_key(p["scope"], p["pr"], p["base"], p["head"]))
        try:
            return str(os.stat(path).st_mtime_ns) if path else ""
        except OSError:
            return ""

    def full_stamp(self, p: dict) -> str:
        return self.stamp(p) + ":" + self.notes_stamp(p)

    def model(self, p: dict | None = None) -> dict:
        p = scope_of(p)
        key = (p["scope"], p["pr"], p["base"], p["head"])
        stamp = self.full_stamp(p)
        with self.lock:
            hit = self._models.get(key)
            if hit and hit[0] == stamp:
                return hit[1]
            info, scope = resolve_scope(self.repo, p["scope"], pr=int(p["pr"]) if p["pr"] else None, base=p["base"], head=p["head"], network=self.network)
            data = build_model(info, scope)
            data["meta"]["stamp"] = stamp
            attach(data, info, scope, key=scope_key(p["scope"], p["pr"], p["base"], p["head"]), network=self.network)
            if hit:
                self._looks.pop(id(hit[1]), None)
            if len(self._models) > 5 and key not in self._models:
                old = next(iter(self._models))
                self._looks.pop(id(self._models.pop(old)[1]), None)
            self._models[key] = (stamp, data)
            return data

    def look(self, p: dict | None = None, fresh: bool = True) -> Look:
        """fresh=False takes the map that was read last, which is the one on the screen, and does not ask git about the files again."""
        with self.lock:
            q = scope_of(p)
            hit = None if fresh else self._models.get((q["scope"], q["pr"], q["base"], q["head"]))
            model = hit[1] if hit else self.model(p)
            if id(model) not in self._looks:
                self._looks[id(model)] = Look(model)
            return self._looks[id(model)]

    def base_look(self, p: dict | None = None) -> Look | None:
        """The repository as it was before the change of this scope; None when the scope has no change."""
        p = scope_of(p)
        if p["scope"] == "none" or not self.info.is_git:
            return None
        with self.lock:
            _, scope = resolve_scope(self.repo, p["scope"], pr=int(p["pr"]) if p["pr"] else None, base=p["base"], head=p["head"],
                                     fetch=False, network=False)
            if scope.base is None or not hasattr(scope.base, "rev"):
                return None
            sha = git_text(self.root, "rev-parse", "--verify", "--quiet", scope.base.rev + "^{commit}", check=False) or scope.base.rev
            if sha not in self._bases:
                self._bases = {**dict(list(self._bases.items())[-2:]), sha: Look(build_model(self.info, Scope("none", "base", scope.base)))}
            return self._bases[sha]

    # --- lenses and drawings -----------------------------------------------------------------------------
    def lenses(self, p: dict | None = None, lang: str = "en") -> list[dict]:
        from .lenses import catalog

        return catalog(self.look(p), lang)

    def lens(self, p: dict | None, name: str, lang: str = "en") -> dict | None:
        from .lenses import lens

        try:
            base = self.base_look(p)
        except GitError:
            base = None
        return lens(self.look(p), name, lang, base)

    # --- scenes: what moves through the code, on the map itself ---------------------------------------------
    def scenes(self, p: dict | None = None, lang: str = "en") -> dict:
        from .scenes import catalog, requests

        look = self.look(p)
        return {"scenes": catalog(look, lang), "requests": requests(look)}

    def scene(self, p: dict | None, sid: str, lang: str = "en") -> dict | None:
        from .scenes import scene

        return scene(self.look(p, fresh=False), sid, lang)

    def understand(self, p: dict | None, question: str, lang: str = "en", at: list[str] | None = None) -> dict:
        """What somebody can mean by this sentence, as scenes of this map."""
        from .intent import understand

        return understand(self.look(p, fresh=False), question, lang, at=at)  # asked with every few letters

    def drawings(self, p: dict | None = None) -> list[dict]:
        look = self.look(p)
        return [drawings.check(look, d) for d in drawings.load(self.root)]

    def drawing(self, p: dict | None, did: str) -> dict | None:
        raw = next((d for d in drawings.load(self.root) if d.get("id") == did), None)
        return drawings.check(self.look(p), raw) if raw else None

    def draw(self, p: dict | None, raw: dict, by: str = "agent") -> dict:
        return drawings.check(self.look(p), drawings.save(self.root, raw, by))
