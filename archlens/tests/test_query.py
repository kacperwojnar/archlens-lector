"""Graph queries on the shop fixture."""
from archlens.analyzer import build_model
from archlens.gitscope import resolve_scope
from archlens.query import (callees, callers, consumers, entry_points, find, impact, member_info,
                            overview, path, publishers, type_info)

from .shop import seed


def model_of(repo):
    info, scope = resolve_scope(str(repo), "none")
    return build_model(info, scope)


def test_find_and_info(repo):
    seed(repo)
    m = model_of(repo)
    hits = find(m, "OrderPlaced")
    assert any("OrderPlaced" in (h.get("name") or "") or "OrderPlaced" in (h.get("id") or "") for h in hits["hits"])
    info = type_info(m, "csharp:Shop.Api.OrderService")
    assert info["name"] == "OrderService" and info["members"]
    place = member_info(m, "csharp:Shop.Api.OrderService::Place(Order)")
    assert place["publishes"] == [["OrderPlaced", "csharp:Shop.Api.OrderPlaced"]]
    assert any(c["name"] == "Save" for c in place["calls"])


def test_callers_callees_path_impact(repo):
    seed(repo)
    m = model_of(repo)
    save = "csharp:Shop.Data.IOrders::Save(Order)"
    who = callers(m, save, depth=2)
    assert any("Place" in (c.get("id") or "") for c in who["callers"])
    down = callees(m, "csharp:Shop.Api.OrderService::Place(Order)", depth=2)
    assert any("Save" in (c.get("id") or "") or "Validate" in (c.get("id") or "") for c in down["callees"])
    p = path(m, "csharp:Shop.Api.OrderService::Place(Order)", save)
    assert p["path"] and p["path"][0]["id"].endswith("Place(Order)")
    hit = impact(m, save)
    assert hit["dependents"] or hit["entryPoints"] is not None
    ov = overview(m)
    assert any(x["name"] == "Api" for x in ov["modules"])
    assert "OrderPlaced" in ov["messages"]


def test_publishers_consumers_and_entry_points(repo):
    seed(repo)
    m = model_of(repo)
    assert publishers(m, "OrderPlaced")["publishers"]
    cons = consumers(m, "OrderPlaced")["consumers"]
    assert any("OrderPlacedConsumer" in (c.get("name") or "") for c in cons)
    entries = entry_points(m)["entryPoints"]
    assert any("POST" in (e.get("name") or "") or e.get("kind") == "endpoint" for e in entries)
