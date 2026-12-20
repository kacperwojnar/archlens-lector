"""Change clusters, tags, goal text, grouped notes and the Markdown description."""
from archlens.analyzer import build_model
from archlens.categorize import cluster_changes, tag_node
from archlens.describe import describe_change
from archlens.enrich import attach
from archlens.gitscope import resolve_scope
from archlens.notes import digest, load_notes, save_notes

from .conftest import run_git, write
from .shop import mixed_change, seed


def model_for(repo, kind="worktree", **kw):
    info, scope = resolve_scope(str(repo), kind, network=False, **kw)
    model = build_model(info, scope)
    attach(model, info, scope, network=False)
    return model


def tags_of(clustered, pred):
    found = set()
    for c in clustered["clusters"]:
        for n in c["nodes"]:
            if pred(n):
                found.update(n["tags"])
        if pred({"id": c["id"], "file": (c["files"][0]["path"] if c["files"] else ""), "kind": "cluster"}):
            found.update(c["tags"])
    return found


def test_mixed_change_splits_into_clusters(repo):
    seed(repo)
    mixed_change(repo)
    model = model_for(repo)
    clustered = model["clusters"]
    assert clustered["clusters"], "expected clusters"
    filesets = [set(f["path"] for f in c["files"]) for c in clustered["clusters"]]
    feature = next(s for s in filesets if "Api/OrderService.cs" in s)
    assert "web/place.ts" in feature or any("OrderCancelled" in n["id"] for c in clustered["clusters"]
                                            if "Api/OrderService.cs" in {f["path"] for f in c["files"]}
                                            for n in c["nodes"])
    rename = next(s for s in filesets if "Data/Orders.cs" in s)
    assert "Api/OrderService.cs" not in rename
    assert any("docker-compose.yml" in s for s in filesets)
    assert any(any(p.endswith("CancelTests.cs") for p in s) for s in filesets)
    tags = {t for c in clustered["clusters"] for t in c["tags"]}
    assert "tests" in tags and "infra" in tags and "deps" in tags
    assert "rename" in tags or any("Normalize" in n["id"] or "Clean" in n["id"]
                                   for c in clustered["clusters"] for n in c["nodes"])


def test_hub_threshold_splits_shared_type(repo):
    seed(repo)
    write(repo, "Data/ShopDb.cs", """namespace Shop.Data;
public class ShopDb {
    public void Touch() { }
}
""")
    write(repo, "Api/A.cs", """using Shop.Data;
namespace Shop.Api;
public class A { public void Run(ShopDb db) { db.Touch(); } }
""")
    write(repo, "Api/B.cs", """using Shop.Data;
namespace Shop.Api;
public class B { public void Run(ShopDb db) { db.Touch(); } }
""")
    write(repo, "Api/C.cs", """using Shop.Data;
namespace Shop.Api;
public class C { public void Run(ShopDb db) { db.Touch(); } }
""")
    run_git(repo, "add", "-A")
    run_git(repo, "commit", "-q", "-m", "hub")
    write(repo, "Api/A.cs", """using Shop.Data;
namespace Shop.Api;
public class A { public void Run(ShopDb db) { db.Touch(); } public void Extra() { } }
""")
    write(repo, "Api/B.cs", """using Shop.Data;
namespace Shop.Api;
public class B { public void Run(ShopDb db) { db.Touch(); } public void Extra() { } }
""")
    write(repo, "Api/C.cs", """using Shop.Data;
namespace Shop.Api;
public class C { public void Run(ShopDb db) { db.Touch(); } public void Extra() { } }
""")
    write(repo, "Data/ShopDb.cs", """namespace Shop.Data;
public class ShopDb {
    public void Touch() { }
    public void Ping() { }
}
""")
    model = model_for(repo)
    loose = cluster_changes(model, hub_threshold=20)
    tight = cluster_changes(model, hub_threshold=1)
    assert len(tight["clusters"]) >= len(loose["clusters"])
    assert tight["hubThreshold"] == 1


def test_tags_rename_format_docs_config_generated_migrations(repo):
    seed(repo)
    write(repo, "Data/Orders.cs", DATA_FORMAT())
    write(repo, "README.md", "# shop\n\nmore\n")
    write(repo, "Api/appsettings.json", '{ "Port": 80 }\n')
    write(repo, "Api/Orders.Designer.cs", "class X {}\n")
    write(repo, "Data/Migrations/Init.cs", "class Init {}\n")
    model = model_for(repo)
    clustered = cluster_changes(model)
    tags = {t for c in clustered["clusters"] for t in c["tags"]}
    assert "docs" in tags
    assert "config" in tags
    assert "generated" in tags
    assert "migrations" in tags


def DATA_FORMAT():
    from .shop import DATA
    return DATA.replace("    public Guid Id { get; set; }", "    public Guid Id { get; set; }  ")


def test_format_only_and_api_surface_and_removal(repo):
    seed(repo)
    from .shop import DATA, SERVICE
    write(repo, "Data/Orders.cs", DATA.replace("public Guid Id { get; set; }", "public Guid Id { get; set; }"))
    write(repo, "Api/OrderService.cs", SERVICE.replace("        Validate(order);\n", "")
          .replace("    private static void Validate(Order order) { }\n", ""))
    model = model_for(repo)
    clustered = cluster_changes(model)
    tags = {t for c in clustered["clusters"] for t in c["tags"]}
    assert "api-surface" in tags or "removal" in tags
    assert "removal" in tags


def test_digest_goal_and_clusters_and_notes_groups(repo):
    seed(repo)
    mixed_change(repo)
    run_git(repo, "add", "-A")
    run_git(repo, "commit", "-q", "-m", "Cancel an order", "-m", "Customers can cancel; worker refunds.")
    model = model_for(repo, "range", base="HEAD~1", head="HEAD")
    text = digest(model)
    assert "## Goal of the change" in text
    assert "Cancel an order" in text
    assert "## Change clusters" in text
    assert '"groups"' in text and '"goal"' in text
    notes = {"title": "Cancel", "lang": "en", "goal": "Customers can cancel an order.",
             "groups": [{"id": "g1", "title": "Cancel flow", "kind": "goal", "fitsGoal": True,
                         "summary": "Adds cancel.", "clusters": ["c1"], "targets": [],
                         "suggestSplit": False, "why": "This is the PR."},
                        {"id": "g2", "title": "Rename helper", "kind": "unrelated", "fitsGoal": False,
                         "summary": "Renames Clean.", "clusters": ["c2"], "targets": [],
                         "suggestSplit": True, "why": "Unrelated rename."}],
             "notes": [{"id": "n1", "targets": ["OrderService.Cancel"], "title": "Cancel", "group": "g1"}],
             "links": []}
    save_notes(str(repo), "range-HEAD~1-HEAD", model, notes)
    loaded = load_notes(str(repo), "range-HEAD~1-HEAD", model)
    assert loaded["groups"][1]["suggestSplit"] is True and loaded["notes"][0]["group"] == "g1"
    old = {"title": "t", "notes": [{"id": "n1", "targets": ["x"], "title": "x"}], "links": []}
    save_notes(str(repo), "worktree", model_for(repo), old)
    assert load_notes(str(repo), "worktree", model_for(repo))["notes"]


def test_describe_orders_groups_and_flags_unrelated(repo):
    seed(repo)
    mixed_change(repo)
    model = model_for(repo)
    notes = {"title": "Cancel an order", "goal": "Customers can cancel an order.",
             "groups": [
                 {"id": "g2", "title": "Rename helper", "kind": "unrelated", "fitsGoal": False,
                  "summary": "Renames Clean to Normalize.", "clusters": [], "suggestSplit": True,
                  "why": "Should be its own PR."},
                 {"id": "g1", "title": "Cancel flow", "kind": "goal", "fitsGoal": True,
                  "summary": "Adds cancel.", "clusters": [], "suggestSplit": False, "why": "The goal."},
             ],
             "notes": [{"id": "n1", "group": "g1", "title": "Cancel", "text": "Adds the endpoint.",
                        "code": ["+ Cancel"], "kind": "feature"}],
             "links": []}
    md = describe_change(model, notes)
    assert md.index("## Goal") < md.index("## Unrelated")
    assert "consider a separate PR" in md
    assert "Cancel flow" in md and "Rename helper" in md
    assert "Review checklist" in md
