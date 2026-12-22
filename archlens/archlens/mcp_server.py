"""Stdio MCP server: architecture questions answered from the exact model, and drawings made on the map."""
from __future__ import annotations

from .agent_tools import Tools, serve_stdio
from .workspace import Workspace, scope_of


class ModelCache:
    """A workspace held to one scope."""

    def __init__(self, repo: str, scope: str = "worktree", pr: int | None = None, base: str | None = None, head: str | None = None,
                 network: bool = True):
        self.workspace = Workspace(repo, network=network)
        self.scope = scope_of({"scope": scope, "pr": pr, "base": base, "head": head})

    def model(self) -> dict:
        return self.workspace.model(self.scope)


def build_server(cache: ModelCache) -> Tools:
    return Tools(cache.workspace, cache.scope)


def serve_mcp(repo: str, scope: str = "worktree", pr: int | None = None, base: str | None = None, head: str | None = None,
              network: bool = True) -> None:
    serve_stdio(build_server(ModelCache(repo, scope=scope, pr=pr, base=base, head=head, network=network)))


def tool_names() -> list[str]:
    return ["get_overview", "get_changes", "explain_change", "find_symbol", "search_code", "read_code", "get_type", "get_member", "get_callers",
            "get_callees", "get_publishers", "get_consumers", "get_message_flow", "get_path", "get_impact", "get_entry_points", "list_lenses",
            "get_lens", "list_drawings", "get_drawing", "draw_on_map"]
