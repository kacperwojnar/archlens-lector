"""Each architecture rule: one change that triggers it, one that does not."""
from archlens.analyzer import build_model
from archlens.enrich import attach
from archlens.gitscope import resolve_scope
from archlens.rules import run_rules

from .conftest import run_git, write
from .shop import SERVICE, seed


def model_for(repo):
    info, scope = resolve_scope(str(repo), "worktree", network=False)
    model = build_model(info, scope)
    attach(model, info, scope, network=False)
    return model


def rules_hit(model, name):
    return [f for f in run_rules(model) if f["rule"] == name]


def test_message_without_consumer(repo):
    seed(repo)
    write(repo, "Api/OrderService.cs", SERVICE.replace(
        "await bus.Publish(new OrderPlaced(order.Id));",
        "await bus.Publish(new OrderPlaced(order.Id));\n        await bus.Publish(new OrderShipped(order.Id));")
        + "\npublic record OrderShipped(Guid Id);\n")
    assert rules_hit(model_for(repo), "message-no-consumer")
    write(repo, "Api/OrderService.cs", SERVICE)
    assert not rules_hit(model_for(repo), "message-no-consumer")


def test_publish_before_save(repo):
    seed(repo)
    write(repo, "Api/OrderService.cs", SERVICE.replace(
        """        Validate(order);
        await orders.Save(order);
        await bus.Publish(new OrderPlaced(order.Id));""",
        """        Validate(order);
        await bus.Publish(new OrderPlaced(order.Id));
        await orders.SaveChanges();
        await orders.Save(order);"""))
    assert rules_hit(model_for(repo), "publish-before-save")
    write(repo, "Api/OrderService.cs", SERVICE.replace(
        "await orders.Save(order);", "await orders.SaveChangesAsync();\n        await orders.Save(order);"))
    assert not rules_hit(model_for(repo), "publish-before-save")


def test_entity_without_migration(repo):
    seed(repo)
    write(repo, "Data/ShopDb.cs", """namespace Shop.Data;
public class ShopDb { public DbSet<Order> Orders { get; set; } }
""")
    run_git(repo, "add", "-A")
    run_git(repo, "commit", "-q", "-m", "db")
    write(repo, "Data/Orders.cs", open(repo / "Data" / "Orders.cs", encoding="utf-8").read().replace(
        'public string Status { get; set; } = "Open";',
        'public string Status { get; set; } = "Open";\n    public string Note { get; set; } = "";'))
    assert rules_hit(model_for(repo), "entity-without-migration")
    write(repo, "Data/Migrations/AddNote.cs", "class AddNote { }\n")
    assert not rules_hit(model_for(repo), "entity-without-migration")


def test_endpoint_missing_auth(repo):
    seed(repo)
    write(repo, "Api/OrderService.cs", SERVICE.replace(
        """        api.MapPost("/orders", async (Order order, OrderService service) =>
        {
            RequireAdmin();
            await service.Place(order);
        });""",
        """        api.MapPost("/orders", async (Order order, OrderService service) =>
        {
            RequireAdmin();
            await service.Place(order);
        });
        api.MapPost("/orders/cancel", async (Order order, OrderService service) =>
        {
            await service.Place(order);
        });"""))
    assert rules_hit(model_for(repo), "endpoint-missing-auth")
    write(repo, "Api/OrderService.cs", SERVICE.replace(
        """        api.MapPost("/orders", async (Order order, OrderService service) =>
        {
            RequireAdmin();
            await service.Place(order);
        });""",
        """        api.MapPost("/orders", async (Order order, OrderService service) =>
        {
            RequireAdmin();
            await service.Place(order);
        });
        api.MapPost("/orders/cancel", async (Order order, OrderService service) =>
        {
            RequireAdmin();
            await service.Place(order);
        });"""))
    assert not rules_hit(model_for(repo), "endpoint-missing-auth")


def test_removed_still_referenced(repo):
    seed(repo)
    write(repo, "Api/OrderService.cs", SERVICE.replace("    private static void Validate(Order order) { }\n", ""))
    # Place still calls Validate
    assert rules_hit(model_for(repo), "removed-still-referenced")
    write(repo, "Api/OrderService.cs", SERVICE.replace("        Validate(order);\n", "")
          .replace("    private static void Validate(Order order) { }\n", ""))
    assert not rules_hit(model_for(repo), "removed-still-referenced")


def test_signature_callers_stale(repo):
    seed(repo)
    write(repo, "Data/Orders.cs", open(repo / "Data" / "Orders.cs", encoding="utf-8").read()
          .replace("Task Save(Order order);", "Task Save(Order order, bool audit);")
          .replace("public Task Save(Order order) => Task.CompletedTask;",
                   "public Task Save(Order order, bool audit) => Task.CompletedTask;"))
    # Place still calls Save(order) with one argument; Place is unchanged
    hits = rules_hit(model_for(repo), "signature-callers-stale")
    assert hits
    write(repo, "Api/OrderService.cs", SERVICE.replace("await orders.Save(order);", "await orders.Save(order, true);"))
    write(repo, "Data/Orders.cs", open(repo / "Data" / "Orders.cs", encoding="utf-8").read())
    # after both sides update, Place is changed so the rule ignores it
    assert not rules_hit(model_for(repo), "signature-callers-stale")


def test_enum_unhandled(repo):
    seed(repo)
    write(repo, "Data/Status.cs", """namespace Shop.Data;
public enum OrderStatus { Open, Paid }
public class StatusView {
    public string Label(OrderStatus s) {
        switch (s) {
            case OrderStatus.Open: return "open";
            case OrderStatus.Paid: return "paid";
            default: return "?";
        }
    }
}
""")
    run_git(repo, "add", "-A")
    run_git(repo, "commit", "-q", "-m", "enum")
    write(repo, "Data/Status.cs", """namespace Shop.Data;
public enum OrderStatus { Open, Paid, Cancelled }
public class StatusView {
    public string Label(OrderStatus s) {
        switch (s) {
            case OrderStatus.Open: return "open";
            case OrderStatus.Paid: return "paid";
            default: return "?";
        }
    }
}
""")
    assert rules_hit(model_for(repo), "enum-unhandled")
    write(repo, "Data/Status.cs", """namespace Shop.Data;
public enum OrderStatus { Open, Paid, Cancelled }
public class StatusView {
    public string Label(OrderStatus s) {
        switch (s) {
            case OrderStatus.Open: return "open";
            case OrderStatus.Paid: return "paid";
            case OrderStatus.Cancelled: return "cancelled";
            default: return "?";
        }
    }
}
""")
    assert not rules_hit(model_for(repo), "enum-unhandled")


def test_frontend_unknown_route(repo):
    seed(repo)
    write(repo, "web/place.ts", "export async function place(order) { return api('/api/missing', { method: 'POST' }); }\n")
    assert rules_hit(model_for(repo), "frontend-unknown-route")
    write(repo, "web/place.ts", "export async function place(order) { return api('/api/orders', { method: 'POST' }); }\n")
    assert not rules_hit(model_for(repo), "frontend-unknown-route")


def test_status_without_guard(repo):
    seed(repo)
    write(repo, "Data/Status.cs", "namespace Shop.Data;\npublic enum OrderStatus { Open, Cancelled }\n")
    write(repo, "Api/OrderService.cs", SERVICE.replace(
        "            RequireAdmin();\n            await service.Place(order);",
        "            RequireAdmin();\n            order.Status = \"Shipped\";\n            await service.Place(order);"))
    write(repo, "Api/Guard.cs", """namespace Shop.Api;
public class Guard {
    public void Check(Order order) {
        if (order.Status == "Cancelled") return;
    }
}
""")
    model = model_for(repo)
    assert rules_hit(model, "status-without-guard")
    write(repo, "Api/OrderService.cs", SERVICE.replace(
        "            RequireAdmin();\n            await service.Place(order);",
        "            RequireAdmin();\n            if (order.Status == \"Cancelled\") return;\n            order.Status = \"Shipped\";\n            await service.Place(order);"))
    assert not rules_hit(model_for(repo), "status-without-guard")
