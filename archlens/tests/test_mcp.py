"""MCP server smoke: tools are registered and find answers."""
import json

from archlens.mcp_server import ModelCache, build_server, tool_names
from archlens.query import find

from .shop import seed


def test_mcp_lists_tools_and_find(repo):
    seed(repo)
    cache = ModelCache(str(repo), scope="none")
    names = tool_names()
    assert "find_symbol" in names and "get_consumers" in names and "get_impact" in names
    assert "explain_change" in names
    try:
        server = build_server(cache)
    except ImportError:
        # extra not installed: the query itself still answers
        hits = find(cache.model(), "OrderPlaced")
        assert hits["hits"]
        return
    assert server is not None
    assert "find_symbol" in tool_names()
    hits = find(cache.model(), "Place")
    assert hits["hits"]
    json.dumps(hits)
