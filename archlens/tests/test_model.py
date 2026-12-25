"""Whole pipeline on a throwaway git repository: resolution across files and every change scope."""
import os

from archlens.analyzer import build_model
from archlens.export import render_html
from archlens.gitscope import resolve_scope
from archlens.server import worktree_stamp

from .conftest import run_git, write

DATA = """namespace Shop.Data;

public interface IOrders
{
    Task Save(Order order);
}

public class Order
{
    public Guid Id { get; set; }
}

public class SqlOrders : IOrders
{
    public Task Save(Order order) => Task.CompletedTask;
}
"""

SERVICE = """using Shop.Data;
namespace Shop.Api;

public sealed class OrderService(IOrders orders, IPublishEndpoint bus)
{
    public async Task Place(Order order)
    {
        Validate(order);
        await orders.Save(order);
        await bus.Publish(new OrderPlaced(order.Id));
    }

    private static void Validate(Order order) { }
}

public record OrderPlaced(Guid Id);

public class OrderPlacedConsumer : IConsumer<OrderPlaced>
{
    public Task Consume(ConsumeContext<OrderPlaced> context) => Task.CompletedTask;
}
"""

CSPROJ_DATA = '<Project Sdk="Microsoft.NET.Sdk"></Project>\n'
CSPROJ_API = '<Project Sdk="Microsoft.NET.Sdk"><ItemGroup><ProjectReference Include="..\\Data\\Data.csproj" /></ItemGroup></Project>\n'

PY_MODELS = """class Repo:
    def save(self, item):
        return item
"""
PY_SERVICE = """from .models import Repo


class Service:
    def __init__(self, repo: Repo):
        self.repo = repo

    def run(self):
        return self.repo.save(1)
"""


def seed(repo):
    write(repo, "Data/Data.csproj", CSPROJ_DATA)
    write(repo, "Data/Orders.cs", DATA)
    write(repo, "Api/Api.csproj", CSPROJ_API)
    write(repo, "Api/OrderService.cs", SERVICE)
    write(repo, "tools/pkg/__init__.py", "")
    write(repo, "tools/pkg/models.py", PY_MODELS)
    write(repo, "tools/pkg/service.py", PY_SERVICE)
    write(repo, "README.md", "# shop\n")
    run_git(repo, "add", "-A")
    run_git(repo, "commit", "-q", "-m", "seed")


def model_for(repo, kind="worktree", **kw):
    info, scope = resolve_scope(str(repo), kind, **kw)
    return build_model(info, scope)


def index(model):
    return {t["id"]: t for t in model["types"]}, {m["id"]: m for m in model["members"]}


def test_resolution_modules_and_edges(repo):
    seed(repo)
    m = model_for(repo, "none")
    types, members = index(m)
    mods = {x["name"]: x for x in m["modules"]}
    assert mods["Api"]["deps"] == ["m:Data"] and mods["Api"]["declared"] == ["m:Data"]
    place = members["csharp:Shop.Api.OrderService::Place(Order)"]
    targets = {c[0]: c[4] for c in place["calls"]}
    assert targets["Validate"] == "csharp:Shop.Api.OrderService::Validate(Order)"
    # through the primary-constructor parameter's declared type
    assert targets["Save"] == "csharp:Shop.Data.IOrders::Save(Order)"
    assert place["pub"] == [["OrderPlaced", "csharp:Shop.Api.OrderPlaced"]]
    edges = {(e["s"], e["t"]): e for e in m["edges"]}
    assert "calls" in edges[("csharp:Shop.Api.OrderService", "csharp:Shop.Data.IOrders")]["k"]
    assert edges[("csharp:Shop.Data.SqlOrders", "csharp:Shop.Data.IOrders")]["k"] == ["implements"]
    msg = edges[("csharp:Shop.Api.OrderService", "csharp:Shop.Api.OrderPlacedConsumer")]
    assert msg["k"] == ["message"] and msg["label"] == "OrderPlaced"
    assert "consumer" in types["csharp:Shop.Api.OrderPlacedConsumer"]["stereo"]
    run = members["python:tools/pkg/service.py#Service::run()"]
    assert run["calls"][0][4] == "python:tools/pkg/models.py#Repo::save(_)"
    assert "summary" not in m  # no overlay without a base


def test_worktree_scope_marks_added_modified_removed(repo):
    seed(repo)
    m = model_for(repo)
    assert m["summary"]["files"] == 0 and not any(t["status"] for t in m["types"])

    write(repo, "Api/OrderService.cs", SERVICE.replace("        Validate(order);\n", "        Validate(order);\n        Audit(order);\n")
          .replace("    private static void Validate(Order order) { }\n",
                   "    private static void Audit(Order order) { }\n"))
    write(repo, "Api/Refunds.cs", "namespace Shop.Api;\n\npublic class Refunds\n{\n    public void Run() { }\n}\n")
    m = model_for(repo)
    types, members = index(m)
    svc = "csharp:Shop.Api.OrderService"
    assert types[svc]["status"] == "modified"
    assert members[svc + "::Place(Order)"]["status"] == "modified"
    assert members[svc + "::Audit(Order)"]["status"] == "added"
    gone = members[svc + "::Validate(Order)"]
    assert gone["status"] == "removed" and gone["side"] == "base" and gone["baseFile"] == "Api/OrderService.cs"
    assert types["csharp:Shop.Api.Refunds"]["status"] == "added"
    assert types["csharp:Shop.Data.Order"]["status"] is None
    diff = members[svc + "::Place(Order)"]["diff"]
    assert any(op[0] == "i" for op in diff)
    assert m["summary"]["types"] == {"added": 1, "modified": 1, "removed": 0}
    assert {f["path"]: f["status"] for f in m["files"] if f.get("status")} == {"Api/OrderService.cs": "M", "Api/Refunds.cs": "A"}


def test_staged_branch_and_range_scopes(repo):
    seed(repo)
    run_git(repo, "checkout", "-q", "-b", "feature")
    write(repo, "Data/Orders.cs", DATA.replace("public Guid Id { get; set; }", "public Guid Id { get; set; }\n    public string Note { get; set; } = \"\";"))
    run_git(repo, "commit", "-q", "-am", "note")
    write(repo, "tools/pkg/models.py", PY_MODELS + "\n    def delete(self, item):\n        return None\n")
    run_git(repo, "add", "tools/pkg/models.py")
    write(repo, "README.md", "# shop\n\nunstaged\n")

    staged = model_for(repo, "staged")
    _, members = index(staged)
    assert members["python:tools/pkg/models.py#Repo::delete(_)"]["status"] == "added"
    assert not any(t["status"] for t in staged["types"] if t["lang"] == "csharp")

    branch = model_for(repo, "branch")
    _, members = index(branch)
    assert members["csharp:Shop.Data.Order::Note"]["status"] == "added"
    assert members["python:tools/pkg/models.py#Repo::delete(_)"]["status"] == "added"
    assert {o["path"] for o in branch["otherChanges"]} == {"README.md"}

    rng = model_for(repo, "range", base="main", head="feature")
    _, members = index(rng)
    assert members["csharp:Shop.Data.Order::Note"]["status"] == "added"
    assert "python:tools/pkg/models.py#Repo::delete(_)" not in members  # only committed work


def test_moved_type_is_modified_not_removed_and_added(repo):
    seed(repo)
    write(repo, "Api/OrderService.cs", SERVICE.replace("namespace Shop.Api;", "namespace Shop.Api.Orders;"))
    m = model_for(repo)
    types, _ = index(m)
    moved = types["csharp:Shop.Api.Orders.OrderService"]
    assert moved["status"] == "modified" and moved["movedFrom"] == "csharp:Shop.Api.OrderService"
    assert "csharp:Shop.Api.OrderService" not in types


def test_stamp_follows_edits(repo):
    seed(repo)
    first = worktree_stamp(str(repo))
    assert worktree_stamp(str(repo)) == first
    write(repo, "Data/Orders.cs", DATA + "\n// edit\n")
    second = worktree_stamp(str(repo))
    assert second != first
    with open(os.path.join(str(repo), "Data", "Orders.cs"), "a", encoding="utf-8") as fh:
        fh.write("// another edit\n")
    assert worktree_stamp(str(repo)) != second


def test_export_inlines_everything(repo):
    seed(repo)
    html = render_html(model_for(repo))
    assert "window.ARCHLENS_MODEL = {" in html
    assert 'src="app.js"' not in html and "ARCHLENS:" not in html
    assert 'src="press.js"' not in html and "const Press" in html
    assert 'src="prints.js"' not in html and "const LEX" in html
    assert 'src="mind.js"' not in html and "const Mind" in html
    assert '<html lang="en" data-look="kolaz">' in html  # Collage is the main look, in exported files too
    assert "</script" not in html.split("window.ARCHLENS_MODEL = ", 1)[1].split("</script>", 1)[0]


def test_digest_and_notes_roundtrip(repo):
    from archlens.notes import digest, load_notes, save_notes

    seed(repo)
    write(repo, "Api/OrderService.cs", SERVICE.replace("        Validate(order);\n", "        Validate(order);\n        Audit(order);\n")
          .replace("    private static void Validate(Order order) { }\n", "    private static void Audit(Order order) { }\n"))
    m = model_for(repo)
    text = digest(m)
    assert "csharp:Shop.Api.OrderService::Place(Order)" in text
    assert "+         Audit(order);" in text and "publishes OrderPlaced -> consumed by OrderPlacedConsumer" in text
    notes = {"title": "t", "notes": [{"id": "n1", "targets": ["OrderService.Place"], "title": "x"}], "links": []}
    path = save_notes(str(repo), "worktree", m, notes)
    assert ".git" in path and not run_status(repo).count("archlens")
    loaded = load_notes(str(repo), "worktree", m)
    assert loaded["notes"][0]["targets"] == ["OrderService.Place"] and loaded["stale"] is False
    write(repo, "Api/Refunds.cs", "namespace Shop.Api;\n\npublic class Refunds { }\n")
    assert load_notes(str(repo), "worktree", model_for(repo))["stale"] is True


def run_status(repo):
    import subprocess

    return subprocess.run(["git", "-C", str(repo), "status", "--porcelain"], capture_output=True, text=True).stdout


def test_lector_document_has_exact_traces_and_the_change(repo):
    from archlens.gitscope import resolve_scope
    from archlens.lector import inbox_doc, project_doc, unified_diff

    seed(repo)
    write(repo, "Api/OrderService.cs", SERVICE.replace("        Validate(order);\n", "        Validate(order);\n        Audit(order);\n")
          .replace("    private static void Validate(Order order) { }\n", "    private static void Audit(Order order) { }\n"))
    write(repo, "Api/Refunds.cs", "namespace Shop.Api;\n\npublic class Refunds\n{\n    public void Run() { }\n}\n")
    info, scope = resolve_scope(str(repo), "worktree")
    model = build_model(info, scope)
    diff = unified_diff(info.root, scope)
    assert "diff --git a/Api/OrderService.cs" in diff and "+++ b/Api/Refunds.cs" in diff and "+        Audit(order);" in diff
    notes = {"title": "Audit", "lang": "en", "notes": [{"id": "n1", "targets": ["OrderService.Place"], "title": "Place audits",
                                                       "code": ["+ Audit(order);"], "kind": "feature"}]}
    existing = {"name": "shop", "atlas": {"summary": "A shop.", "patterns": ["Messaging: orders"]}}
    doc = project_doc(model, existing, notes, diff)
    assert doc["source"] == "archlens" and doc["name"] == "shop" and doc["atlas"]["summary"] == "A shop."
    consumer = next(e for e in doc["atlas"]["entries"] if e["name"] == "consumes OrderPlaced")
    assert consumer["kind"] == "message" and consumer["file"] == "Api/OrderService.cs"
    assert {a["name"] for a in doc["atlas"]["areas"]} >= {"Api", "Data"}
    change = doc["changes"]
    assert change["notes"][0]["where"] == "OrderService › Place" and change["notes"][0]["file"] == "Api/OrderService.cs"
    assert change["material"].startswith("// Change: Audit") and "diff --git" in change["material"]
    item = inbox_doc(doc)
    assert item["title"] == "Change: Audit" and item["status"] == "new" and item["material"] == change["material"]


def test_outbox_is_shared_and_moves_sent_packs(tmp_path, monkeypatch):
    from archlens import notes

    monkeypatch.setenv("ARCHLENS_OUTBOX", str(tmp_path / "outbox"))
    name = notes.outbox_add(None, {"title": "Ask: A, B", "focus": "how do they connect?", "lang": "en", "material": "// File: a.cs\nclass A {}"})
    assert notes.outbox_pending(name)
    assert [p["id"] for p in notes.outbox_list()] == [name]
    assert not list((tmp_path / "outbox").glob("*.tmp"))
    assert notes.outbox_remove(None, [name, "../../etc/passwd"]) == 1
    assert not notes.outbox_pending(name) and notes.outbox_list() == []
    assert (tmp_path / "outbox" / "sent" / (name + ".json")).is_file()
