"""Stdio MCP server: architecture questions answered from the exact model."""
from __future__ import annotations

import json
import threading

from .analyzer import build_model
from .enrich import attach
from .gitscope import resolve_scope
from .query import (callees, callers, changes, consumers, entry_points, find, impact, member_info,
                    message_flow, overview, path, publishers, type_info)
from .server import worktree_stamp


class ModelCache:
    def __init__(self, repo: str, scope: str = "worktree", pr: int | None = None,
                 base: str | None = None, head: str | None = None, network: bool = True):
        self.repo = repo
        self.scope = scope
        self.pr = pr
        self.base = base
        self.head = head
        self.network = network
        self._stamp = None
        self._model = None
        self._lock = threading.Lock()

    def model(self) -> dict:
        stamp = worktree_stamp(self.repo) if self.scope in ("none", "worktree", "staged", "branch") else "fixed"
        with self._lock:
            if self._model is not None and self._stamp == stamp:
                return self._model
            info, sc = resolve_scope(self.repo, self.scope, pr=self.pr, base=self.base, head=self.head,
                                     network=self.network)
            data = attach(build_model(info, sc), info, sc, network=self.network)
            self._model, self._stamp = data, stamp
            return data


def _json(obj) -> str:
    return json.dumps(obj, ensure_ascii=False, indent=2)


def build_server(cache: ModelCache):
    try:
        from mcp.server import MCPServer
    except ImportError:  # SDK v1
        from mcp.server.fastmcp import FastMCP as MCPServer

    mcp = MCPServer("archlens")

    @mcp.tool()
    def find_symbol(text: str) -> str:
        """Find types and members by name, route or message."""
        return _json(find(cache.model(), text))

    @mcp.tool()
    def get_type(id: str) -> str:
        """Doc, bases, members and roles of one type."""
        return _json(type_info(cache.model(), id))

    @mcp.tool()
    def get_member(id: str, code: bool = True) -> str:
        """A member's signature, body or diff, calls and callers."""
        return _json(member_info(cache.model(), id, code=code))

    @mcp.tool()
    def get_callers(id: str, depth: int = 2) -> str:
        """Who calls this member or type, up to depth."""
        return _json(callers(cache.model(), id, depth=depth))

    @mcp.tool()
    def get_callees(id: str, depth: int = 2) -> str:
        """What this member or type calls, up to depth."""
        return _json(callees(cache.model(), id, depth=depth))

    @mcp.tool()
    def get_publishers(message: str) -> str:
        """Members that publish this message."""
        return _json(publishers(cache.model(), message))

    @mcp.tool()
    def get_consumers(message: str) -> str:
        """Types that consume this message."""
        return _json(consumers(cache.model(), message))

    @mcp.tool()
    def get_message_flow(id: str, depth: int = 4) -> str:
        """Walk calls from a member and cross message hops to consumers."""
        return _json(message_flow(cache.model(), id, depth=depth))

    @mcp.tool()
    def get_path(source: str, target: str) -> str:
        """Shortest call or message path between two members or types."""
        return _json(path(cache.model(), source, target))

    @mcp.tool()
    def get_impact(id: str) -> str:
        """What breaks if this member or type changes: reverse reachability up to entry points."""
        return _json(impact(cache.model(), id))

    @mcp.tool()
    def get_entry_points(reaching: str = "") -> str:
        """HTTP, message and program entry points; optionally only those that reach an id."""
        return _json(entry_points(cache.model(), reaching=reaching or None))

    @mcp.tool()
    def get_changes() -> str:
        """Changed symbols, deterministic clusters and stored groups for the current scope."""
        return _json(changes(cache.model()))

    @mcp.tool()
    def explain_change() -> str:
        """Short explanation of the current change: goal, steps in order, work that does not fit, and what to watch."""
        from .explain import brief_markdown, change_brief

        return brief_markdown(change_brief(cache.model()))

    @mcp.tool()
    def get_overview() -> str:
        """Modules, their dependencies, entry points and messages."""
        return _json(overview(cache.model()))

    return mcp


def serve_mcp(repo: str, scope: str = "worktree", pr: int | None = None, base: str | None = None,
              head: str | None = None, network: bool = True) -> None:
    cache = ModelCache(repo, scope=scope, pr=pr, base=base, head=head, network=network)
    build_server(cache).run()


def tool_names() -> list[str]:
    return ["find_symbol", "get_type", "get_member", "get_callers", "get_callees", "get_publishers",
            "get_consumers", "get_message_flow", "get_path", "get_impact", "get_entry_points",
            "get_changes", "explain_change", "get_overview"]
