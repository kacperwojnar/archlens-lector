"""Each extractor on a small file: types, members, calls, endpoints, messages and imports."""
from archlens.langs import parse_file


def types_by_name(fs):
    return {t.name: t for t in fs.types}


def member(t, name):
    return next(m for m in t.members if m.name == name)


CSHARP = """
using Shop.Data;
namespace Shop.Api;

/// <summary>Places orders and tells the warehouse.</summary>
public sealed class OrderService(IOrders orders, IPublishEndpoint bus) : IOrderService
{
    private readonly List<string> _log = [];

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

static class Endpoints
{
    public static void Map(WebApplication app)
    {
        var api = app.MapGroup("/api");
        api.MapPost("/orders", async (Order order, OrderService service) => await service.Place(order));
    }
}
"""


def test_csharp_types_members_and_flow():
    fs = parse_file("src/Api/Orders.cs", CSHARP)
    assert fs.namespace == "Shop.Api"
    assert [i.module for i in fs.imports] == ["Shop.Data"]
    t = types_by_name(fs)
    svc = t["OrderService"]
    assert svc.doc == "Places orders and tells the warehouse."
    assert svc.bases == ["IOrderService"]
    ctor = member(svc, "OrderService")
    assert ctor.kind == "ctor" and "primary" in ctor.modifiers
    assert ctor.params == [("IOrders", "orders"), ("IPublishEndpoint", "bus")]
    place = member(svc, "Place")
    calls = [(c.recv, c.name) for c in place.calls if c.kind == "call"]
    assert (None, "Validate") in calls and ("orders", "Save") in calls and ("bus", "Publish") in calls
    assert place.publishes == ["OrderPlaced"]
    assert "Order" in place.refs
    assert member(t["OrderPlaced"], "Id").kind == "property"
    assert t["OrderPlacedConsumer"].consumes == ["OrderPlaced"]
    endpoints = t["Endpoints"]
    route = member(endpoints, "POST /api/orders")
    assert route.kind == "endpoint" and route.endpoints == [("POST", "/api/orders")]
    assert ("service", "Place") in [(c.recv, c.name) for c in route.calls]
    # the registering method links to the route instead of swallowing the handler's calls
    assert [c.name for c in member(endpoints, "Map").calls if c.kind == "route"] == ["POST /api/orders"]


def test_csharp_top_level_statements():
    fs = parse_file("Program.cs", 'var app = WebApplication.Create();\napp.MapGet("/health", () => "ok");\napp.Run();\n')
    program = fs.types[0]
    assert program.kind == "program" and program.synthetic
    assert [m.name for m in program.members] == ["<top-level statements>", "GET /health"]


PYTHON = '''
"""Service module."""
from .models import Repo
from flask import Flask

app = Flask(__name__)


class Service(Base):
    """Runs things."""
    limit: int = 3

    def __init__(self, repo: Repo):
        self.repo = repo
        self.cache = Cache()

    def run(self):
        self.repo.save(1)
        helper()

    @property
    def size(self) -> int:
        return 1


@app.get("/items")
def items():
    return Service(Repo()).run()


def helper():
    pass
'''


def test_python_module_classes_and_routes():
    fs = parse_file("pkg/service.py", PYTHON)
    t = types_by_name(fs)
    module = t["service"]
    assert module.kind == "module" and module.synthetic
    assert {m.name for m in module.members} == {"items", "helper"}
    assert member(module, "items").endpoints == [("GET", "/items")]
    svc = t["Service"]
    assert svc.doc == "Runs things." and svc.bases == ["Base"]
    kinds = {m.name: m.kind for m in svc.members}
    assert kinds == {"limit": "field", "__init__": "ctor", "repo": "field", "cache": "field", "run": "method", "size": "property"}
    assert member(svc, "cache").value_type == "Cache"
    assert ("self.repo", "save") in [(c.recv, c.name) for c in member(svc, "run").calls]
    imp = fs.imports[0]
    assert imp.module == ".models" and imp.names == {"Repo": "Repo"}


TSX = """
import { load } from "../lib/api";
import Card from "@/components/card";

/** The home page. */
export default function Page({ id }: { id: string }) {
  const data = load(id);
  return <Card title={data.title} />;
}

export class Store extends Base implements IStore {
  constructor(private readonly api: Api) { super(); }
  async refresh(): Promise<void> { this.api.get("/x"); }
}

export interface IStore { refresh(): Promise<void>; }
"""


def test_typescript_components_classes_and_next_routes():
    fs = parse_file("web/app/page.tsx", TSX)
    t = types_by_name(fs)
    module = t["app/page.tsx"]
    page = member(module, "Page")
    assert page.kind == "component" and page.doc == "The home page."
    assert ("PAGE", "/") in page.endpoints
    assert (None, "load") in [(c.recv, c.name) for c in page.calls]
    assert ("Card", "render") in [(c.name, c.kind) for c in page.calls]
    store = t["Store"]
    assert store.bases == ["Base", "IStore"]
    assert {m.name: m.kind for m in store.members} == {"constructor": "ctor", "api": "field", "refresh": "method"}
    assert t["IStore"].kind == "interface"
    assert {i.module for i in fs.imports} == {"../lib/api", "@/components/card"}

    route = parse_file("web/app/api/items/route.ts", "export async function GET(req: Request) { return Response.json([]); }")
    assert member(route.types[0], "GET").endpoints == [("GET", "/api/items")]


JAVA = """
package shop.api;
import shop.data.Order;

@RestController
@RequestMapping("/orders")
public class OrderController extends Base implements Api {
    private final OrderRepo repo;
    public OrderController(OrderRepo repo) { this.repo = repo; }
    @GetMapping("/{id}")
    public Order get(long id) { return repo.find(id); }
}
"""


def test_java_class_routes_and_calls():
    fs = parse_file("src/OrderController.java", JAVA)
    assert fs.namespace == "shop.api"
    c = fs.types[0]
    assert c.bases == ["Base", "Api"]
    get = member(c, "get")
    assert get.endpoints == [("GET", "/orders/{id}")]
    assert ("repo", "find") in [(x.recv, x.name) for x in get.calls]
    assert member(c, "repo").value_type == "OrderRepo"


GO = """
package store

import "net/http"

// Store keeps items.
type Store struct {
    Base
    db *DB
}

func (s *Store) Save(item Item) error { return s.db.Put(item) }

func Register(mux *http.ServeMux) { mux.HandleFunc("/items", handle) }
"""


def test_go_struct_methods_and_routes():
    fs = parse_file("store/store.go", GO)
    t = types_by_name(fs)
    store = t["Store"]
    assert store.kind == "struct" and store.bases == ["Base"] and store.doc == "Store keeps items."
    save = member(store, "Save")
    assert save.locals["s"] == "Store"
    assert ("s.db", "Put") in [(c.recv, c.name) for c in save.calls]
    assert member(t["store.go"], "Register").endpoints == [("ANY", "/items")]
